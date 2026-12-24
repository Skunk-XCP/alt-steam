# Alt Steam

Launcher indépendant pour Steam sous Windows 64 bits. Projet non officiel, sans affiliation avec Valve.

## Télécharger et jouer

1. Installe Steam et connecte-toi au client officiel.
2. Ouvre la [dernière version](https://github.com/Skunk-XCP/alt-steam/releases/latest) et télécharge **Alt-Steam-…-Windows-x64.zip** dans la section Assets.
3. Extrais tout le ZIP et lance **Alt Steam.exe**. Garde les autres fichiers à côté de l’exécutable.

Le programme est distribué sans signature numérique. Git et Node.js ne sont pas nécessaires pour jouer.

## Mettre à jour

Dans la roue dentée, clique sur **Vérifier les mises à jour**. Cette action interroge GitHub sans transmettre ta bibliothèque. Si une nouvelle version est disponible, ouvre la page GitHub, télécharge le ZIP, ferme Alt Steam et extrais le ZIP dans un nouveau dossier. Les préférences sont conservées dans ton profil Windows. Si tu as épinglé l’ancien exécutable, mets à jour ton raccourci.

## Développement

Sous Windows x64 avec Node.js 24, exécuter `npm ci`, puis `npm start`. Pour compiler un ZIP local, exécuter `node node_modules/electron/install.js` puis `npm run dist`.

Pour publier un correctif depuis la branche main, commencer par enregistrer les modifications dans Git. Sur une copie de travail propre, lancer les commandes suivantes.

```sh
npm test
npm version patch
git push origin main --follow-tags
```

Le tag créé par npm déclenche la compilation et la publication du ZIP sur GitHub Releases. Un simple push sans nouveau tag met uniquement le code à jour. Pour relancer manuellement une publication manquante, sélectionner le tag concerné dans le workflow « Publier Alt Steam ».

## Fonctionnement

Le dossier Steam par défaut est celui de Program Files (x86). Pour un autre emplacement, définir la variable STEAM_PATH avant de lancer Alt Steam. La lecture des manifestes locaux inclut les applications et les jeux installés, tous comptes confondus. Les favoris sont propres à Alt Steam. Les jaquettes absentes du cache sont remplacées par le titre.

Sélectionner un jeu puis Jouer. Le client Steam reste nécessaire pour le lancement, les mises à jour, les licences et les téléchargements. Actualiser après une installation.

**Amis et chat** ouvre steamcommunity.com/chat dans une fenêtre isolée. La session web persiste sur ce PC. Se déconnecter dans Steam Web après utilisation sur un PC partagé. La fermeture du launcher ferme aussi cette fenêtre. Les liens ouvrant de nouvelles fenêtres et les autorisations micro sont bloqués. **Liste d’amis Steam** sollicite le client natif pour utiliser sa session et ses fonctionnalités vocales.

Tests locaux avec `npm test`. Vérification de l’interface dans un profil temporaire avec `npm start -- --smoke`. Ajouter `--check-chat` pour vérifier la redirection vers la connexion Steam.

**Bibliothèque** combine les installations et les jeux, applications et démos des paquets locaux Steam (appinfo v42). Ce catalogue peut inclure des licences expirées ou d’autres comptes, ou omettre des titres absents du cache. Steam vérifie les droits à la demande d’installation. **Installés** limite la vue aux manifestes locaux. Le bouton à droite du tri alterne entre vignettes moyennes et grandes. Le choix est mémorisé sur ce PC.

Le filtre Amis et les bulles de la bannière utilisent les mêmes bibliothèques déjà synchronisées dans le cache du profil Steam local. Cliquer sur un pseudo active ou retire le filtre correspondant.

**Magasin** affiche le site officiel dans une vue isolée. Sa session est conservée en mémoire jusqu’à la fermeture d’Alt Steam. Les nouvelles fenêtres et les redirections hors des domaines Steam autorisés sont bloquées. Pour un parcours externe, utiliser Ouvrir dans Steam.

**Téléchargements** relit toutes les trois secondes les compteurs des manifestes locaux tant que la page reste ouverte. Le client Steam peut les enregistrer avec retard. Gérer dans Steam permet de modifier la file. Test du magasin et de la navigation avec `npm start -- --smoke --check-store`.

**Icône Windows** — Utiliser Alt Steam.lnk. Après un déplacement du dossier, recréer le raccourci avec `npm start -- --shortcut`. Le script `npm run icon` génère les formats PNG et ICO avec le tracé Steam de Simple Icons.

**Navigation** — La barre supérieure regroupe bibliothèque, jeux installés, favoris, nouveautés, magasin, téléchargements et chat. Le journal ouvre le hub Steam dans la session du magasin. La personnalisation nécessite une connexion web. Le menu du chat permet toujours d’ouvrir la liste native. Pour vérifier les largeurs de la barre, utiliser `npm start -- --smoke --check-nav`.

**Apparence** — Cliquer sur la roue dentée, choisir la teinte puis ajuster la saturation et la luminosité dans le carré, ou saisir un code hexadécimal à six chiffres. Appliquer enregistre le choix sur ce PC. Échap annule. Violet d’origine rétablit le thème initial après validation. Les images des jeux et le raccourci Windows restent inchangés. Tester avec `npm start -- --smoke --check-theme`.
