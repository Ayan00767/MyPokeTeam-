export type PokemonType =
  | 'Normal'
  | 'Fire'
  | 'Water'
  | 'Electric'
  | 'Grass'
  | 'Ice'
  | 'Fighting'
  | 'Poison'
  | 'Ground'
  | 'Flying'
  | 'Psychic'
  | 'Bug'
  | 'Rock'
  | 'Ghost'
  | 'Dragon'
  | 'Dark'
  | 'Steel'
  | 'Fairy';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';

export type StatSpread = Record<StatKey, number>;

export type MoveCategory = 'Physical' | 'Special' | 'Status';

export type LearnMethod = 'level-up' | 'machine' | 'egg' | 'tutor' | 'train' | 'event' | 'other';

export interface PokemonSpecies {
  id: string;
  dex: number;
  pokeapiId: number;
  pokeapiSlug: string;
  hasExactSpriteId: boolean;
  name: string;
  baseSpecies: string;
  forme: string | null;
  types: PokemonType[];
  baseStats: StatSpread;
  bst: number;
  abilities: {
    primary: string[];
    hidden: string | null;
    special: string | null;
  };
  prevo: string | null;
  evos: string[];
  isFullyEvolved: boolean;
  requiredItem: string | null;
  canGigantamax: string | null;
  weightkg: number;
  gen: number;
  region: string;
  isMega: boolean;
  isGmax: boolean;
  isRegional: boolean;
  tier: string | null;
  isNonstandard: string | null;
}

export interface MoveData {
  id: string;
  num: number;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  basePower: number;
  accuracy: number | true;
  pp: number;
  priority: number;
  flags: string[];
  target: string;
  shortDesc: string;
  gen: number;
  isZ: boolean;
  isMax: boolean;
  isNonstandard: string | null;
}

export interface AbilityData {
  id: string;
  num: number;
  name: string;
  shortDesc: string;
  rating: number;
}

export interface ItemData {
  id: string;
  num: number;
  name: string;
  spriteSlug: string;
  category: string;
  isBerry: boolean;
  introGen: number;
  effect: string;
  attachedEffect: string | null;
  megaStone: Record<string, string> | null;
  megaEvolves: string | null;
  zMove: string | boolean | null;
  isNonstandard: string | null;
  inBattleSheet: boolean;
}

export interface NatureData {
  id: string;
  name: string;
  increasedStat: Exclude<StatKey, 'hp'> | null;
  decreasedStat: Exclude<StatKey, 'hp'> | null;
  likesFlavor: string | null;
  hatesFlavor: string | null;
}

export interface LearnedMoveEntry {
  moveId: string;
  move: MoveData;
  methods: {
    method: LearnMethod;
    level?: number;
    label: string;
  }[];
  source: 'pokeapi' | 'showdown-gen';
}

export type GameId =
  | 'rby'
  | 'gs'
  | 'rse'
  | 'frlg'
  | 'dppt'
  | 'hgss'
  | 'bw'
  | 'b2w2'
  | 'xy'
  | 'oras'
  | 'sm'
  | 'usum'
  | 'lgpe'
  | 'swsh'
  | 'bdsp'
  | 'pla'
  | 'sv'
  | 'plza'
  | 'champions'
  | 'home'
  | 'unbound'
  | 'radical_red'
  | 'quetzal';

export interface GameConfig {
  id: GameId;
  name: string;
  region: string;
  gen: number;
  pokeapiVersionGroups: string[];
  hasAbilities: boolean;
  hasHiddenAbilities: boolean;
  hasNatures: boolean;
  hasHeldItems: boolean;
  hasMegaEvolution: boolean;
  hasZMoves: boolean;
  hasDynamax: boolean;
  hasTera: boolean;
  usesChampionsSP: boolean;
  defaultLevel: number;
  isVerified: boolean;
  unverifiedReason?: string;
}

export interface TeamMemberConfig {
  slot: number;
  speciesId: string;
  nickname?: string;
  level: number;
  shiny: boolean;
  ability: string;
  nature: string;
  item: string;
  moves: string[];
  ivs: StatSpread;
  evs: StatSpread;
  sp: StatSpread; // Pokémon Champions Stat Points (0-32 per stat, max 66 total)
  teraType?: PokemonType;
}

export interface LegalityIssue {
  severity: 'error' | 'warning';
  field: 'species' | 'ability' | 'nature' | 'item' | 'moves' | 'stats' | 'game';
  message: string;
}

export interface LegalityResult {
  isLegal: boolean;
  issues: LegalityIssue[];
  illegalMoveIds: string[];
  unverifiedNotes: string[];
}

export interface DataAudit {
  generatedAt: string;
  sources: string[];
  counts: {
    pokemonAndForms: number;
    baseSpecies: number;
    moves: number;
    abilities: number;
    itemsAndBerries: number;
    natures: number;
    learnsetEntries: number;
  };
  attachedSheetFindings: {
    dexMismatches: { name: string; attachedDex: number; verifiedDex: number }[];
    abilityMismatches: {
      dex: number;
      name: string;
      attached: { abilities: string[]; hidden: string | null };
      verified: { abilities: string[]; hidden: string | null };
    }[];
    tmSheetPopulatedPokemon: number;
    tmSheetMissingGames: string[];
    unverifiedGames: string[];
  };
}
