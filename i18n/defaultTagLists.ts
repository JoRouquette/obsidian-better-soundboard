/** The names of the default tag lists, as `French|English`. Kept apart from the dictionaries: they become user data. */

export interface DefaultTagList {
  id: string;
  name: string;
  categories: { name: string; tags: string[] }[];
}

const category = (name: string, tags: string) => ({
  name,
  tags: tags.split(", "),
});

export const DEFAULT_TAG_LISTS: readonly DefaultTagList[] = [
  {
    id: "places",
    name: "Lieux|Places",
    categories: [
      category(
        "Intérieur|Indoors",
        "Maison|House, Taverne|Tavern, Château|Castle, Temple|Temple, Échoppe|Shop, Théâtre|Theater, Bibliothèque|Library, Prison|Prison",
      ),
      category(
        "Ville|Town",
        "Place|Square, Marché|Market, Port|Harbor, Ruelle|Alley, Forge|Forge, Écurie|Stable, Rempart|Rampart",
      ),
      category(
        "Nature sauvage|Wilderness",
        "Forêt|Forest, Plaine|Plain, Montagne|Mountain, Marais|Swamp, Désert|Desert, Jungle|Jungle, Toundra|Tundra, Côte|Coast",
      ),
      category(
        "Souterrain|Underground",
        "Grotte|Cave, Tunnel|Tunnel, Mine|Mine, Égouts|Sewers, Abîme|Abyss, Lac souterrain|Underground lake, Donjon|Dungeon, Cachot|Cell, Crypte|Crypt, Catacombes|Catacombs, Tombeau|Tomb",
      ),
    ],
  },
  {
    id: "nature",
    name: "Nature et météo|Nature and weather",
    categories: [
      category(
        "Météo|Weather",
        "Pluie|Rain, Averse|Downpour, Orage|Thunderstorm, Tonnerre|Thunder, Foudre|Lightning, Tempête|Storm, Vent|Wind, Neige|Snow, Blizzard|Blizzard, Grêle|Hail, Brouillard|Fog, Canicule|Heatwave",
      ),
      category(
        "Eau|Water",
        "Source|Spring, Ruisseau|Stream, Rivière|River, Cascade|Waterfall, Lac|Lake, Mer|Sea, Vagues|Waves, Fontaine|Fountain, Gouttes|Drops, Sous l'eau|Underwater",
      ),
      category(
        "Catastrophes naturelles|Natural disasters",
        "Séisme|Earthquake, Éruption|Eruption, Avalanche|Avalanche, Éboulement|Landslide, Inondation|Flood, Raz-de-marée|Tidal wave, Tornade|Tornado, Ouragan|Hurricane, Feu de forêt|Wildfire",
      ),
      category(
        "Feu|Fire",
        "Feu de camp|Campfire, Torche|Torch, Incendie|Blaze, Lave|Lava",
      ),
      category(
        "Moment|Time of day",
        "Aube|Dawn, Jour|Day, Crépuscule|Dusk, Nuit|Night",
      ),
    ],
  },
  {
    id: "creatures",
    name: "Créatures|Creatures",
    categories: [
      category(
        "Bêtes domestiques|Domestic animals",
        "Chien|Dog, Chat|Cat, Cheval|Horse, Bétail|Cattle",
      ),
      category(
        "Bêtes sauvages|Wild animals",
        "Loup|Wolf, Ours|Bear, Lion|Lion, Tigre|Tiger, Serpent|Snake, Oiseau|Bird, Insectes|Insects",
      ),
      category(
        "Monstres|Monsters",
        "Gobelin|Goblin, Troll|Troll, Ogre|Ogre, Géant|Giant, Dragon|Dragon, Démon|Demon, Sorcière|Witch",
      ),
      category(
        "Morts-vivants|Undead",
        "Squelette|Skeleton, Zombie|Zombie, Goule|Ghoul, Spectre|Wraith, Vampire|Vampire, Liche|Lich",
      ),
      category(
        "Humanoïdes|Humanoids",
        "Homme|Man, Femme|Woman, Enfant|Child, Vieillard|Elder, Elfe|Elf, Nain|Dwarf, Orc|Orc",
      ),
      category(
        "Voix|Voices",
        "Foule|Crowd, Chuchotement|Whisper, Chant|Singing, Rires|Laughter, Pleurs|Weeping, Cris|Shouts",
      ),
    ],
  },
  {
    id: "action",
    name: "Action et combat|Action and combat",
    categories: [
      category(
        "Armes|Weapons",
        "Épée|Sword, Dague|Dagger, Hache|Axe, Masse|Mace, Marteau|Hammer, Lance|Spear, Fouet|Whip, Arc|Bow, Arbalète|Crossbow, Flèche|Arrow, Fronde|Sling, Bouclier|Shield, Armure|Armor, Arme à feu|Firearm, Arme de siège|Siege weapon, Catapulte|Catapult, Bélier de siège|Battering ram, Canon|Cannon",
      ),
      category(
        "Bataille|Battle",
        "Duel|Duel, Charge|Charge, Cor de guerre|War horn, Explosion|Explosion, Mort|Death",
      ),
      category(
        "Magie|Magic",
        "Sort|Spell, Invocation|Summoning, Rituel|Ritual, Malédiction|Curse, Soin|Healing, Portail|Portal",
      ),
      category(
        "Déplacement|Movement",
        "Pas|Footsteps, Course|Running, Chevauchée|Riding, Envol|Taking flight, Nage|Swimming, Charrette|Cart, Navire|Ship, Armée|Army",
      ),
      category(
        "Tension|Tension",
        "Infiltration|Infiltration, Embuscade|Ambush, Poursuite|Chase, Fuite|Escape, Menace|Threat, Suspense|Suspense, Piège|Trap, Alarme|Alarm, Compte à rebours|Countdown, Battements de cœur|Heartbeat",
      ),
      category(
        "Dénouement|Outcome",
        "Succès|Success, Échec|Failure, Victoire|Victory, Défaite|Defeat, Récompense|Reward, Délivrance|Deliverance, Retournement|Twist, Révélation|Revelation, Deuil|Grief",
      ),
    ],
  },
];
