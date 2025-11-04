class CodenamesGame {
    constructor() {
        this.socket = null;
        this.playerName = '';
        this.roomCode = '';
        this.isSpymaster = false;
        this.currentTeam = 'red';
        this.gameState = 'waiting';
        this.words = [];
        this.revealedWords = new Set();
        this.currentClue = { word: '', number: 0 };
        this.redScore = 0;
        this.blueScore = 0;
        this.isGameMaster = false;
        this.selectedRole = null;
        
        // Mots par défaut supprimés côté client; le serveur charge depuis words.json
        this.defaultWords = [];
        
        this.initializeEventListeners();
    }

    initializeEventListeners() {
        // Écran de connexion
        document.getElementById('join-room-btn').addEventListener('click', () => this.joinRoom());
        document.getElementById('create-room-btn').addEventListener('click', () => this.createRoom());
        
        // Lobby
        document.getElementById('start-game-btn').addEventListener('click', () => this.startGame());
        const submitBtn = document.getElementById('submit-words-btn');
        if (submitBtn) {
            submitBtn.addEventListener('click', () => this.submitWords());
        }
        const resetBtn = document.getElementById('reset-words-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetWordsInputs());
        }
        
        // Sélection des rôles - sera initialisé après le chargement du DOM
        this.initializeRoleButtons();
        
        // Jeu
        document.getElementById('end-turn-btn').addEventListener('click', () => this.endTurn());
        const switchRoleBtn = document.getElementById('switch-role-btn');
        if (switchRoleBtn) {
            switchRoleBtn.addEventListener('click', () => this.switchRole());
        }
        
        // Formulaire d'indice pour les espions
        this.createClueForm();
        
        // Fin de partie
        document.getElementById('play-again-btn').addEventListener('click', () => this.playAgain());
        document.getElementById('back-to-lobby-btn').addEventListener('click', () => this.backToLobby());
        
        // Retour à l'accueil
        document.getElementById('back-to-home-btn').addEventListener('click', () => this.backToHome());
        
        // Entrée clavier
        document.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const activeElement = document.activeElement;
                if (activeElement.id === 'player-name' || activeElement.id === 'room-code') {
                    this.joinRoom();
                }
            }
        });
    }

    initializeRoleButtons() {
        // Initialiser les boutons de rôles dans les deux sections
        document.querySelectorAll('.role-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.selectRole(e.target.dataset.team, e.target.dataset.role));
        });
    }

    connectToServer() {
        this.socket = io();
        
        this.socket.on('connect', () => {
            console.log('Connecté au serveur');
        });

        this.socket.on('room-joined', (data) => {
            this.roomCode = data.roomCode;
            this.isGameMaster = data.isGameMaster;
            this.showScreen('lobby-screen');
            this.updateLobby(data);
        });

        this.socket.on('player-joined', (data) => {
            this.updateLobby(data);
            // Si la partie vient d'être réinitialisée (retour en attente), renvoyer les joueurs au lobby
            if (!data.gameStarted) {
                this.showScreen('lobby-screen');
                this.gameState = 'waiting';
            }
        });

        this.socket.on('player-left', (data) => {
            this.updateLobby(data);
        });

        this.socket.on('game-started', (data) => {
            this.startGameClient(data);
        });

        this.socket.on('spymaster-layout', (data) => {
            this.spymasterLayout = data.layout;
            if (this.isSpymaster && this.gameState === 'playing') {
                this.createGameBoard();
            }
        });

        this.socket.on('word-revealed', (data) => {
            this.revealWord(data.wordIndex, data.team, data.wordType);
        });

        this.socket.on('turn-ended', (data) => {
            this.endTurnClient(data);
        });

        this.socket.on('game-ended', (data) => {
            this.endGame(data);
        });

        this.socket.on('clue-given', (data) => {
            this.updateClue(data);
        });

        this.socket.on('role-switched', (data) => {
            this.isSpymaster = data.isSpymaster;
            this.updateRoleDisplay();
        });

        this.socket.on('role-selected', (data) => {
            this.updateLobby(data);
        });

        this.socket.on('role-status-updated', (data) => {
            this.updateRoleStatus(data);
        });
    }

    joinRoom() {
        const playerName = document.getElementById('player-name').value.trim();
        const roomCode = document.getElementById('room-code').value.trim();
        
        if (!playerName) {
            alert('Veuillez entrer votre nom');
            return;
        }
        
        this.playerName = playerName;
        this.roomCode = roomCode;
        
        this.connectToServer();
        
        if (roomCode) {
            this.socket.emit('join-room', { playerName, roomCode });
        } else {
            this.socket.emit('create-room', { playerName });
        }
    }

    createRoom() {
        const playerName = document.getElementById('player-name').value.trim();
        
        if (!playerName) {
            alert('Veuillez entrer votre nom');
            return;
        }
        
        this.playerName = playerName;
        this.connectToServer();
        this.socket.emit('create-room', { playerName });
    }

    updateLobby(data) {
        document.getElementById('current-room-code').textContent = data.roomCode;
        document.getElementById('player-count').textContent = data.players.length;
        
        const playersList = document.getElementById('players-list');
        playersList.innerHTML = '';
        
        data.players.forEach(player => {
            const playerDiv = document.createElement('div');
            let roleText = '';
            let roleClass = '';
            let playerName = player.name;
            
            // Vérifier si le joueur a soumis des mots
            const hasSubmittedWords = this.playerHasSubmittedWords(player.id, data);
            
            // Ajouter la couronne pour le maître de partie
            if (player.isGameMaster) {
                playerName = `👑 ${player.name}`;
            } else if (player.team && player.role && hasSubmittedWords) {
                // Ajouter la coche verte pour les joueurs avec rôle + mots (sauf le maître)
                playerName = `✅ ${player.name}`;
            }
            
            if (player.team && player.role) {
                roleText = `<br><small>${player.role === 'spymaster' ? '🕵️‍♂️ Espion' : '🧑‍💼​ Agent'}</small>`;
                roleClass = `${player.team} ${player.role}`;
            } else {
                // Joueur sans rôle
                roleClass = 'no-role';
                roleText = '<br><small>En attente de sélection...</small>';
            }
            
            playerDiv.className = `player-item ${roleClass}`;
            playerDiv.innerHTML = `
                <strong>${playerName}</strong>
                ${roleText}
            `;
            playersList.appendChild(playerDiv);
        });
        
        // Afficher/masquer les contrôles selon le rôle
        const gameMasterControls = document.getElementById('game-master-controls');
        const gameMasterRoleSelection = document.getElementById('game-master-role-selection');
        const roleSelection = document.getElementById('role-selection');
        
        if (this.isGameMaster) {
            gameMasterControls.style.display = 'block';
            gameMasterRoleSelection.style.display = 'block';
            roleSelection.style.display = 'none';
        } else {
            gameMasterControls.style.display = 'none';
            gameMasterRoleSelection.style.display = 'none';
            roleSelection.style.display = 'block';
        }
        
        // Afficher les champs de mots pour tous les joueurs
        const wordsSection = document.querySelector('.setting-group');
        if (wordsSection) {
            wordsSection.style.display = 'block';
        }
        
        // Mettre à jour le statut des rôles
        if (data.roleStatus) {
            this.updateRoleStatus(data.roleStatus);
        }
        
        const startBtn = document.getElementById('start-game-btn');
        
        // Le bouton n'est visible et actif que pour le maître de partie
        if (this.isGameMaster) {
            startBtn.disabled = !data.canStart || data.gameStarted;
            
            if (data.gameStarted) {
                startBtn.textContent = 'Partie en cours...';
                startBtn.style.background = '#6c757d';
            } else if (data.canStart) {
                startBtn.textContent = 'Commencer la partie';
                startBtn.style.background = '#28a745';
            } else {
                startBtn.textContent = 'Commencer la partie';
                startBtn.style.background = '#6c757d';
            }
        }
    }

    selectRole(team, role) {
        if (this.selectedRole) {
            // Désélectionner le rôle précédent dans toutes les sections
            const prevBtns = document.querySelectorAll(`[data-team="${this.selectedRole.team}"][data-role="${this.selectedRole.role}"]`);
            prevBtns.forEach(btn => btn.classList.remove('selected'));
        }
        
        // Sélectionner le nouveau rôle dans toutes les sections
        const btns = document.querySelectorAll(`[data-team="${team}"][data-role="${role}"]`);
        btns.forEach(btn => btn.classList.add('selected'));
        
        this.selectedRole = { team, role };
        
        this.socket.emit('select-role', { team, role });
    }

    updateRoleStatus(roleStatus) {
        const statusElements = {
            'red-spymaster': document.getElementById('red-spymaster-status'),
            'red-agent': document.getElementById('red-agent-status'),
            'blue-spymaster': document.getElementById('blue-spymaster-status'),
            'blue-agent': document.getElementById('blue-agent-status')
        };
        
        Object.keys(statusElements).forEach(key => {
            const element = statusElements[key];
            if (element) {
                if (roleStatus[key]) {
                    element.textContent = '✅';
                    element.className = 'role-icon ready';
                } else {
                    element.textContent = '❌';
                    element.className = 'role-icon not-ready';
                }
            }
        });
    }

    startGame() {
        console.log('=== CLIENT: Attempting to start game ===');
        console.log('Is game master:', this.isGameMaster);
        console.log('Socket connected:', this.socket && this.socket.connected);
        
        // Le serveur vérifiera que chaque joueur a soumis au moins un mot
        this.socket.emit('start-game');
    }

    submitWords() {
        const inputs = [
            document.getElementById('word1'),
            document.getElementById('word2'),
            document.getElementById('word3')
        ];

        const words = inputs
            .map(i => (i && i.value ? i.value.trim() : ''))
            .filter(Boolean)
            .map(w => w.replace(/\s+/g, '')) // un seul mot
            .map(w => w.toUpperCase())
            .filter(w => w.length > 0);

        const feedback = document.getElementById('words-feedback');

        if (words.length === 0) {
            if (feedback) feedback.textContent = 'Entrez au moins un mot.';
            return;
        }

        // Limiter à 3 et retirer doublons locaux
        const unique = Array.from(new Set(words)).slice(0, 3);

        console.log('=== CLIENT: Submitting words ===');
        console.log('Words:', unique);
        console.log('Socket connected:', this.socket && this.socket.connected);

        this.socket.emit('submit-words', { words: unique });
        if (feedback) feedback.textContent = `Mots soumis: ${unique.join(', ')}`;

        // Désactiver inputs après soumission pour éviter le spam
        inputs.forEach(i => { if (i) i.disabled = true; });
        const btn = document.getElementById('submit-words-btn');
        if (btn) { btn.disabled = true; }
    }

    resetWordsInputs() {
        const inputs = [
            document.getElementById('word1'),
            document.getElementById('word2'),
            document.getElementById('word3')
        ];
        inputs.forEach(i => {
            if (!i) return;
            i.value = '';
            i.disabled = false;
        });
        const submitBtn = document.getElementById('submit-words-btn');
        if (submitBtn) submitBtn.disabled = false;
        const feedback = document.getElementById('words-feedback');
        if (feedback) feedback.textContent = '';
        
        // Notifier le serveur que les mots ont été réinitialisés
        console.log('=== CLIENT: Resetting words ===');
        this.socket.emit('reset-words');
    }

    startGameClient(data) {
        this.gameState = 'playing';
        this.words = data.words;
        this.revealedWords.clear();
        this.redScore = 0;
        this.blueScore = 0;
        this.currentTeam = data.startingTeam;
        this.isSpymaster = !!data.isSpymaster;
        this.spymasterLayout = null;
        
        this.showScreen('game-screen');
        this.createGameBoard();
        this.updateScores();
        this.updateRoleDisplay();
        this.updateCurrentTeam();
    }

    createGameBoard() {
        const grid = document.getElementById('words-grid');
        grid.innerHTML = '';
        
        this.words.forEach((word, index) => {
            const card = document.createElement('div');
            card.className = 'word-card';
            card.textContent = word;
            card.dataset.index = index;
            
            // Ajouter les couleurs pour les espions
            if (this.isSpymaster && this.spymasterLayout && this.spymasterLayout[index]) {
                card.classList.add(this.spymasterLayout[index]);
            }
            
            // Seuls les agents peuvent cliquer sur les cartes
            if (!this.isSpymaster) {
                card.addEventListener('click', () => this.selectWord(index));
            }
            
            grid.appendChild(card);
        });
        
        // Initialiser l'interface des joueurs
        this.updatePlayerInterface();
    }


    selectWord(index) {
        if (this.isSpymaster || this.revealedWords.has(index)) {
            return;
        }
        
        // Vérifier que c'est le tour de l'équipe du joueur
        const player = this.getCurrentPlayer();
        if (!player || player.team !== this.currentTeam) {
            return;
        }
        
        this.socket.emit('select-word', { wordIndex: index });
    }

    getCurrentPlayer() {
        // Cette méthode devrait retourner les infos du joueur actuel
        // Pour l'instant, on utilise les données stockées
        return {
            team: this.selectedRole ? this.selectedRole.team : null
        };
    }

    revealWord(wordIndex, team, wordType) {
        const card = document.querySelector(`[data-index="${wordIndex}"]`);
        if (card) {
            card.classList.add('revealed', team, wordType);
            this.revealedWords.add(wordIndex);
            
            // Mettre à jour les scores seulement si c'est un mot de l'équipe
            if (wordType === 'red') {
                this.redScore++;
            } else if (wordType === 'blue') {
                this.blueScore++;
            }
            
            this.updateScores();
            
            if (wordType === 'assassin') {
                // L'équipe qui touche l'assassin perd
                const losingTeam = this.currentTeam;
                const winningTeam = losingTeam === 'red' ? 'blue' : 'red';
                this.endGame({ winner: winningTeam });
            }
        }
    }

    endTurn() {
        this.socket.emit('end-turn');
    }

    endTurnClient(data) {
        this.currentTeam = data.nextTeam;
        this.currentClue = { word: '', number: 0 };
        this.updateCurrentTeam();
        this.updateClue(this.currentClue);
    }

    switchRole() {
        this.socket.emit('switch-role');
    }

    createClueForm() {
        const container = document.getElementById('clue-form-container');
        if (!container) return;
        
        // Éviter les doublons
        if (document.getElementById('clue-form')) return;
        
        const clueForm = document.createElement('div');
        clueForm.className = 'clue-form';
        clueForm.id = 'clue-form';
        clueForm.innerHTML = `
            <h4>Donner un indice</h4>
            <div class="clue-inputs">
                <input type="text" id="clue-word-input" placeholder="Mot indice" maxlength="20">
                <input type="number" id="clue-number-input" placeholder="Nombre" min="1" max="9">
                <button id="give-clue-btn">Donner l'indice</button>
            </div>
        `;
        
        container.appendChild(clueForm);
        
        document.getElementById('give-clue-btn').addEventListener('click', () => this.giveClue());
        
        // Entrée clavier pour l'indice
        document.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && this.isSpymaster) {
                const activeElement = document.activeElement;
                if (activeElement.id === 'clue-word-input' || activeElement.id === 'clue-number-input') {
                    this.giveClue();
                }
            }
        });
    }

    giveClue() {
        const word = document.getElementById('clue-word-input').value.trim();
        const number = parseInt(document.getElementById('clue-number-input').value);
        
        if (!word || !number || number < 1 || number > 9) {
            alert('Veuillez entrer un mot et un nombre valide (1-9)');
            return;
        }
        
        // Vérifier que le mot n'est pas déjà sur la table
        const wordExists = this.words.some(w => w.toLowerCase() === word.toLowerCase());
        if (wordExists) {
            alert('Ce mot est déjà présent sur la table !');
            return;
        }
        
        this.socket.emit('give-clue', { 
            clue: { word: word.toUpperCase(), number } 
        });
        
        // Vider le formulaire
        document.getElementById('clue-word-input').value = '';
        document.getElementById('clue-number-input').value = '';
    }

    updateRoleDisplay() {
        // Afficher/masquer le formulaire d'indice selon le rôle
        const form = document.getElementById('clue-form');
        if (form) {
            form.style.display = this.isSpymaster ? 'block' : 'none';
        }
        // Recréer le board pour refléter les couleurs et clics
        if (this.gameState === 'playing') {
            this.createGameBoard();
        }
    }

    updateCurrentTeam() {
        const teamElement = document.getElementById('current-team');
        const teamName = this.currentTeam === 'red' ? 'Rouge' : 'Bleue';
        teamElement.textContent = `Tour de l'équipe ${teamName}`;
        
        // Mettre à jour l'encadrement des scores
        const redTeam = document.getElementById('red-team-score');
        const blueTeam = document.getElementById('blue-team-score');
        
        if (redTeam && blueTeam) {
            redTeam.classList.toggle('current-turn', this.currentTeam === 'red');
            blueTeam.classList.toggle('current-turn', this.currentTeam === 'blue');
        }
        
        // Mettre à jour l'interface pour indiquer qui peut jouer
        this.updatePlayerInterface();
    }

    updatePlayerInterface() {
        const wordCards = document.querySelectorAll('.word-card');
        const player = this.getCurrentPlayer();
        
        wordCards.forEach(card => {
            if (this.isSpymaster) {
                // Les espions ne peuvent pas cliquer sur les cartes
                card.style.cursor = 'default';
                card.style.opacity = '1';
            } else if (player && player.team === this.currentTeam) {
                // L'équipe actuelle peut jouer
                card.style.cursor = 'pointer';
                card.style.opacity = '1';
            } else {
                // L'autre équipe ne peut pas jouer
                card.style.cursor = 'not-allowed';
                card.style.opacity = '0.6';
            }
        });
    }

    updateClue(clue) {
        document.getElementById('clue-word').textContent = clue.word || '-';
        document.getElementById('clue-number').textContent = clue.number || '-';
    }

    updateScores() {
        document.getElementById('red-score').textContent = this.redScore;
        document.getElementById('blue-score').textContent = this.blueScore;
    }

    endGame(data) {
        this.gameState = 'ended';
        this.showScreen('game-over-screen');
        
        const winner = data.winner;
        const winnerMessage = document.getElementById('winner-message');
        const winnerName = winner === 'red' ? 'Rouge' : 'Bleue';
        winnerMessage.textContent = `L'équipe ${winnerName} a gagné !`;
        
        document.getElementById('final-red-score').textContent = this.redScore;
        document.getElementById('final-blue-score').textContent = this.blueScore;
    }

    playAgain() {
        this.socket.emit('play-again');
    }

    backToLobby() {
        this.showScreen('lobby-screen');
    }

    backToHome() {
        if (this.socket) {
            this.socket.disconnect();
        }
        this.showScreen('login-screen');
        // Réinitialiser les champs
        document.getElementById('player-name').value = '';
        document.getElementById('room-code').value = '';
    }

    playerHasSubmittedWords(playerId, data) {
        // Vérifier si un joueur a soumis des mots en utilisant les données du serveur
        const player = data.players.find(p => p.id === playerId);
        return player ? player.hasSubmittedWords : false;
    }

    showScreen(screenId) {
        document.querySelectorAll('.screen').forEach(screen => {
            screen.classList.remove('active');
        });
        document.getElementById(screenId).classList.add('active');
    }
}

// Initialiser le jeu
const game = new CodenamesGame();
