# Umbra

Launcher indépendant pour Steam sous Windows 64 bits. Projet non officiel, sans affiliation avec Valve.

## Télécharger et jouer

1. Pour installer et lancer les jeux Steam, installe Steam et connecte-toi au client officiel.
2. Ouvre la [dernière version](https://github.com/Skunk-XCP/alt-steam/releases/latest) et télécharge **Umbra-…-Windows-x64.zip** dans la section Assets.
3. Extrais tout le ZIP et lance **Umbra.exe**. Garde les autres fichiers à côté de l’exécutable.

Le programme est distribué sans signature numérique. Git et Node.js ne sont pas nécessaires pour jouer.

## Migration depuis Alt Steam

Utilise la mise à jour intégrée pour passer à Umbra. Le ZIP Alt-Steam est réservé aux installations existantes. Le fichier Alt Steam.exe et les anciens raccourcis continuent de lancer Umbra. Les deux éditions partagent le même profil Windows dans `%APPDATA%\Alt Steam`, y compris les favoris, les réglages, les sessions et les imports locaux. Le profil de la préversion Umbra reste indépendant.

## Mettre à jour

La version portable Windows vérifie les versions stables sur GitHub au démarrage puis toutes les quatre heures, sans transmettre ta bibliothèque. Quand une mise à jour est disponible, une flèche vers le haut dans un cercle apparaît après **Amis et chat**. Enregistre tes brouillons avant de cliquer. Umbra télécharge le ZIP, vérifie sa taille et son empreinte SHA-256, puis redémarre au même emplacement. Les préférences restent dans ton profil Windows.

La fenêtre **Redémarrage d’Umbra** indique l’avancement de l’installation jusqu’à la réouverture du client. Elle est gérée par la version déjà installée. Les versions 1.0.5 et antérieures ne l’affichent donc pas lors de leur mise à jour.

Le dossier doit être accessible en écriture et Windows PowerShell doit être disponible. Pour vérifier manuellement, ouvre les paramètres. Si tu utilises une ancienne version sans mise à jour intégrée ou si l’installation échoue, télécharge le dernier ZIP sur GitHub et extrais-le dans un nouveau dossier. En développement, la vérification manuelle ouvre la page des versions sans modifier le projet.

## Développement

Sous Windows x64 avec Node.js 24, exécuter `npm ci`, puis `npm start`. Pour compiler un ZIP local, exécuter `node node_modules/electron/install.js` puis `npm run dist`.

Pour tester le remplacement et le redémarrage sans publier, exécuter `node package-win.mjs --test` puis `node check-portable.mjs`. Le test utilise une copie temporaire et simule les réponses de GitHub. Utiliser `node check-restart.js --migration` avec le tag Git v1.0.7 disponible pour vérifier la conservation du profil, puis `node check-restart.js` pour tester le redémarrage natif d’Umbra.

Pour publier un correctif depuis la branche main, commencer par enregistrer les modifications dans Git. Sur une copie de travail propre, lancer les commandes suivantes.

```sh
npm test
npm version patch
git push origin main --follow-tags
```

Le tag créé par npm déclenche la compilation et la publication du ZIP sur GitHub Releases. Un simple push sans nouveau tag met uniquement le code à jour. Pour relancer manuellement une publication manquante, sélectionner le tag concerné dans le workflow « Publier Umbra ».

## Fonctionnement

Sur un nouveau PC, choisis **Se connecter à Steam** dans la bibliothèque ou dans les paramètres. Utilise la page officielle de Steam. Umbra complète la liste locale avec les jeux du compte au démarrage et à chaque actualisation. Steam reçoit les demandes de fiches et de jaquettes. Les titres sans fiche accessible peuvent manquer. Le temps de jeu et les amis proviennent toujours des fichiers locaux.

La session web de bibliothèque reste sur le PC, séparément du magasin et du chat. Utilise **Paramètres → Déconnecter la bibliothèque** sur un PC partagé. Cela efface cette session et laisse les jeux détectés localement. Pour indiquer une installation non détectée, utilise **Choisir le dossier Steam**.

Le dossier Steam par défaut est celui de Program Files (x86). Pour un autre emplacement, définir la variable STEAM_PATH avant de lancer Umbra. La lecture des manifestes locaux inclut les applications et les jeux installés, tous comptes confondus. Les favoris sont propres à Umbra. Les jaquettes absentes du cache sont remplacées par le titre.

Sélectionner un jeu puis Jouer. Chaque client officiel gère ses licences, ses téléchargements et ses mises à jour. Actualiser après une installation.

### Autres plateformes Windows

Le menu **Plateformes** filtre la bibliothèque. Les logos sur les fiches communes permettent de choisir le client de lancement. Ce choix est mémorisé par jeu. Un filtre de plateforme actif est prioritaire. Les paramètres permettent de masquer chaque bibliothèque supplémentaire. Le temps de jeu, les amis et le panneau de téléchargements concernent Steam.

Dans **Paramètres → Bibliothèques supplémentaires**, clique sur **Gérer** à côté d’une plateforme. Les cases à cocher changent uniquement la visibilité. Les cinq plateformes sont aussi accessibles depuis une bibliothèque vide.

- **GOG GALAXY** — Ouvre le client et laisse-le synchroniser ta bibliothèque. Umbra lit en mode lecture seule les licences GOG de la base locale Galaxy et les jaquettes disponibles. Les jeux des autres services liés à Galaxy sont ignorés. Sur un PC partagé, les données locales peuvent couvrir plusieurs comptes.
- **Epic Games** — Le nouveau lanceur conserve un catalogue et un cache de bibliothèque par compte. Umbra utilise le dernier cache actualisé et complète la détection avec les manifestes des installations classiques. Les extensions identifiées, bonus numériques et logiciels sont exclus. Ouvre la bibliothèque dans le lanceur puis actualise Umbra après un changement de compte.

- **Ubisoft Connect** — Ouvre le client Ubisoft, connecte-toi et affiche ta bibliothèque. Umbra relit le cache local au retour. Si nécessaire, clique sur **Actualiser la bibliothèque**. Des titres non installés, des offres expirées ou des jeux liés à Steam peuvent apparaître. Seul Ubisoft confirme l’accès au lancement.
- **Battle.net** — La connexion facultative utilise le site officiel dans une session web isolée. Umbra demande les noms des jeux au démarrage et à chaque actualisation via la page de gestion du compte. Cette intégration expérimentale dépend du site et peut être incomplète. Les noms restent sur ce PC en cas de panne ou de session expirée. **Déconnecter** efface cette session et sa liste locale. Les installations Windows reconnues restent visibles.
- **EA app** — Après connexion, affiche la bibliothèque dans EA app sans réduire sa fenêtre. **Lire les titres visibles** utilise les libellés accessibles ou, à défaut, la reconnaissance de texte de Windows sur la partie centrale de la fenêtre. Vérifie les propositions, coche les jeux à conserver, ajoute les titres manquants si nécessaire puis enregistre la sélection. Pour une grande bibliothèque, fais défiler EA app et relance la lecture avant d’enregistrer. L’import est expérimental et manuel. La sélection est locale, commune aux comptes EA du profil Windows. Vérifie-la en cas de changement de compte.

Pour les titres importés sans identifiant de lancement, le bouton ouvre le client officiel ou son site de téléchargement. Les jeux installés localement sont prioritaires à nom identique.

Les visuels complémentaires sont chargés depuis les serveurs d’images Ubisoft, Steam, GOG et Epic. La détection utilise les fichiers locaux et le registre Windows sans demander d’identifiants. Tester le filtre et le choix de lancement avec `npm start -- --smoke --check-platforms` sur un PC disposant d’un jeu commun à Steam et Ubisoft.

La croix de la fenêtre principale masque Umbra et laisse les amis et les conversations ouverts. Clique sur l’icône dans la zone de notification Windows ou relance le raccourci pour retrouver le client. Le clic droit sur l’icône permet d’ouvrir **Amis et chat** ou de **Quitter Umbra** complètement. Même après un arrêt complet, le client retrouve sa taille et sa position sur le dernier écran utilisé. Si cet écran est débranché, le client revient sur l’écran principal. Les conversations détachées mémorisent leurs dimensions séparément.

**Amis et chat** ouvre steamcommunity.com/chat dans une fenêtre isolée. La session web persiste sur ce PC. Se déconnecter dans Steam Web après utilisation sur un PC partagé. Les liens ouvrant de nouvelles fenêtres et les autorisations micro sont bloqués. **Liste d’amis Steam** sollicite le client natif pour utiliser sa session et ses fonctionnalités vocales.

La fenêtre Amis affiche uniquement les contacts Steam. Les autres plateformes restent accessibles dans la bibliothèque. La lecture des contacts externes est désactivée.

La fenêtre **Amis et chat** se réduit à la liste de contacts dès que le dernier onglet de discussion est fermé. Ouvrir une conversation rétablit les deux panneaux. Le bouton ⇄ à côté de ••• change le côté de la liste d’amis. Umbra mémorise ce côté, la hauteur de la fenêtre, la largeur de chacun des deux modes et la position sur le dernier écran utilisé. Si cet écran est débranché, la fenêtre revient sur l’écran principal.

Glisser un onglet hors de la fenêtre détache le panneau de discussion avec ses onglets et ses brouillons. Un aperçu translucide suit la souris. Échap annule le glissement. La liste d’amis se prépare en arrière-plan dans la même session Steam. La croix ferme la fenêtre détachée. Déposer un onglet sur la fenêtre des amis pour le raccrocher individuellement. Les discussions déjà ouvertes restent accessibles dans le bandeau.

Pour réunir deux conversations détachées, glisser l’onglet de l’une sur la fenêtre de l’autre. Les onglets du bandeau permettent de passer d’une discussion à l’autre ou d’en sortir une par glissement. La liste d’amis reste à part. **Raccrocher** ramène tous les onglets de la fenêtre auprès de la liste d’amis et conserve l’onglet actif ainsi que les brouillons. La croix Windows ferme toute la fenêtre. Si un panneau contient déjà plusieurs onglets Steam, ils se déplacent ensemble.

Tests locaux avec `npm test`. Vérification de l’interface dans un profil temporaire avec `npm start -- --smoke`. Ajouter `--check-chat` pour vérifier la redirection vers la connexion Steam, le détachement, le regroupement et le retour avec des conversations fictives.

**Bibliothèque** combine les installations et les jeux, applications et démos des paquets locaux Steam (appinfo v42). Ce catalogue peut inclure des licences expirées ou d’autres comptes, ou omettre des titres absents du cache. Steam vérifie les droits à la demande d’installation. **Installés** limite la vue aux manifestes locaux. Le bouton à droite du tri alterne entre vignettes moyennes et grandes. Le choix est mémorisé sur ce PC.

Le filtre Amis et les bulles de la bannière utilisent les mêmes bibliothèques déjà synchronisées dans le cache du profil Steam local. Cliquer sur un pseudo active ou retire le filtre correspondant.

Le menu **Amis** se masque automatiquement en l’absence de profils. Dans **Paramètres**, désactiver **Afficher le filtre Amis** masque le menu et les bulles de la bannière et retire le filtre actif. Ce choix est enregistré immédiatement sur cet appareil.

Survole ou clique sur le logo Umbra à gauche de la recherche pour ouvrir **Activité** ou **Profil**. Au clavier, utilise Tab pour atteindre le logo, les flèches haut et bas pour choisir, puis Entrée. Échap referme le menu. Le fil et le profil Steam Community utilisent la session web d’**Amis et chat**. Steam peut demander une connexion et détermine quelles activités sont visibles. Sur un PC partagé, déconnecte la session depuis le menu ••• du chat.

**Magasin** affiche le site officiel dans une vue isolée. Sa session est conservée en mémoire jusqu’à la fermeture d’Umbra. Les nouvelles fenêtres et les redirections hors des domaines Steam autorisés sont bloquées. Pour un parcours externe, utiliser Ouvrir dans Steam.

**Téléchargements** relit toutes les trois secondes les compteurs des manifestes locaux tant que la page reste ouverte. Le client Steam peut les enregistrer avec retard. Gérer dans Steam permet de modifier la file. Test du magasin et de la navigation avec `npm start -- --smoke --check-store`.

**Icône Windows** — Utiliser Umbra.lnk. Après un déplacement du dossier, recréer le raccourci avec `npm start -- --shortcut`. Le script `npm run icon` génère les formats PNG et ICO à partir de la manette à quatre boutons de `umbra-source.png`.

**Navigation** — La barre supérieure regroupe bibliothèque, jeux installés, favoris, nouveautés, magasin, téléchargements et chat. Le journal ouvre le hub Steam dans la session du magasin. La personnalisation nécessite une connexion web. Le menu du chat permet toujours d’ouvrir la liste native. Pour vérifier les largeurs de la barre, utiliser `npm start -- --smoke --check-nav`.

**Thème** — Dans les paramètres, choisir **Thème**, puis Violet (par défaut), Rouge, Bleu, Jaune ou Vert. **Personnalisé** ouvre la palette avec saisie hexadécimale. Chaque couleur valide est enregistrée immédiatement sur ce PC. Échap ferme les paramètres. Les images des jeux et le raccourci Windows restent inchangés.

**Menu compact** — Activer cette option pour regrouper Magasin, Bibliothèque, Nouveautés, Activité et Profil sous le logo Umbra. Le menu apparaît brièvement et le réglage est enregistré immédiatement. Désactiver l’option pour retrouver les trois icônes dans la barre du haut. Tester avec `npm start -- --smoke --check-theme`.
