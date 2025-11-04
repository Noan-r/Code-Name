const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Servir les fichiers statiques
app.use(express.static(path.join(__dirname)));

// Stockage des salles et joueurs
const rooms = new Map();
const players = new Map();

// Mots par défaut (chargés depuis JSON)
let defaultWords = [];
try {
    const wordsPath = path.join(__dirname, 'words.json');
    const raw = fs.readFileSync(wordsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
        defaultWords = parsed.map(w => String(w).trim().toUpperCase()).filter(w => w.length > 0);
    }
} catch (e) {
    console.warn('Impossible de charger words.json, utilisation de la liste interne.');
    defaultWords = [
        'BANANE', 'SINGE', 'JAUNE', 'FRUIT', 'TROPICAL',
        'CHIEN', 'FIDÈLE', 'ABOIEMENT', 'PATTE', 'OS',
        'VOITURE', 'ROUE', 'MOTEUR', 'ROUTE', 'ESSENCE',
        'LIVRE', 'PAGE', 'HISTOIRE', 'BIBLIOTHÈQUE', 'LECTURE',
        'MUSIQUE', 'PIANO', 'MÉLODIE', 'CONCERT', 'INSTRUMENT'
    ];
}

class Room {
    constructor(code, creator) {
        this.code = code;
        this.players = new Map();
        this.gameState = 'waiting';
        this.words = [];
        this.teamLayout = [];
        this.revealedWords = new Set();
        this.currentTeam = 'red';
        this.redScore = 0;
        this.blueScore = 0;
        this.currentClue = { word: '', number: 0 };
        this.gameMaster = null;
        this.roleStatus = {
            'red-spymaster': false,
            'red-agent': false,
            'blue-spymaster': false,
            'blue-agent': false
        };
        this.playerSubmittedWords = new Map(); // playerId -> array of up to 3 words
        this.addPlayer(creator);
    }

    addPlayer(player) {
        this.players.set(player.id, player);
        player.room = this.code;
        player.team = null;
        player.role = null;
        
        // Le premier joueur devient le maître de partie
        if (this.players.size === 1) {
            this.gameMaster = player.id;
            player.isGameMaster = true;
        } else {
            player.isGameMaster = false;
        }
    }

    removePlayer(playerId) {
        const player = this.players.get(playerId);
        
        this.players.delete(playerId);
        // Recalculer le statut des rôles (plusieurs joueurs par rôle possibles)
        this.computeRoleStatus();
        
        // Si le maître de partie part, désigner un nouveau
        if (this.gameMaster === playerId && this.players.size > 0) {
            const newGameMaster = this.players.values().next().value;
            this.gameMaster = newGameMaster.id;
            newGameMaster.isGameMaster = true;
        }
    }

    getPlayersArray() {
        return Array.from(this.players.values());
    }

    computeRoleStatus() {
        const status = {
            'red-spymaster': false,
            'red-agent': false,
            'blue-spymaster': false,
            'blue-agent': false
        };
        for (const p of this.players.values()) {
            if (!p.team || !p.role) continue;
            const key = `${p.team}-${p.role}`;
            if (key in status) status[key] = true;
        }
        this.roleStatus = status;
        return status;
    }

    canStartGame() {
        const rs = this.computeRoleStatus();
        const rolesOk = rs['red-spymaster'] && rs['red-agent'] && rs['blue-spymaster'] && rs['blue-agent'];
        
        console.log('=== DEBUG canStartGame ===');
        console.log('Game state:', this.gameState);
        console.log('Role status:', rs);
        console.log('Roles OK:', rolesOk);
        
        if (!(this.gameState === 'waiting' && rolesOk)) {
            console.log('Cannot start: game state or roles issue');
            return false;
        }
        
        // Chaque joueur doit avoir proposé au moins un mot
        for (const p of this.players.values()) {
            const submitted = this.playerSubmittedWords.get(p.id) || [];
            console.log(`Player ${p.name} (${p.team}-${p.role}): submitted ${submitted.length} words:`, submitted);
            if (submitted.length === 0) {
                console.log(`Cannot start: player ${p.name} has not submitted words`);
                return false;
            }
        }
        
        console.log('All conditions met, can start!');
        return true;
    }

    selectRole(playerId, team, role) {
        const player = this.players.get(playerId);
        if (!player) return false;
        // Autoriser plusieurs joueurs par rôle; seule contrainte: min 1/role pour démarrer
        player.team = team;
        player.role = role;
        player.isSpymaster = (role === 'spymaster');
        this.computeRoleStatus();
        return true;
    }

    startGame() {
        this.gameState = 'playing';
        // Sélectionner un mot aléatoire par joueur parmi ses propositions
        const pool = [];
        for (const p of this.players.values()) {
            const submitted = (this.playerSubmittedWords.get(p.id) || []).filter(Boolean);
            if (submitted.length > 0) {
                const pick = submitted[Math.floor(Math.random() * submitted.length)];
                pool.push(pick);
            }
        }
        // Compléter avec des mots par défaut uniques jusqu'à 25
        const used = new Set(pool.map(w => w.toUpperCase()));
        const shuffledDefaults = [...defaultWords].sort(() => Math.random() - 0.5);
        for (const w of shuffledDefaults) {
            if (pool.length >= 25) break;
            const up = String(w).toUpperCase();
            if (!used.has(up)) {
                pool.push(up);
                used.add(up);
            }
        }
        this.words = pool.slice(0, 25);
        this.teamLayout = this.generateTeamLayout();
        this.revealedWords.clear();
        this.redScore = 0;
        this.blueScore = 0;
        this.currentTeam = Math.random() < 0.5 ? 'red' : 'blue';
        this.currentClue = { word: '', number: 0 };
    }

    generateTeamLayout() {
        const layout = new Array(25).fill('neutral');
        
        // Placer l'assassin
        layout[Math.floor(Math.random() * 25)] = 'assassin';
        
        // L'équipe qui commence a 9 mots, l'autre 8 (selon les vraies règles)
        const startingTeam = this.currentTeam;
        const otherTeam = startingTeam === 'red' ? 'blue' : 'red';
        
        // Placer les mots de l'équipe qui commence (9)
        let placed = 0;
        while (placed < 9) {
            const index = Math.floor(Math.random() * 25);
            if (layout[index] === 'neutral') {
                layout[index] = startingTeam;
                placed++;
            }
        }
        
        // Placer les mots de l'autre équipe (8)
        placed = 0;
        while (placed < 8) {
            const index = Math.floor(Math.random() * 25);
            if (layout[index] === 'neutral') {
                layout[index] = otherTeam;
                placed++;
            }
        }
        
        return layout;
    }

    selectWord(wordIndex, playerId) {
        if (this.revealedWords.has(wordIndex)) {
            return false;
        }

        const player = this.players.get(playerId);
        if (!player || player.isSpymaster || player.team !== this.currentTeam) {
            return false;
        }

        const wordType = this.teamLayout[wordIndex];
        this.revealedWords.add(wordIndex);

        if (wordType === 'assassin') {
            // L'équipe qui touche l'assassin perd immédiatement
            this.endGame(this.currentTeam === 'red' ? 'blue' : 'red');
            return { wordType, team: 'assassin', gameEnded: true };
        }

        if (wordType === this.currentTeam) {
            // Mot de l'équipe actuelle - continue le tour
            if (this.currentTeam === 'red') {
                this.redScore++;
            } else {
                this.blueScore++;
            }
            
            // Vérifier si l'équipe a gagné
            const targetScore = this.currentTeam === 'red' ? 9 : 8;
            const currentScore = this.currentTeam === 'red' ? this.redScore : this.blueScore;
            
            if (currentScore >= targetScore) {
                this.endGame(this.currentTeam);
                return { wordType, team: this.currentTeam, gameEnded: true };
            }
            
            // Le tour continue - l'équipe peut deviner un autre mot
            return { wordType, team: this.currentTeam, gameEnded: false, continueTurn: true };
        } else {
            // Mot adverse ou neutre - fin du tour
            this.endTurn();
            return { wordType, team: wordType, gameEnded: false, continueTurn: false };
        }
    }

    endTurn() {
        this.currentTeam = this.currentTeam === 'red' ? 'blue' : 'red';
        this.currentClue = { word: '', number: 0 };
    }

    endGame(winner) {
        this.gameState = 'ended';
        this.winner = winner;
    }

    giveClue(clue, playerId) {
        const player = this.players.get(playerId);
        if (!player || !player.isSpymaster) {
            return false;
        }

        this.currentClue = clue;
        return true;
    }

    switchRole(playerId) {
        const player = this.players.get(playerId);
        if (!player) {
            return false;
        }

        player.isSpymaster = !player.isSpymaster;
        return true;
    }
}

function generateRoomCode() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function findRoomByCode(code) {
    return rooms.get(code);
}

function findRoomByPlayer(playerId) {
    const player = players.get(playerId);
    return player ? rooms.get(player.room) : null;
}

io.on('connection', (socket) => {
    console.log('Nouveau joueur connecté:', socket.id);

    socket.on('create-room', (data) => {
        const roomCode = generateRoomCode();
        const player = {
            id: socket.id,
            name: data.playerName,
            isSpymaster: false
        };
        
        players.set(socket.id, player);
        const room = new Room(roomCode, player);
        rooms.set(roomCode, room);
        
        socket.join(roomCode);
        const currentRoleStatus = room.computeRoleStatus();
        const playersWithWords = room.getPlayersArray().map(p => ({
            ...p,
            hasSubmittedWords: (room.playerSubmittedWords.get(p.id) || []).length > 0
        }));
        
        socket.emit('room-joined', {
            roomCode,
            players: playersWithWords,
            gameStarted: room.gameState !== 'waiting',
            isGameMaster: player.isGameMaster,
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
        
        console.log(`Salle créée: ${roomCode} par ${data.playerName}`);
    });

    socket.on('join-room', (data) => {
        const room = findRoomByCode(data.roomCode);
        if (!room) {
            socket.emit('error', { message: 'Salle introuvable' });
            return;
        }

        if (room.gameState !== 'waiting') {
            socket.emit('error', { message: 'La partie a déjà commencé' });
            return;
        }

        const player = {
            id: socket.id,
            name: data.playerName,
            isSpymaster: false
        };
        
        players.set(socket.id, player);
        room.addPlayer(player);
        socket.join(data.roomCode);
        
        const currentRoleStatus = room.computeRoleStatus();
        const playersWithWords = room.getPlayersArray().map(p => ({
            ...p,
            hasSubmittedWords: (room.playerSubmittedWords.get(p.id) || []).length > 0
        }));
        
        socket.emit('room-joined', {
            roomCode: data.roomCode,
            players: playersWithWords,
            gameStarted: room.gameState !== 'waiting',
            isGameMaster: player.isGameMaster,
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
        
        socket.to(data.roomCode).emit('player-joined', {
            roomCode: data.roomCode,
            players: playersWithWords,
            gameStarted: room.gameState !== 'waiting',
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
        
        console.log(`${data.playerName} a rejoint la salle ${data.roomCode}`);
    });

    socket.on('start-game', (data) => {
        const room = findRoomByPlayer(socket.id);
        const player = players.get(socket.id);
        
        if (!room || !player || player.id !== room.gameMaster) {
            socket.emit('error', { message: 'Seul le maître de partie peut démarrer la partie' });
            return;
        }
        
        if (!room.canStartGame()) {
            socket.emit('error', { message: 'Tous les rôles doivent être remplis pour commencer' });
            return;
        }

        if (!room.canStartGame()) {
            socket.emit('error', { message: 'Chaque joueur doit proposer au moins un mot.' });
            return;
        }

        room.startGame();

        // Émettre des données personnalisées à chaque joueur (isSpymaster) et layout uniquement aux espions
        for (const p of room.getPlayersArray()) {
            io.to(p.id).emit('game-started', {
                words: room.words,
                startingTeam: room.currentTeam,
                isSpymaster: !!p.isSpymaster
            });
            if (p.isSpymaster) {
                io.to(p.id).emit('spymaster-layout', {
                    layout: room.teamLayout
                });
            }
        }
        
        console.log(`Partie démarrée dans la salle ${room.code}`);
    });

    socket.on('submit-words', (data) => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'waiting') {
            return;
        }
        const words = Array.isArray(data.words) ? data.words : [];
        const sanitized = Array.from(new Set(words
            .map(w => String(w).trim().toUpperCase())
            .map(w => w.replace(/\s+/g, ''))
            .filter(w => w.length > 0)
        )).slice(0, 3);
        room.playerSubmittedWords.set(socket.id, sanitized);

        // Mettre à jour l'état du lobby (peut activer le bouton démarrer)
        const currentRoleStatus = room.computeRoleStatus();
        const playersWithWords = room.getPlayersArray().map(p => ({
            ...p,
            hasSubmittedWords: (room.playerSubmittedWords.get(p.id) || []).length > 0
        }));
        
        io.to(room.code).emit('player-joined', {
            roomCode: room.code,
            players: playersWithWords,
            gameStarted: room.gameState !== 'waiting',
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
    });

    socket.on('reset-words', () => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'waiting') {
            return;
        }
        
        // Supprimer les mots soumis par ce joueur
        room.playerSubmittedWords.delete(socket.id);
        
        // Mettre à jour l'état du lobby
        const currentRoleStatus = room.computeRoleStatus();
        const playersWithWords = room.getPlayersArray().map(p => ({
            ...p,
            hasSubmittedWords: (room.playerSubmittedWords.get(p.id) || []).length > 0
        }));
        
        io.to(room.code).emit('player-joined', {
            roomCode: room.code,
            players: playersWithWords,
            gameStarted: room.gameState !== 'waiting',
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
    });

    socket.on('select-role', (data) => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'waiting') {
            socket.emit('error', { message: 'Impossible de sélectionner un rôle' });
            return;
        }

        const success = room.selectRole(socket.id, data.team, data.role);
        if (success) {
            // Recalculer le statut des rôles après chaque sélection
            const currentRoleStatus = room.computeRoleStatus();
            io.to(room.code).emit('role-selected', {
                roomCode: room.code,
                players: room.getPlayersArray(),
                roleStatus: currentRoleStatus,
                canStart: room.canStartGame()
            });
        } else {
            socket.emit('error', { message: 'Erreur lors de la sélection du rôle' });
        }
    });

    socket.on('select-word', (data) => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'playing') {
            return;
        }

        const result = room.selectWord(data.wordIndex, socket.id);
        if (result) {
            io.to(room.code).emit('word-revealed', {
                wordIndex: data.wordIndex,
                team: result.team,
                wordType: result.wordType
            });

            if (result.gameEnded) {
                io.to(room.code).emit('game-ended', {
                    winner: room.winner
                });
            } else if (!result.continueTurn) {
                // Fin du tour - passer à l'équipe suivante
                io.to(room.code).emit('turn-ended', {
                    nextTeam: room.currentTeam
                });
            }
            // Si continueTurn est true, le tour continue pour la même équipe
        }
    });

    socket.on('end-turn', () => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'playing') {
            return;
        }

        room.endTurn();
        io.to(room.code).emit('turn-ended', {
            nextTeam: room.currentTeam
        });
    });

    socket.on('give-clue', (data) => {
        const room = findRoomByPlayer(socket.id);
        if (!room || room.gameState !== 'playing') {
            return;
        }

        if (room.giveClue(data.clue, socket.id)) {
            io.to(room.code).emit('clue-given', data.clue);
        }
    });

    socket.on('switch-role', () => {
        const room = findRoomByPlayer(socket.id);
        if (!room) {
            return;
        }

        if (room.switchRole(socket.id)) {
            const player = players.get(socket.id);
            socket.emit('role-switched', {
                isSpymaster: player.isSpymaster
            });
            // Si le joueur devient espion, lui envoyer le layout
            if (player.isSpymaster && room.teamLayout && room.teamLayout.length === 25) {
                io.to(player.id).emit('spymaster-layout', { layout: room.teamLayout });
            }
        }
    });

    socket.on('play-again', () => {
        const room = findRoomByPlayer(socket.id);
        if (!room) {
            return;
        }

        room.gameState = 'waiting';
        room.revealedWords.clear();
        room.redScore = 0;
        room.blueScore = 0;
        room.currentClue = { word: '', number: 0 };
        
        const currentRoleStatus = room.computeRoleStatus();
        io.to(room.code).emit('player-joined', {
            roomCode: room.code,
            players: room.getPlayersArray(),
            gameStarted: false,
            roleStatus: currentRoleStatus,
            canStart: room.canStartGame()
        });
    });

    socket.on('disconnect', () => {
        const player = players.get(socket.id);
        if (player) {
            const room = findRoomByPlayer(socket.id);
            if (room) {
                room.removePlayer(socket.id);
                
                if (room.players.size === 0) {
                    rooms.delete(room.code);
                    console.log(`Salle ${room.code} supprimée`);
                } else {
                const currentRoleStatus = room.computeRoleStatus();
                socket.to(room.code).emit('player-left', {
                    roomCode: room.code,
                    players: room.getPlayersArray(),
                    gameStarted: room.gameState !== 'waiting',
                    roleStatus: currentRoleStatus,
                    canStart: room.canStartGame()
                });
                }
            }
            
            players.delete(socket.id);
        }
        
        console.log('Joueur déconnecté:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Serveur démarré sur le port ${PORT}`);
});
