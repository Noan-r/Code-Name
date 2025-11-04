# 🎯 Codenames Online

Une version multijoueur en ligne du jeu Codenames que vous pouvez héberger et jouer avec vos amis à distance.

## 🎮 Comment jouer

1. **Créer ou rejoindre une salle** : Entrez votre nom et un code de salle (ou créez-en une nouvelle)
2. **Attendre les joueurs** : Il faut au minimum 4 joueurs pour commencer
3. **Choisir les mots** : Ajoutez vos mots personnalisés ou utilisez les mots par défaut
4. **Commencer la partie** : Les deux premiers joueurs deviennent automatiquement les espions
5. **Jouer** : Les espions donnent des indices, les autres joueurs devinent les mots

## 🚀 Installation et déploiement

### Installation locale

1. **Cloner ou télécharger** les fichiers du projet
2. **Installer Node.js** (version 14 ou plus récente)
3. **Installer les dépendances** :
   `npm install`
4. **Démarrer le serveur** :
   `npm start`
5. **Ouvrir** [http://localhost:3000](http://localhost:3000) dans votre navigateur

### Déploiement en ligne

#### Heroku (Gratuit)

1. **Créer un compte** sur [Heroku](https://heroku.com)
2. **Installer Heroku CLI**
3. **Se connecter** :
   `heroku login`
4. **Créer une app** :
   `heroku create votre-nom-codenames`
5. **Déployer** :
   `git add .`
   `git commit -m "Initial commit"`
   `git push heroku main`

#### Railway (Gratuit)

1. **Créer un compte** sur [Railway](https://railway.app)
2. **Connecter votre GitHub** et importer le projet
3. **Déployer automatiquement**

#### Vercel (Gratuit)

1. **Créer un compte** sur [Vercel](https://vercel.com)
2. **Importer le projet** depuis GitHub
3. **Configurer** les variables d'environnement si nécessaire

#### VPS/Serveur dédié

1. **Installer Node.js** sur votre serveur
2. **Transférer les fichiers** via FTP/SSH
3. **Installer les dépendances** :
   `npm install --production`
4. **Démarrer avec PM2** (recommandé) :
   `npm install -g pm2`
   `pm2 start server.js --name codenames`
   `pm2 startup`
   `pm2 save`

## 🎯 Règles du jeu

### Objectif

Deux équipes (Rouge et Bleue) s'affrontent pour découvrir tous leurs mots en premier.

### Déroulement

- **25 cartes** avec des mots sont disposées sur la table
- **2 espions** (un par équipe) voient quels mots appartiennent à quelle équipe
- **Les autres joueurs** doivent deviner les mots en se basant sur les indices

### Tour de jeu

1. L'espion donne un **indice** (un mot + un nombre)
2. Les coéquipiers désignent des mots un par un
3. Si c'est un mot de l'équipe → continue
4. Si c'est un mot adverse → fin du tour
5. Si c'est neutre → fin du tour
6. Si c'est l'assassin → défaite immédiate

### Interdictions

- Utiliser des mots de la même famille que ceux sur la table
- Faire des signes ou parler pour aider
- Utiliser les homophones des mots sur la table

## 🛠️ Fonctionnalités

- ✅ **Multijoueur en temps réel** avec WebSockets
- ✅ **Mots personnalisés** - Ajoutez vos propres mots
- ✅ **Interface moderne** et responsive
- ✅ **Système de salles** - Code de salle pour jouer avec vos amis
- ✅ **Rôles automatiques** - Espions et joueurs
- ✅ **Scores en temps réel**
- ✅ **Compatible mobile** et desktop

## 🔧 Personnalisation

### Ajouter des mots

Dans le lobby, utilisez la zone de texte "Mots personnalisés" pour ajouter vos propres mots (un par ligne, minimum 25 mots).

### Modifier l'apparence

Éditez le fichier `styles.css` pour personnaliser les couleurs, polices, etc.

### Ajouter des fonctionnalités

Le code est modulaire et facilement extensible. Consultez les fichiers :

- `server.js` - Logique serveur et multijoueur
- `game.js` - Logique client et interface
- `styles.css` - Apparence et design

## 📱 Compatibilité

- ✅ Chrome, Firefox, Safari, Edge
- ✅ Mobile (iOS/Android)
- ✅ Tablettes
- ✅ Desktop

## 🐛 Problèmes connus

- Les mots avec accents peuvent poser problème selon l'encodage
- La synchronisation peut être lente sur des connexions très lentes

## 📄 Licence

MIT License - Libre d'utilisation et de modification.

## 🤝 Contribution

Les contributions sont les bienvenues ! N'hésitez pas à :

- Signaler des bugs
- Proposer des améliorations
- Ajouter de nouvelles fonctionnalités

---

Amusez-vous bien avec Codenames Online ! 🎯
