import type { TranslationKey } from "./en";

export const fr: Record<TranslationKey, string> = {
  "error.unknown": "Erreur inconnue",
  "notice.saveFailed":
    "Impossible d'enregistrer les réglages. Vos dernières modifications risquent d'être perdues.",
  "command.openSoundboard": "Ouvrir le soundboard",
  "command.openView": "Ouvrir la vue du soundboard",
  "command.openSetup": "Ouvrir la page de configuration",
  "command.stopAll": "Arrêter tous les sons",
  "notice.lockStopAll":
    "Better Soundboard\u00a0: le verrou est activé, Tout arrêter est désactivé.",
  "command.toggleDuck": "Activer ou désactiver l'atténuation du volume",
  "command.toggleLock":
    "Activer ou désactiver le verrou des boutons de la barre latérale",
  "command.launchScene": "Lancer une scène",
  "notice.noSceneYet":
    "Aucune scène pour l'instant. Enregistrez le dock comme scène depuis la barre latérale.",
  "command.preload": "Précharger les tampons audio",
  "notice.preloaded.one": "Better Soundboard\u00a0: {count} fichier préchargé.",
  "notice.preloaded.other":
    "Better Soundboard\u00a0: {count} fichiers préchargés.",
  "command.clearCache": "Vider le cache audio décodé (libérer la RAM)",
  "notice.cacheCleared": "Cache audio décodé vidé.",
  "command.reload": "Recharger la liste audio",
  "command.quickPlay": "Lecture rapide d'un son (fenêtre)",
  "notice.noAudioFiles": "Aucun fichier audio trouvé dans la bibliothèque.",
  "command.insertButton":
    "Insérer un bouton de son ou de playlist dans la note",
  "command.editPlaylist": "Créer ou modifier une playlist JSON",
  "notice.nothingPlaying": "Aucun son n'est en cours de lecture.",
  "notice.setupFailed": "Impossible d'ouvrir la page de configuration.",
  "controls.openSoundboard": "Ouvrir le soundboard",
  "controls.views": "Vues",
  "controls.openSoundboardDesc": "Ouvre la vue principale du soundboard.",
  "controls.resumeAll": "Reprendre tous les sons",
  "controls.pauseAll": "Mettre tous les sons en pause",
  "controls.playback": "Lecture",
  "controls.resumeAllDesc": "Reprend tous les sons en pause.",
  "controls.pauseAllDesc": "Met en pause tous les sons en cours.",
  "controls.openSettings": "Ouvrir les réglages du soundboard",
  "controls.management": "Gestion",
  "controls.openSettingsDesc": "Ouvre les réglages de Better Soundboard.",
  "error.unknownControl":
    "Action Soundboard Controls inconnue\u00a0: {actionId}",
  "notice.externalDesktopOnly":
    "Les dossiers de sons externes ne sont disponibles que sur ordinateur.",
  "error.loadLibrary":
    "Impossible de charger la bibliothèque de sons. {message}",
  "notice.ambienceMigrated":
    "Better Soundboard\u00a0: {count} son(s) d'un dossier Ambience appartiennent maintenant à la bande Ambiance.",
  "notice.folderRenamed":
    "Better Soundboard\u00a0: le dossier «\u00a0{folder}\u00a0» a été renommé. Mettez à jour les chemins de dossiers dans les réglages du plugin.",
  "notice.backupFailed":
    "Better Soundboard\u00a0: impossible de copier data.json avant sa mise à jour. Vos réglages ne sont pas enregistrés pendant cette session.",
  "notice.writeBlocked":
    "Better Soundboard\u00a0: vos modifications ne sont pas enregistrées pendant cette session, data.json n'a pas pu être copié au préalable.",
  "rename.vaultOnly":
    "Le renommage n'est possible que si le dossier de sons est dans le coffre.",
  "rename.notInVault":
    "Ce fichier n'est pas dans le coffre, il ne peut donc pas être renommé ici.",
  "rename.fileGone": "Le fichier n'est plus dans le coffre.",
  "rename.noteGone": "La note n'existe plus.",
  "playlist.needsRoot":
    "Les playlists JSON demandent un dossier racine configuré pour les bibliothèques du coffre.",
  "playlist.outsideRoot":
    "Le fichier audio est hors de la racine de la bibliothèque de sons\u00a0: {path}",
  "playlist.jsonNotFound": "Playlist JSON introuvable\u00a0: {path}",
  "playlist.chooseCategory": "Choisissez une catégorie cible pour la playlist.",
  "playlist.enterName": "Saisissez un nom de playlist.",
  "playlist.addTrack": "Ajoutez au moins une piste à la playlist.",
  "playlist.categoryGone": "La catégorie cible sélectionnée n'existe plus.",
  "playlist.jsonOnly":
    "Seules les playlists JSON peuvent être modifiées dans cet éditeur.",
  "playlist.fileExists":
    "Un fichier nommé «\u00a0{fileName}\u00a0» existe déjà dans cette catégorie.",
  "notice.writeBlockedShort":
    "Vos modifications ne sont pas enregistrées pendant cette session\u00a0: data.json n'a pas pu être copié au préalable.",
  "notice.sceneGone": "Better Soundboard\u00a0: cette scène n'existe plus.",
  "command.launchNamedScene": "Lancer la scène\u00a0: {name}",
  "error.metadata": "Impossible de charger les métadonnées audio",
  "label.rootFolder": "(racine)",
  "notice.alreadyPlaying":
    "Better Soundboard\u00a0: {name} est déjà en cours de lecture.",
  "notice.playlistNotFound":
    "Better Soundboard\u00a0: playlist introuvable\u00a0: {path}",
  "notice.rangeNoTracks":
    "La plage de la playlist ne correspond à aucune piste.",
  "notice.openNoteToInsert":
    "Ouvrez une note en mode édition avant d'insérer un bouton de soundboard.",
  "notice.fileNotFound":
    "Better Soundboard\u00a0: fichier introuvable\u00a0: {path}",
  "notice.noEditorInsert": "Aucun éditeur actif où insérer le bouton.",
  "notice.noEditorView": "Aucun éditeur trouvé pour la vue courante.",
  "notice.playlistEmpty": "La playlist n'a aucune piste.",
  "settings.library": "Bibliothèque",
  "settings.location.name": "Emplacement de la bibliothèque de sons",
  "settings.location.vault": "Dans ce coffre",
  "settings.location.external": "Dossier externe (ordinateur uniquement)",
  "settings.location.desc":
    "Choisissez si les sons sont lus depuis ce coffre ou depuis un dossier externe partagé. Les dossiers externes sont disponibles sur ordinateur uniquement.",
  "settings.external.name": "Charger ou recharger la bibliothèque externe",
  "settings.external.desc":
    "Charge une fois le dossier externe configuré. À utiliser après un changement de chemin ou après l'ajout de fichiers hors d'Obsidian.",
  "settings.external.button": "Charger la bibliothèque externe",
  "settings.rootFiles.name": "Inclure les fichiers placés à la racine",
  "settings.rootFiles.desc":
    "Si activé, les fichiers placés directement dans le dossier racine sont listés (sinon seulement ceux des sous-dossiers).",
  "settings.playback": "Lecture",
  "settings.overlap.name": "Autoriser la superposition au redéclenchement",
  "settings.overlap.desc":
    "Permet de jouer le même son plusieurs fois en même temps. Désactivez pour éviter d'empiler le même fichier par des clics répétés.",
  "settings.exclusive.name": "Lecture exclusive",
  "settings.exclusive.desc":
    "Au lancement d'un son ou d'une playlist, fait d'abord disparaître en fondu tous les sons en cours. Utile si vous voulez une seule piste à la fois.",
  "settings.masterVolume": "Volume général",
  "settings.duckLevel.name": "Niveau d'atténuation",
  "settings.duckLevel.desc":
    "Part du volume général conservée tant que le bouton d'atténuation de la barre latérale est actif.",
  "settings.threshold.name":
    "Seuil de lecture accélérée des gros fichiers audio (Mo)",
  "settings.threshold.desc":
    "Les fichiers plus gros que ce seuil sont lus avec HTMLAudioElement pour démarrer plus vite sans décodage complet. 0 pour désactiver.",
  "settings.cache.name": "Cache audio décodé",
  "settings.cache.desc":
    "Limite en mégaoctets des tampons audio décodés en mémoire. 0 désactive le cache (RAM minimale, plus de décodage).",
  "settings.ios.name":
    "Mode de compatibilité avec l'écran verrouillé sur iPad et iPhone",
  "settings.ios.desc":
    "Peut aider si les sons deviennent muets après le verrouillage de l'écran. S'applique aux sons lancés ensuite.",
  "settings.tags": "Tags",
  "settings.manageTags": "Gérer les tags",
  "settings.manageTags.desc":
    "Créez les tags qui trient les sons. Un tag n'a ni type ni volume.",
  "settings.manageBands": "Gérer les bandes",
  "settings.manageBands.desc":
    "Ajoutez des bandes aux trois bandes par défaut (musique, ambiance, effet)\u00a0: chacune a un type et un volume.",
  "settings.tagSounds": "Taguer les sons",
  "settings.tagSounds.desc":
    "Donnez à chaque son ses tags et sa bande. Vous pouvez aussi faire un clic droit sur un son dans la barre latérale.",
  "settings.replaceAmbience.name": "Remplacer les autres ambiances",
  "settings.replaceAmbience.desc":
    "Lancer une ambiance depuis la barre latérale fait disparaître en fondu les autres ambiances. La musique et les effets ne changent pas.",
  "settings.appearance": "Apparence",
  "settings.iconSize.name": "Taille de l'icône des boutons de note (px)",
  "settings.iconSize.desc":
    "Hauteur des images utilisées dans les boutons de note.",
  "settings.thumbnails": "Vignettes",
  "settings.thumbFolder.name": "Utiliser un dossier de vignettes partagé",
  "settings.thumbFolder.desc":
    "Si activé, le plugin cherche les vignettes dans le dossier partagé au lieu du dossier des fichiers audio.",
  "settings.help": "Aide",
  "settings.help.desc": "Ce que chaque champ libre accepte, avec un exemple.",
  "settings.help.button": "Ouvrir l'aide",
  "settings.threshold.descAlt":
    "Les fichiers plus gros que ce seuil sont lus avec HTMLAudioElement pour démarrer plus vite sans décodage complet. 0 pour désactiver.",
  "settings.cache.descAlt":
    "Limite en mégaoctets des tampons audio décodés en mémoire. 0 désactive le cache (mémoire vive minimale, plus de décodage).",
  "settings.ios.nameAlt":
    "Mode de compatibilité avec l'écran verrouillé sur iPad et iPhone",
  "bands.nameRefused":
    "Ce nom est vide, déjà utilisé ou réservé (Musique, Ambiance et Effet sont les bandes par défaut).",
  "type.ambience": "Ambiance",
  "type.music": "Musique",
  "type.effect": "Effet",
  "bandType.ambience": "ambiance",
  "bandType.music": "musique",
  "bandType.effect": "effet",
  "bands.title": "Bandes",
  "bands.intro":
    "Une bande décide du comportement de ses sons (son type) et de leur volume (le sien). Chaque son appartient à une bande par défaut (Musique, Ambiance ou Effet) et peut jouer avec l'une de vos bandes à la place. Supprimer une bande renvoie ses sons vers leur bande par défaut.",
  "bands.empty":
    "Vous n'avez pas encore de bande. Saisissez un nom ci-dessous pour en ajouter une.",
  "bands.new": "Nouvelle bande",
  "common.name": "Nom",
  "bands.newName": "Nom de la nouvelle bande",
  "bands.newType": "Type de la nouvelle bande",
  "common.add": "Ajouter",
  "bands.nameOf": "Nom de la bande {name}",
  "bands.typeOf": "Type de la bande {name}",
  "bands.volumeOf": "Volume de {name}",
  "bands.confirmDelete":
    "Cliquez à nouveau pour supprimer {name}\u202f; ses sons reviennent à leur bande par défaut",
  "bands.delete":
    "Supprimer {name}\u202f; ses sons reviennent à leur bande par défaut",
  "bands.confirmHint":
    "Cliquez à nouveau sur la corbeille pour supprimer cette bande.",
  "editor.title": "Éditeur de playlist JSON",
  "editor.noFolders":
    "Aucun dossier de premier niveau n'est encore disponible dans la bibliothèque de sons.",
  "editor.name": "Nom de la playlist",
  "editor.namePlaceholder": "Bataille dans les ruines",
  "editor.saveIn": "Enregistrer dans la catégorie",
  "editor.load": "Charger une playlist JSON existante",
  "editor.createNew": "Créer une nouvelle playlist",
  "editor.sourceCategory": "Catégorie source",
  "editor.cover": "Image de couverture (facultative)",
  "editor.selectedCover": "Image de couverture choisie dans le coffre",
  "common.chooseVaultImage": "Choisir une image du coffre",
  "common.clear": "Effacer",
  "dock.clearButton": "Vider",
  "editor.available": "Pistes disponibles",
  "editor.tracks": "Pistes de la playlist",
  "common.delete": "Supprimer",
  "common.cancel": "Annuler",
  "editor.save": "Enregistrer la playlist",
  "editor.noCover": "Aucune image de couverture choisie",
  "editor.playlistGone": "La playlist sélectionnée n'existe plus.",
  "editor.loadFailed":
    "Impossible de charger la playlist JSON\u00a0: {message}",
  "editor.noFiles": "Aucun fichier audio dans cette catégorie.",
  "editor.addTrack": "Ajouter la piste à la playlist",
  "editor.preview": "Écouter la piste",
  "editor.stop": "Arrêter la piste",
  "editor.trackCount.one": "{count} piste",
  "editor.trackCount.other": "{count} pistes",
  "editor.addFromSource": "Ajoutez des pistes depuis la liste source.",
  "editor.missing": "Manquant\u00a0: {path}",
  "common.moveUp": "Monter",
  "common.moveDown": "Descendre",
  "editor.removeTrack": "Retirer la piste",
  "editor.saved": "Playlist JSON enregistrée.",
  "editor.saveFailed":
    "Impossible d'enregistrer la playlist JSON\u00a0: {message}",
  "editor.deleted": "Playlist JSON supprimée.",
  "editor.deleteFailed":
    "Impossible de supprimer la playlist JSON\u00a0: {message}",
  "designer.title": "Insérer un bouton de soundboard",
  "designer.noCategories":
    "Aucune catégorie de la bibliothèque de sons n'est encore disponible.",
  "designer.keepAll":
    "Laissez toutes les pistes cochées pour jouer la playlist complète.",
  "designer.insert": "Insérer le bouton",
  "designer.buttonType": "Type de bouton",
  "designer.singleSound": "Son seul",
  "designer.playlist": "Playlist",
  "designer.category": "Catégorie",
  "designer.categoryAria": "Catégorie de la bibliothèque de sons",
  "designer.target": "Son ou playlist",
  "designer.targetAria": "Son ou playlist sélectionné",
  "designer.label": "Libellé du bouton",
  "designer.behavior": "Comportement de lecture",
  "designer.stopOthers": "Arrêter tous les autres sons avant de démarrer",
  "designer.image": "Image du bouton (facultative)",
  "designer.selectedImage": "Image du bouton choisie",
  "designer.imageSize": "Taille de l'image en px (facultative)",
  "designer.imageSizeDesc":
    "Remplace la taille générale des icônes de boutons de note, pour ce bouton seulement.",
  "designer.imageSizeAria": "Taille de l'image du bouton en pixels",
  "designer.globalSize": "Taille générale",
  "designer.noSounds": "Aucun son dans cette catégorie",
  "designer.noPlaylists": "Aucune playlist dans cette catégorie",
  "designer.playlistOption.one": "{name} ({count} piste)",
  "designer.playlistOption.other": "{name} ({count} pistes)",
  "designer.noPlayable": "Cette playlist n'a aucune piste lisible.",
  "designer.includeTrack": "Inclure la piste {index}\u00a0: {name}",
  "designer.noImage": "Aucune image choisie",
  "designer.chooseFirst": "Choisissez d'abord un son ou une playlist.",
  "designer.enterLabel": "Saisissez un libellé de bouton.",
  "designer.selectedNoPlayable":
    "La playlist sélectionnée n'a aucune piste lisible.",
  "designer.selectTrack": "Sélectionnez au moins une piste de la playlist.",
  "designer.sizeRange":
    "La taille de l'image doit être un nombre entier entre 8 et 512.",
  "designer.imageFirst": "Choisissez une image avant de fixer sa taille.",
  "quickPlay.placeholder": "Chercher un son à jouer…",
  "scenes.toLaunch": "Scène à lancer",
  "common.search": "Rechercher",
  "tagging.searchPlaceholder": "Son ou dossier",
  "tagging.noMatch": "Aucun son ne correspond.",
  "tagging.more.one": "{count} son de plus\u00a0: affinez la recherche.",
  "tagging.more.other": "{count} sons de plus\u00a0: affinez la recherche.",
  "tagging.bandWithTags": "Bande {band}. Tags\u00a0: {tags}",
  "tagging.bandNoTag": "Bande {band}. Aucun tag",
  "tags.children": "Sous-tags de {name}",
  "lists.title": "Listes par défaut",
  "lists.hint":
    "Une liste ajoute ses tags. La désactiver retire ceux qu'elle a créés et qu'aucun son ne porte, même renommés ou déplacés.",
  "lists.added": "Liste «\u00a0{name}\u00a0» ajoutée.",
  "lists.removed":
    "Liste «\u00a0{name}\u00a0» désactivée. Les tags utilisés sont conservés.",
  "tags.parent": "Sous",
  "tags.newParent": "Parent du nouveau tag",
  "tags.noParent": "Premier niveau",
  "tags.parentOf": "Parent du tag {name}",
  "usage.tagMoved": "Tag «\u00a0{name}\u00a0» déplacé.",
  "usage.deleteTagChildren.one": "Son sous-tag ({count}) remonte d'un niveau.",
  "usage.deleteTagChildren.other":
    "Ses {count} sous-tags remontent d'un niveau.",
  "tags.nameRefused": "Ce nom est vide ou déjà utilisé par un autre tag.",
  "tags.intro":
    "Un tag trie les sons\u00a0: la recherche trouve un son par ses tags et la bande Mix propose un dé par tag. Il ne change ni la façon dont un son joue ni son volume\u202f; ce sont les bandes qui le font.",
  "tags.empty":
    "Aucun tag pour l'instant. Saisissez un nom ci-dessous pour en ajouter un.",
  "tags.new": "Nouveau tag",
  "tags.newName": "Nom du nouveau tag",
  "tags.nameOf": "Nom du tag {name}",
  "tags.confirmDelete":
    "Cliquez à nouveau pour supprimer {name}\u202f; ses sons le perdent",
  "tags.delete": "Supprimer {name}\u202f; ses sons le perdent",
  "tags.confirmHint":
    "Cliquez de nouveau sur la corbeille pour supprimer ce tag. Ses sous-tags remontent d'un niveau.",
  "picker.searchImage": "Chercher une image du coffre…",
  "player.error":
    "Ce son n'a pas pu être lu\u00a0: le fichier est absent ou son format n'est pas pris en charge. Vérifiez qu'il est toujours dans la bibliothèque.",
  "library.allSounds": "Tous les sons",
  "library.favorites": "Favoris",
  "library.recent": "Récents",
  "library.searchLabel": "Chercher des sons par nom ou tag",
  "library.searchPlaceholder": "Chercher par nom ou tag",
  "library.show": "Afficher",
  "library.filterTags": "Filtrer par tags",
  "library.sounds": "Sons",
  "library.details": "Détails du son",
  "library.selectHint": "Sélectionnez un son pour voir ses détails.",
  "library.emptyExternal":
    "Aucun son trouvé. Le dossier de sons externe est illisible ou ne contient aucun son\u00a0: vérifiez son chemin dans les réglages du plugin.",
  "library.emptyVault":
    "Aucun son trouvé. Vérifiez le dossier de sons dans les réglages du plugin.",
  "library.noMatch":
    "Aucun son ne correspond. Effacez la recherche ou les tags.",
  "library.noFavorites":
    "Pas encore de favori. Sélectionnez un son et utilisez le bouton Favori.",
  "library.noRecent":
    "Rien de joué récemment. Les sons lancés depuis la barre latérale apparaissent ici.",
  "page.scene": "Scène",
  "page.usage": "Réglages d'usage",
  "page.title": "Configuration du soundboard",
  "page.desktopOnly":
    "La page de configuration est réservée à l'application de bureau. Utilisez la barre latérale sur cet appareil.",
  "page.sections": "Sections de la page de configuration",
  "rename.newName": "Nouveau nom",
  "common.rename": "Renommer",
  "rename.keepNotes": "Garder les notes telles quelles",
  "common.dismiss": "Fermer",
  "rename.cannot": "Ce son ne peut pas être renommé ici.",
  "rename.label": "Renommer {name}",
  "rename.renaming": "Renommage…",
  "rename.failed": "Impossible de renommer\u00a0: {message}",
  "rename.done": "Renommé en {name}.",
  "rename.settingsNotSaved":
    "Le son est renommé, mais ses réglages n'ont pas pu être enregistrés. Ils le seront à la prochaine modification.",
  "rename.playlistsToEdit":
    "Ces playlists JSON citent encore l'ancien fichier et doivent être modifiées à la main\u00a0: {list}.",
  "rename.searching": "Recherche dans les notes…",
  "rename.searchFailed": "Impossible de chercher dans les notes.",
  "rename.updating": "Mise à jour des notes…",
  "rename.notesUnchanged": "Les notes n'ont pas été modifiées.",
  "scenes.name": "Nom de la scène",
  "scenes.delete": "Supprimer la scène",
  "scenes.confirmDeletion": "Confirmer la suppression",
  "common.confirmDelete": "Confirmer la suppression",
  "scenes.sounds": "Sons de la scène, dans leur ordre de démarrage",
  "scenes.addSound": "Ajouter un son",
  "scenes.previewHint":
    "L'écoute ici est un aperçu. Une scène se lance depuis la barre latérale.",
  "scenes.empty":
    "Aucune scène pour l'instant. Sélectionnez un son dans l'onglet Bibliothèque, puis Ajouter à une scène… et Nouvelle scène.",
  "scenes.openGone": "La scène ouverte n'existe plus. Affichage de {name}.",
  "scenes.notLoaded":
    "Bibliothèque non chargée\u00a0: les sons ne peuvent pas être vérifiés, l'ajout, le remplacement, le retrait et l'écoute sont suspendus. Vérifiez le dossier de sons dans les réglages du plugin.",
  "scenes.missingFile":
    "Ce fichier est absent\u00a0: {path}. La barre latérale l'ignore quand elle lance la scène. Remplacez-le ou retirez-le.",
  "common.listen": "Écouter",
  "common.listenTo": "Écouter {label}",
  "common.up": "Monter",
  "scenes.moveUp": "Monter {label}",
  "common.down": "Descendre",
  "scenes.moveDown": "Descendre {label}",
  "common.replace": "Remplacer",
  "scenes.replace": "Remplacer {label}",
  "common.remove": "Retirer",
  "scenes.removeFrom": "Retirer {label} de la scène",
  "scenes.lastSound": "Dernier son\u00a0: supprimez la scène pour le retirer.",
  "scenes.removed": "{name} retiré de {scene}",
  "scenes.changeFailed":
    "La scène n'a pas pu être modifiée. Rouvrez l'onglet et réessayez.",
  "scenes.addTo": "Ajouter un son à {name}",
  "scenes.replaceTitle": "Remplacer {name}",
  "scenes.changedOpen":
    "La scène a changé pendant que la fenêtre était ouverte. Réessayez.",
  "scenes.changedNothing":
    "La scène ou la bibliothèque a changé pendant que la fenêtre était ouverte. Rien n'a été modifié.",
  "scenes.added": "{name} ajouté à {scene}",
  "scenes.replaced": "{old} remplacé par {name}",
  "scenes.deleted": "Scène «\u00a0{name}\u00a0» supprimée.",
  "scenes.needsName": "Une scène doit avoir un nom.",
  "scenes.renamed":
    "Scène renommée en {name}. Sa commande de lancement affiche le nouveau nom après le prochain démarrage.",
  "common.stop": "Arrêter",
  "common.listenToShort": "Écouter",
  "scenes.soundIn": "{name} dans {folder}",
  "picker.noMatch": "Aucun son ne correspond. Modifiez la recherche.",
  "picker.move": "pour se déplacer",
  "picker.choose": "pour choisir",
  "picker.close": "pour fermer",
  "picker.capped":
    "{count} premiers sons sur {total} affichés\u00a0: affinez la recherche.",
  "detail.favorite": "Favori",
  "detail.addToScene": "Ajouter à une scène…",
  "detail.volume": "Volume d'écoute",
  "detail.previewOnly":
    "Aperçu seulement\u00a0: le bouton Tout arrêter de la barre latérale ne l'arrête pas.",
  "band.default": "Bande par défaut",
  "band.overwrite": "Bande de remplacement",
  "detail.listenTo": "Écouter {name}",
  "detail.addToSceneNamed": "Ajouter à une scène… ({name})",
  "detail.cannotJoin":
    "Ce son ne peut pas rejoindre une scène\u00a0: une scène ne contient que des sons d'un dossier de la bibliothèque.",
  "detail.notLoaded":
    "Bibliothèque non chargée\u00a0: les scènes ne sont pas encore modifiables.",
  "detail.newScene": "Nouvelle scène",
  "detail.sceneGone": "Cette scène n'existe plus.",
  "detail.added": "{name} ajouté à {scene}.",
  "detail.addFailed": "Le son n'a pas pu être ajouté à la scène.",
  "detail.addedToNew":
    "{name} ajouté à la nouvelle scène {scene}. Renommez-la dans l'onglet Scène.",
  "detail.createFailed": "La scène n'a pas pu être créée.",
  "detail.noTags":
    "Aucun tag pour l'instant. Créez-en dans l'onglet Réglages d'usage.",
  "detail.loading": "Chargement…",
  "detail.playing": "Lecture en cours",
  "detail.stopped": "Arrêté",
  "usage.yourBands": "Vos bandes",
  "usage.tagsHint":
    "Un tag aide à retrouver les sons. Il ne change jamais la façon dont un son joue.",
  "usage.bandsHint":
    "Une bande décide du comportement de ses sons (son type) et de leur volume. Supprimer une bande renvoie ses sons vers leur bande par défaut.",
  "usage.ownBands": "Vos bandes personnelles",
  "usage.addTag": "Ajouter le tag",
  "usage.addBand": "Ajouter la bande",
  "usage.defaultBands": "Bandes par défaut",
  "usage.defaultBandsHint":
    "Musique, Ambiance et Effet existent toujours. Elles ne peuvent être ni renommées ni supprimées\u202f; vous réglez le volume de chacune.",
  "usage.volumeOfBand": "Volume de la bande {name}",
  "usage.typeOfBand": "Type de la bande {name}",
  "usage.delete": "Supprimer {name}",
  "common.save": "Enregistrer",
  "usage.saveName": "Enregistrer le nouveau nom de {name}",
  "usage.cancelRenaming": "Annuler le renommage de {name}",
  "common.confirmDeleteShort": "Confirmer",
  "usage.confirmDelete": "Confirmer la suppression de {name}",
  "usage.cancelDeleting": "Annuler la suppression de {name}",
  "usage.renamed": "«\u00a0{old}\u00a0» renommé en «\u00a0{name}\u00a0».",
  "usage.countChanged": "Le nombre de sons a changé. {question}",
  "usage.typeChanged": "Le type de «\u00a0{name}\u00a0» est maintenant {type}.",
  "help.title": "Aide des réglages",
  "help.intro":
    "Un champ est vérifié quand vous le quittez ou appuyez sur Entrée. Une valeur refusée n'est pas enregistrée\u00a0: elle reste dans le champ pour que vous la corrigiez, et la raison s'affiche sous le champ. Échap rétablit la valeur enregistrée. Le bouton Restaurer de chaque champ remet la valeur de départ du plugin.",
  "help.contents": "Sommaire de l'aide",
  "help.rule": "Règle\u00a0: {rule}",
  "help.example": "Exemple\u00a0: ",
  "note.externalFolder.name": "Dossier de sons externe",
  "note.externalFolder.desc":
    "Chemin absolu, sur ordinateur, de la bibliothèque audio partagée. La bibliothèque se recharge quand vous quittez le champ\u202f; utilisez la commande de rechargement de la liste audio après avoir modifié des fichiers hors d'Obsidian.",
  "note.externalFolder.rule":
    "Un chemin absolu\u00a0: lettre de lecteur, partage réseau ou chemin depuis la racine. Le dossier doit être lisible.",
  "note.rootFolder.name": "Dossier racine",
  "note.rootFolder.desc":
    "Seuls les sous-dossiers de ce dossier sont proposés.",
  "note.rootFolder.rule":
    "Un dossier qui existe dans ce coffre. Vide autorisé\u00a0: l'ancienne liste de dossiers prend le relais.",
  "note.folders.name": "Dossiers (ancien réglage, séparés par des virgules)",
  "note.folders.desc": "Utilisé seulement si le dossier racine est vide.",
  "note.folders.rule":
    "Noms de dossiers séparés par des virgules. Vide autorisé.",
  "note.extensions.name": "Extensions autorisées",
  "note.extensions.desc":
    "Les types de fichiers audio listés par la bibliothèque.",
  "note.extensions.rule":
    "Lettres et chiffres, sans point, en minuscules. Au moins une. Séparez-les par des virgules ou des espaces.",
  "note.fadeIn.name": "Fondu d'entrée (ms)",
  "note.fadeIn.desc":
    "Durée pour qu'un son atteigne son volume à son démarrage.",
  "note.fade.rule":
    "Un nombre entier de millisecondes de 0 à 30 000. 0 signifie sans fondu.",
  "note.fadeOut.name": "Fondu de sortie (ms)",
  "note.fadeOut.desc": "Durée du fondu d'un son quand vous l'arrêtez.",
  "note.stopAll.name": "Fondu de Tout arrêter (ms)",
  "note.stopAll.desc":
    "Fondu de sortie du bouton Tout arrêter, gardé court pour couper les sons vite.",
  "note.thumbPath.name": "Chemin du dossier de vignettes",
  "note.thumbPath.desc":
    "Chemin, dans le coffre, du dossier des vignettes. Si activé, les vignettes sont cherchées uniquement dans ce dossier (par nom de fichier).",
  "note.thumbPath.rule":
    "Un dossier qui existe dans ce coffre. Vérifié seulement quand le dossier de vignettes partagé est actif.",
  "note.descWithExample": "{desc} Exemple\u00a0: {example}.",
  "field.unreadable":
    "Ce dossier est illisible. Vérifiez qu'il existe et que vous pouvez l'ouvrir.",
  "field.savedRefused": "La valeur enregistrée n'est pas acceptée. {message}",
  "field.saveFailed":
    "La modification n'a pas pu être enregistrée. La valeur enregistrée est conservée.",
  "field.defaultFailed":
    "La valeur par défaut n'a pas pu être enregistrée. La valeur enregistrée est conservée.",
  "dock.playing": "En cours",
  "dock.saveAsScene": "Enregistrer comme scène",
  "dock.saveDock": "Enregistrer le dock comme scène",
  "dock.clear": "Vider le dock",
  "dock.instances": "Joue {count} fois en même temps",
  "dock.timeLeft": "Temps restant",
  "common.pause": "Pause",
  "common.resume": "Reprendre",
  "dock.playAgain": "Rejouer",
  "dock.loop": "Boucle",
  "dock.loopNext": "Boucle, appliquée à la prochaine lecture du son",
  "dock.volume": "Volume",
  "common.close": "Fermer",
  "dock.alreadyThere":
    "Better Soundboard\u00a0: {name} est déjà dans le dock, utilisez sa ligne.",
  "dock.allThere": "Better Soundboard\u00a0: tout est déjà dans le dock.",
  "dock.nothing": "Better Soundboard\u00a0: aucun son à jouer ici.",
  "dock.loading":
    "Better Soundboard\u00a0: la bibliothèque est encore en chargement, réessayez dans un instant.",
  "dock.sceneEmpty":
    "Scène {name}\u00a0: aucun de ses sons n'est dans la bibliothèque.",
  "dock.sceneMissing":
    "Scène {name}\u00a0: {count} son(s) introuvable(s), ignoré(s).",
  "dock.scenePaused":
    "Scène {name}\u00a0: {count} son(s) restent en pause, reprenez-les avec Pause.",
  "dock.playFailed": "Impossible de lire {name}.",
  "folder.random": "Jouer au hasard un son de «\u00a0{name}\u00a0»",
  "common.clickAgainDelete": "Cliquez à nouveau pour supprimer",
  "scenes.title": "Scènes",
  "scenes.launch": "Lancer {name}",
  "scenes.renameOrDelete": "Renommer ou supprimer {name}",
  "sidebar.title": "Soundboard",
  "sidebar.noMatch": "Aucun son ni dossier ne correspond.",
  "sidebar.noSound": "Aucun son trouvé.",
  "sidebar.noFavorite": "Aucun favori. Utilisez l'étoile d'un son.",
  "sidebar.noRecent": "Aucun son récent.",
  "sidebar.noScene": "Aucune scène. Enregistrez les sons en cours comme scène.",
  "sidebar.bandTitle": "Bande {band}",
  "sidebar.tagName": "{name} (tag)",
  "sidebar.sceneSaved": "Scène enregistrée\u00a0: {name}",
  "tagsModal.title": "{name}\u00a0: bande et tags",
  "tagsModal.bandHint":
    "La bande fixe la boucle, le remplacement d'ambiance et le volume du son.",
  "tagsModal.active": "Bande active\u00a0: {name}.",
  "tagsModal.defaultHint": "Un son sans bande propre joue comme un effet.",
  "tagsModal.addBands":
    "Ajoutez vos propres bandes dans les réglages du plugin, avec Gérer les bandes.",
  "tagsModal.overwriteHint":
    "Le son joue avec cette bande au lieu de la bande par défaut, volume compris.",
  "common.none": "Aucune",
  "tagsModal.noTag":
    "Aucun tag pour l'instant. Créez des tags dans les réglages du plugin, section Tags.",
  "top.stopAll": "Tout arrêter",
  "top.master": "Général",
  "top.more": "Plus",
  "top.view": "Vue",
  "top.folders": "Dossiers",
  "top.searchLabel": "Chercher des sons et des dossiers",
  "top.openSetup": "Ouvrir la page de configuration",
  "top.random": "Jouer au hasard un son de «\u00a0{name}\u00a0»",
  "top.resumeAll": "Tout reprendre",
  "top.pauseAll": "Tout mettre en pause",
  "top.pauseAllHint":
    "Tout mettre en pause. Cliquez deux fois pour couper d'un coup.",
  "top.duckOn": "Atténuation active\u00a0: volume baissé",
  "top.duckOff": "Atténuer\u00a0: baisser le volume un moment",
  "top.locked":
    "Verrouillé\u00a0: Tout arrêter, Vider et Fermer sont désactivés, et aucun son n'est coupé par la lecture exclusive ou le remplacement d'ambiance",
  "top.lock":
    "Verrouiller Tout arrêter, Vider et Fermer, et conserver tous les sons en cours",
  "top.sortAsc": "Trier par nom, ordre croissant",
  "top.sortDesc": "Trier par nom, ordre décroissant",
  "scenes.defaultName": "Scène {n}",
  "error.noNode":
    "Les API Node.js ne sont pas disponibles dans cet environnement Obsidian.",
  "error.outsideLibrary":
    "Le chemin de la playlist doit rester dans la bibliothèque de sons.",
  "error.externalDesktop":
    "Les bibliothèques de sons externes sont disponibles sur ordinateur uniquement.",
  "error.notFolder":
    "Le chemin de la bibliothèque de sons externe n'est pas un dossier\u00a0: {path}",
  "error.noExternal": "Aucun dossier de sons externe n'est configuré.",
  "json.nameRequired": "Un nom de playlist est obligatoire.",
  "json.emptyPath":
    "Les pistes d'une playlist ne doivent pas avoir un chemin vide.",
  "json.trackDots":
    "Le chemin d'une piste ne doit pas contenir «\u00a0..\u00a0»\u00a0: {path}",
  "json.emptyCover": "Le chemin de la couverture ne doit pas être vide.",
  "json.coverDots":
    "Le chemin de la couverture ne doit pas contenir «\u00a0..\u00a0»\u00a0: {path}",
  "json.invalid": "JSON invalide dans {source}.",
  "json.notObject": "{source} doit contenir un objet JSON.",
  "json.wrongFormat":
    "{source} n'utilise pas le format «\u00a0{format}\u00a0».",
  "json.wrongVersion":
    "{source} utilise une version de playlist non prise en charge «\u00a0{version}\u00a0».",
  "json.needsName": "{source} doit avoir un «\u00a0name\u00a0» non vide.",
  "json.needsTracks": "{source} doit avoir un tableau «\u00a0tracks\u00a0».",
  "json.trackString":
    "{source}\u00a0: la piste {index} doit être un chemin en texte.",
  "json.coverString":
    "{source}\u00a0: «\u00a0cover\u00a0» doit être un chemin en texte.",
  "rename.forbidden":
    'Ces caractères sont interdits\u00a0: / \\ : * ? " < > |',
  "rename.empty": "Le nom est vide.",
  "rename.invisible":
    "Le nom contient un caractère invisible, une tabulation ou une espace insécable.",
  "rename.dotStart":
    "Un nom ne peut pas commencer par un point (fichier caché).",
  "rename.obsidianChars": "Les caractères # ^ [ ] cassent les liens Obsidian.",
  "rename.dotEnd": "Un nom ne peut pas finir par un point.",
  "rename.extension": "L'extension ne peut pas être changée ici.",
  "rename.reserved": "Ce nom est réservé par Windows.",
  "rename.nameTooLong": "Le nom complet dépasse {max} caractères.",
  "rename.pathTooLong": "Le chemin complet dépasserait {max} caractères.",
  "rename.taken": "Un fichier porte déjà ce nom.",
  "rename.busy": "Arrêtez d'abord ce son.",
  "scenes.moved": "{name} déplacé en position {position} sur {total}",
  "valid.fadeNumber": "Saisissez un nombre de millisecondes, par exemple 3000.",
  "valid.digits":
    "Utilisez uniquement des chiffres, par exemple 3000. Sans signe ni décimales.",
  "valid.fadeMax": "30 000 ms au maximum (30 secondes).",
  "valid.badExtension":
    "«\u00a0{part}\u00a0» n'est pas une extension. Utilisez des lettres et des chiffres, par exemple mp3.",
  "valid.oneExtension":
    "Saisissez au moins une extension, par exemple mp3, ogg.",
  "valid.folderPath": "Saisissez un chemin de dossier, par exemple Soundbar.",
  "valid.insideVault":
    "Utilisez un chemin dans le coffre, sans lecteur ni barre oblique initiale.",
  "valid.dots": "Un chemin de dossier ne peut pas contenir «\u00a0..\u00a0».",
  "valid.noFolder":
    "Il n'y a pas de dossier «\u00a0{path}\u00a0» dans ce coffre.",
  "valid.control": "Ce chemin contient un caractère de contrôle.",
  "valid.wholeDrive":
    "Choisissez un dossier, pas un lecteur entier ni la racine du disque.",
  "valid.absolute": "Utilisez un chemin absolu, par exemple D:\\TTRPG Audio.",
  "band.overwriteGone":
    "Cette bande de remplacement n'existe plus\u00a0: la bande par défaut s'applique.",
  "band.replaces":
    "La bande {name} remplace la bande par défaut pour le comportement et le volume de ce son.",
  "usage.typeName": "Saisissez un nom.",
  "usage.nameTooLong": "Un nom a {max} caractères au maximum.",
  "usage.tagExists": "Un tag nommé «\u00a0{name}\u00a0» existe déjà.",
  "usage.defaultBandName":
    "«\u00a0{name}\u00a0» est le nom d'une bande par défaut.",
  "usage.bandExists": "Une bande nommée «\u00a0{name}\u00a0» existe déjà.",
  "usage.deleteTagUnused":
    "Supprimer le tag «\u00a0{name}\u00a0»\u202f? Aucun son ne l'utilise.",
  "usage.deleteBandUnused":
    "Supprimer la bande «\u00a0{name}\u00a0»\u202f? Aucun son ne l'utilise.",
  "error.noWebAudio": "L'API Web Audio n'est pas disponible",
  "count.sound.one": "{count} son",
  "count.sound.other": "{count} sons",
  "count.note.one": "{count} note",
  "count.note.other": "{count} notes",
  "count.button.one": "{count} bouton",
  "count.button.other": "{count} boutons",
  "rename.unreadable.one":
    "Impossible de lire {notes}\u00a0: ses boutons n’ont pas été vérifiés.",
  "rename.unreadable.other":
    "Impossible de lire {notes}\u00a0: leurs boutons n’ont pas été vérifiés.",
  "rename.stillPoint.one":
    "{buttons} dans {notes} pointe encore vers l’ancien nom.",
  "rename.stillPoint.other":
    "{buttons} dans {notes} pointent encore vers l’ancien nom.",
  "rename.updateNotes": "Mettre à jour {notes}",
  "rename.updated.one": "{count} note mise à jour.",
  "rename.updated.other": "{count} notes mises à jour.",
  "rename.notUpdated": "Impossible de mettre à jour {notes}\u00a0: {list}.",
  "library.capped":
    "{sounds}. {max} premières lignes sur {total} affichées\u00a0: affinez la recherche.",
  "scenes.deleteQuestion.one":
    "Supprimer la scène «\u00a0{name}\u00a0»\u202f? Elle contient {count} son, qui reste dans votre bibliothèque. Sa commande indique seulement que la scène n’existe plus jusqu’au redémarrage d’Obsidian.",
  "scenes.deleteQuestion.other":
    "Supprimer la scène «\u00a0{name}\u00a0»\u202f? Ses {count} sons restent dans votre bibliothèque. Sa commande indique seulement que la scène n’existe plus jusqu’au redémarrage d’Obsidian.",
  "usage.deleteTagUsed.one":
    "Supprimer le tag «\u00a0{name}\u00a0»\u202f? {count} son le perd. Les sons restent dans votre bibliothèque.",
  "usage.deleteTagUsed.other":
    "Supprimer le tag «\u00a0{name}\u00a0»\u202f? {count} sons le perdent. Les sons restent dans votre bibliothèque.",
  "usage.deleteBandUsed.one":
    "Supprimer la bande «\u00a0{name}\u00a0»\u202f? {count} son revient à sa bande par défaut.",
  "usage.deleteBandUsed.other":
    "Supprimer la bande «\u00a0{name}\u00a0»\u202f? {count} sons reviennent à leur bande par défaut.",
  "usage.tagAdded": "Tag «\u00a0{name}\u00a0» ajouté.",
  "usage.bandAdded": "Bande «\u00a0{name}\u00a0» ajoutée.",
  "usage.tagDeleted": "Tag «\u00a0{name}\u00a0» supprimé.",
  "usage.bandDeleted": "Bande «\u00a0{name}\u00a0» supprimée.",
  "usage.newTagName": "Nouveau nom du tag {name}",
  "usage.newBandName": "Nouveau nom de la bande {name}",
  "field.restore": "Rétablir la valeur par défaut de {name} ({value})",
  "field.empty": "vide",
  "settings.language": "Langue",
  "settings.language.name": "Langue de l’interface",
  "settings.language.desc":
    "Système suit la langue d’Obsidian. Les noms des commandes et l’icône du ruban changent après le rechargement du plugin.",
  "library.noTagsYet":
    "Aucun tag pour l'instant\u00a0: ajoutez-en depuis les détails d'un son.",
  "library.nowLoading": "Chargement de {name}…",
  "library.nowPlaying": "Lecture de {name}",
  "library.nowError": "Impossible de lire {name}. {message}",
  "library.rowTags.one": "Tag\u00a0: {names}",
  "library.rowTags.other": "Tags\u00a0: {names}",
  "library.filterTagsNone": "{title} (aucun)",
  "library.filterTagsSelected.one": "{title} ({count} sélectionné)",
  "library.filterTagsSelected.other": "{title} ({count} sélectionnés)",
  "detail.previewNote": "Aperçu local\u00a0: il n'affecte pas la scène.",
  "detail.previewKeys": "Entrée lance la lecture, Échap l'arrête.",
  "detail.tagsOfSound": "Tags de ce son",
  "detail.addTag": "Ajouter un tag",
  "detail.tagSuggestions": "Suggestions de tags",
  "detail.removeTag": "Retirer le tag {name}",
  "detail.createTag": "Créer le tag «\u00a0{name}\u00a0»",
  "detail.noMatch": "Aucune correspondance",
  "detail.suggestions.one": "{count} suggestion",
  "detail.suggestions.other": "{count} suggestions",
  "detail.backspaceAgain":
    "Appuyez de nouveau sur Retour arrière pour retirer {name}",
  "detail.tagNotSaved":
    "Le tag «\u00a0{name}\u00a0» n'a pas pu être enregistré. Rien n'a été modifié.",
  "detail.tagAlready": "Ce son a déjà le tag «\u00a0{name}\u00a0».",
  "detail.tagAdded": "Tag «\u00a0{name}\u00a0» ajouté.",
  "detail.tagRemoved": "Tag retiré.",
  "detail.tagRemovedNamed": "Tag «\u00a0{name}\u00a0» retiré.",
  "volume.muted": "Muet",
  "volume.inPercent": "{label}, en pourcentage",
  "volume.status": "{label}\u00a0: {value}",
  "usage.aboutTags": "À propos des tags",
  "usage.aboutBands": "À propos des bandes",
  "usage.aboutDefaultBands": "À propos des bandes par défaut",
};
