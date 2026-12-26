# Alt Steam

Launcher indépendant pour Steam sous Windows 64 bits. Projet non officiel, sans affiliation avec Valve.

## Télécharger et jouer

1. Pour installer et lancer les jeux Steam, installe Steam et connecte-toi au client officiel.
2. Ouvre la [dernière version](https://github.com/Skunk-XCP/alt-steam/releases/latest) et télécharge **Alt-Steam-…-Windows-x64.zip** dans la section Assets.
3. Extrais tout le ZIP et lance **Alt Steam.exe**. Garde les autres fichiers à côté de l’exécutable.

Le programme est distribué sans signature numérique. Git et Node.js ne sont pas nécessaires pour jouer.

## Mettre à jour

La version portable Windows vérifie les versions stables sur GitHub au démarrage puis toutes les quatre heures, sans transmettre ta bibliothèque. Quand une mise à jour est disponible, une flèche vers le haut dans un cercle apparaît après **Amis et chat**. Enregistre tes brouillons avant de cliquer. Alt Steam télécharge le ZIP, vérifie sa taille et son empreinte SHA-256, puis redémarre au même emplacement. Les préférences restent dans ton profil Windows.

Le dossier doit être accessible en écriture et Windows PowerShell doit être disponible. Pour vérifier manuellement, ouvre les paramètres. Si tu utilises une ancienne version sans mise à jour intégrée ou si l’installation échoue, télécharge le dernier ZIP sur GitHub et extrais-le dans un nouveau dossier. En développement, la vérification manuelle ouvre la page des versions sans modifier le projet.

## Développement

Sous Windows x64 avec Node.js 24, exécuter `npm ci`, puis `npm start`. Pour compiler un ZIP local, exécuter `node node_modules/electron/install.js` puis `npm run dist`.

Pour tester le remplacement et le redémarrage sans publier, exécuter `node package-win.mjs --test` puis `node check-portable.mjs`. Le test utilise une copie temporaire et simule les réponses de GitHub.

Pour publier un correctif depuis la branche main, commencer par enregistrer les modifications dans Git. Sur une copie de travail propre, lancer les commandes suivantes.

```sh
npm test
npm version patch
git push origin main --follow-tags
```

Le tag créé par npm déclenche la compilation et la publication du ZIP sur GitHub Releases. Un simple push sans nouveau tag met uniquement le code à jour. Pour relancer manuellement une publication manquante, sélectionner le tag concerné dans le workflow « Publier Alt Steam ».

## Fonctionnement

Sur un nouveau PC, choisis **Se connecter à Steam** dans la bibliothèque ou dans les paramètres. Utilise la page officielle de Steam. Alt Steam complète la liste locale avec les jeux du compte au démarrage et à chaque actualisation. Steam reçoit les demandes de fiches et de jaquettes. Les titres sans fiche accessible peuvent manquer. Le temps de jeu et les amis proviennent toujours des fichiers locaux.

La session web de bibliothèque reste sur le PC, séparément du magasin et du chat. Utilise **Paramètres → Déconnecter la bibliothèque** sur un PC partagé. Cela efface cette session et laisse les jeux détectés localement. Pour indiquer une installation non détectée, utilise **Choisir le dossier Steam**.

Le dossier Steam par défaut est celui de Program Files (x86). Pour un autre emplacement, définir la variable STEAM_PATH avant de lancer Alt Steam. La lecture des manifestes locaux inclut les applications et les jeux installés, tous comptes confondus. Les favoris sont propres à Alt Steam. Les jaquettes absentes du cache sont remplacées par le titre.

Sélectionner un jeu puis Jouer. Chaque client officiel gère ses licences, ses téléchargements et ses mises à jour. Actualiser après une installation.

### Autres plateformes Windows

Le menu **Plateformes** filtre la bibliothèque. Les logos sur les fiches communes permettent de choisir le client de lancement. Ce choix est mémorisé par jeu. Un filtre de plateforme actif est prioritaire. Les paramètres permettent de masquer chaque bibliothèque supplémentaire. Le temps de jeu, les amis et le panneau de téléchargements concernent Steam.

- **Ubisoft Connect** utilise le cache local de configurations et les installations du registre. Les fiches peuvent inclure des jeux liés à Steam, des offres expirées et des titres retirés. Seul Ubisoft confirme l’accès au lancement. Si le cache est vide, ouvrir Ubisoft Connect puis actualiser Alt Steam.
- **Battle.net** recherche les installations Windows reconnues avec un fichier `.build.info`. Le lancement utilise Battle.net Launcher dans son dossier standard. Selon l’état du client, il peut être nécessaire de confirmer le lancement.
- **EA app** recherche les installations locales avec un fichier `__Installer/installerdata.xml` et un identifiant de contenu. Les bibliothèques en ligne EA et Battle.net ne sont pas synchronisées.

Les visuels complémentaires sont chargés depuis les serveurs d’images Ubisoft et Steam. La détection utilise les fichiers locaux et le registre Windows sans demander d’identifiants. Tester le filtre et le choix de lancement avec `npm start -- --smoke --check-platforms` sur un PC disposant d’un jeu commun à Steam et Ubisoft.

La croix de la fenêtre principale masque Alt Steam et laisse les amis et les conversations ouverts. Clique sur l’icône dans la zone de notification Windows ou relance le raccourci pour retrouver le client. Le clic droit sur l’icône permet d’ouvrir **Amis et chat** ou de **Quitter Alt Steam** complètement. Même après un arrêt complet, le client retrouve sa taille et sa position sur le dernier écran utilisé. Si cet écran est débranché, le client revient sur l’écran principal. Les conversations détachées mémorisent leurs dimensions séparément.

**Amis et chat** ouvre steamcommunity.com/chat dans une fenêtre isolée. La session web persiste sur ce PC. Se déconnecter dans Steam Web après utilisation sur un PC partagé. Les liens ouvrant de nouvelles fenêtres et les autorisations micro sont bloqués. **Liste d’amis Steam** sollicite le client natif pour utiliser sa session et ses fonctionnalités vocales.

La fenêtre **Amis et chat** se réduit à la liste de contacts dès que le dernier onglet de discussion est fermé. Ouvrir une conversation rétablit les deux panneaux. Le bouton ⇄ à côté de ••• change le côté de la liste d’amis. Alt Steam mémorise ce côté, la hauteur de la fenêtre, la largeur de chacun des deux modes et la position sur le dernier écran utilisé. Si cet écran est débranché, la fenêtre revient sur l’écran principal.

Glisser un onglet hors de la fenêtre détache le panneau de discussion avec ses onglets et ses brouillons. Un aperçu translucide suit la souris. Échap annule le glissement. La liste d’amis se prépare en arrière-plan dans la même session Steam. La croix ferme la fenêtre détachée. Pour revenir, déposer l’onglet sur la fenêtre des amis ou cliquer sur **Raccrocher**. Si une autre discussion est déjà ouverte à côté des amis, les deux panneaux de discussion échangent leur place.

Tests locaux avec `npm test`. Vérification de l’interface dans un profil temporaire avec `npm start -- --smoke`. Ajouter `--check-chat` pour vérifier la redirection vers la connexion Steam, le détachement et le retour avec des conversations fictives.

**Bibliothèque** combine les installations et les jeux, applications et démos des paquets locaux Steam (appinfo v42). Ce catalogue peut inclure des licences expirées ou d’autres comptes, ou omettre des titres absents du cache. Steam vérifie les droits à la demande d’installation. **Installés** limite la vue aux manifestes locaux. Le bouton à droite du tri alterne entre vignettes moyennes et grandes. Le choix est mémorisé sur ce PC.

Le filtre Amis et les bulles de la bannière utilisent les mêmes bibliothèques déjà synchronisées dans le cache du profil Steam local. Cliquer sur un pseudo active ou retire le filtre correspondant.

Survole ou clique sur le logo Alt Steam à gauche de la recherche pour ouvrir **Activité** ou **Profil**. Au clavier, utilise Tab pour atteindre le logo, les flèches haut et bas pour choisir, puis Entrée. Échap referme le menu. Le fil et le profil Steam Community utilisent la session web d’**Amis et chat**. Steam peut demander une connexion et détermine quelles activités sont visibles. Sur un PC partagé, déconnecte la session depuis le menu ••• du chat.

**Magasin** affiche le site officiel dans une vue isolée. Sa session est conservée en mémoire jusqu’à la fermeture d’Alt Steam. Les nouvelles fenêtres et les redirections hors des domaines Steam autorisés sont bloquées. Pour un parcours externe, utiliser Ouvrir dans Steam.

**Téléchargements** relit toutes les trois secondes les compteurs des manifestes locaux tant que la page reste ouverte. Le client Steam peut les enregistrer avec retard. Gérer dans Steam permet de modifier la file. Test du magasin et de la navigation avec `npm start -- --smoke --check-store`.

**Icône Windows** — Utiliser Alt Steam.lnk. Après un déplacement du dossier, recréer le raccourci avec `npm start -- --shortcut`. Le script `npm run icon` génère les formats PNG et ICO avec le tracé Steam de Simple Icons.

**Navigation** — La barre supérieure regroupe bibliothèque, jeux installés, favoris, nouveautés, magasin, téléchargements et chat. Le journal ouvre le hub Steam dans la session du magasin. La personnalisation nécessite une connexion web. Le menu du chat permet toujours d’ouvrir la liste native. Pour vérifier les largeurs de la barre, utiliser `npm start -- --smoke --check-nav`.

**Thème** — Dans les paramètres, choisir **Thème**, puis Violet (par défaut), Rouge, Bleu, Jaune ou Vert. **Personnalisé** ouvre la palette avec saisie hexadécimale. Chaque couleur valide est enregistrée immédiatement sur ce PC. Échap ferme les paramètres. Les images des jeux et le raccourci Windows restent inchangés.

**Menu compact** — Activer cette option pour regrouper Magasin, Bibliothèque, Nouveautés, Activité et Profil sous le logo Alt Steam. Le menu apparaît brièvement et le réglage est enregistré immédiatement. Désactiver l’option pour retrouver les trois icônes dans la barre du haut. Tester avec `npm start -- --smoke --check-theme`.
