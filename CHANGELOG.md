## [3.0.0](https://github.com/JoRouquette/obsidian-better-soundboard/compare/2.1.1...3.0.0) (2026-12-18)

### ⚠ BREAKING CHANGES

* **ui:** the sidebar is rewritten. Grid tiles, the ambience
slider, the reload button, the JSON playlist editor, per sound
settings and folder selectors are no longer in the sidebar.

### Features

* **ui:** add folder expansion module with tests ([7ee7373](https://github.com/JoRouquette/obsidian-better-soundboard/commit/7ee7373da68098329457fe962e468d0874b73514))
* **ui:** add library tree module with search and sort ([fccdac9](https://github.com/JoRouquette/obsidian-better-soundboard/commit/fccdac929bf4265e183c0318440d3975c80d3dbb))
* **ui:** add pure dock state module with tests ([192f6f7](https://github.com/JoRouquette/obsidian-better-soundboard/commit/192f6f742aae440935859fbfbddb39277f5466f0))
* **ui:** replace the sidebar with a folder list, search and dock ([d981642](https://github.com/JoRouquette/obsidian-better-soundboard/commit/d98164205305ce7e32d3846780c4eae4fc502ca7))

### Bug Fixes

* **ui:** apply the branch review findings ([75bc490](https://github.com/JoRouquette/obsidian-better-soundboard/commit/75bc4909a5c341ecacda69177bfdf832558828d6))

## [2.1.1](https://github.com/JoRouquette/obsidian-better-soundboard/compare/2.1.0...2.1.1) (2026-12-17)

### Bug Fixes

* **data:** valider data.json au chargement et suivre les renommages ([03146e6](https://github.com/JoRouquette/obsidian-better-soundboard/commit/03146e649c01035f7e1e731a40600a4f8712fed0))

## [2.1.0](https://github.com/JoRouquette/obsidian-better-soundboard/compare/2.0.0...2.1.0) (2026-12-17)

### Features

* **library:** ne rescanner que sur les evenements utiles, ajouter un bouton de rechargement ([4816af6](https://github.com/JoRouquette/obsidian-better-soundboard/commit/4816af69d5969e62d2d86ee003630741b3f29a2d))

### Performance Improvements

* **settings:** differer l'ecriture de data.json pour les curseurs et les durees ([c886b4a](https://github.com/JoRouquette/obsidian-better-soundboard/commit/c886b4aa12c89be4b745e7a01fff6a6c0e045d58))

## [2.0.0](https://github.com/JoRouquette/obsidian-better-soundboard/compare/1.4.2...2.0.0) (2026-12-17)

### ⚠ BREAKING CHANGES

* les liens de notes ttrpg-sound:, ttrpg-exclusive-sound:,
ttrpg-playlist: et ttrpg-exclusive-playlist: ne sont plus reconnus, le format
de playlist JSON ttrpg-soundboard-playlist n'est plus lu, les classes et
variables CSS ttrpg-* ne s'appliquent plus (thèmes et snippets à adapter) et
le providerId passe de ttrpg-soundboard à better-soundboard (actions de
TTRPG Tools - Controls à reconfigurer). Remplacer ttrpg- par bsb- dans les
notes et, dans les fichiers *.playlist.json, la valeur du champ format par
bsb-playlist. Les onglets de vue ouverts avant la mise à jour restent vides
jusqu'à leur fermeture.

### Reverts

* **release:** annule la release 1.0.0 publiée par erreur ([08d8c37](https://github.com/JoRouquette/obsidian-better-soundboard/commit/08d8c37ebbc4104ec6b1e0db6db85cfa51a2569f))

### Code Refactoring

* retire les identifiants hérités du fork TTRPG Tools ([225acec](https://github.com/JoRouquette/obsidian-better-soundboard/commit/225acecfd9d25849e29d54d4f3ffb012ad19a36e))

## 1.4.x (history inherited from the fork, before semantic-release)

- Prevented sounds from starting after they were stopped while still loading or decoding.
- Prevented stale playlist starts after rapid Stop, Next, Previous, or restart actions.
- Preserved muted per-sound volume when resuming playback.
- Avoided duplicate simultaneous decoding of the same audio file.
- Stop All now cancels sound and playlist starts that are waiting for a fade-out.
- Prevented playlists from resuming or starting a new track after Stop All was pressed during a playlist restart, track skip, or exclusive playback transition.
- Playlists can now use **Random track loop** mode: one randomly selected track loops continuously, while Next/Previous select another random track.
- Random-track playlist mode supports playlist buttons in notes and respects their optional `#N` / `#A-B` track selection.
- Added JSON-based virtual playlists using `*.playlist.json` files.
- Added a JSON playlist editor for creating, loading, changing, moving and deleting virtual playlists.
- JSON playlists can reference existing audio files from any top-level sound category without copying those files into additional playlist folders.
- Added expandable recursive source-folder browsing in the playlist editor.
- Added add, preview, stop, remove and reorder controls for playlist tracks.
- Preserved editor context while changing tracks: only the affected track pane is updated, while the source tree and its scroll/expanded state remain intact.
- Added support for JSON playlists in both vault and external sound libraries.
- Added the **Insert sound or playlist button into note** command.
- Added a visual note-button designer for selecting sounds or playlists from a category, setting a label and enabling exclusive playback.
- Playlist note buttons can now select arbitrary individual tracks, stored as comma-separated selections such as `#1,3,5-7`.
- Added optional vault images for playlist note buttons.
- Note-button images can now use an optional individual image size, for example `"Soundbar/Thumbnails/rain.png | 64"`.
