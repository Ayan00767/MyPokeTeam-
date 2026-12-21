import type { LoadedDatabase } from './dataStore';
import { toId } from './dataStore';
import { GAME_MAP } from './games';
import { isPokemonLegalInGame } from './legality';
import { ALL_ROLES, getPokemonRole, type PokemonRole } from './roles';
import { calculateStat, sumSpread } from './stats';
import { ALL_TYPES, getTypeEffectiveness } from './typeChart';
import type { GameId, PokemonSpecies, PokemonType, TeamMemberConfig } from '../types/pokemon';

export interface MemberTypeRelation {
  slot: number;
  speciesId: string;
  speciesName: string;
  pokeapiId: number;
  multiplier: number;
  abilityUsed: string | null;
}

export interface DefensiveTypeRow {
  type: PokemonType;
  weak4x: MemberTypeRelation[];
  weak2x: MemberTypeRelation[];
  neutral: MemberTypeRelation[];
  resistHalf: MemberTypeRelation[];
  resistQuarter: MemberTypeRelation[];
  immune: MemberTypeRelation[];
  weakCount: number;
  resistCount: number;
  net: number;
}

export interface OffensiveMoveHit {
  slot: number;
  speciesName: string;
  moveName: string;
  moveType: PokemonType;
  category: 'Physical' | 'Special';
  isStab: boolean;
  multiplier: number;
}

export interface OffensiveTypeRow {
  type: PokemonType;
  superEffectiveMoves: OffensiveMoveHit[];
  neutralMovesCount: number;
  hasStabSE: boolean;
  covered: boolean;
  noNeutralHit: boolean;
}

export interface SuggestedSwap {
  species: PokemonSpecies;
  role: PokemonRole;
  replacesSlot: number;
  replacesName: string;
  reason: string;
  patchesTypes: PokemonType[];
}

export interface ScoreBreakdown {
  total: number;
  defense: number; // max 25
  offense: number; // max 25
  roles: number; // max 20
  speed: number; // max 15
  balance: number; // max 15
}

export interface RegionalBossSpecialty {
  name: string;
  role: string;
  type: PokemonType | 'Mixed';
  rating: 'Strong' | 'Even' | 'Tough' | 'Mixed';
  advantages: string[];
  threats: string[];
}

export interface RegionCompatibilityReport {
  region: string;
  gameId: GameId;
  gameName: string;
  structureNote: string;
  legalMembers: { slot: number; species: PokemonSpecies }[];
  blockedMembers: { slot: number; species: PokemonSpecies; reason: string }[];
  compatibilityStatus: 'Ready' | 'Partial' | 'Limited' | 'Incompatible';
  bossSpecialties: RegionalBossSpecialty[];
  strongCount: number;
  toughCount: number;
  avgCompatibilityScore: number; // 0-100
}

export interface PvpSpeedTier {
  slot: number;
  species: PokemonSpecies;
  speedLv50: number;
  baseSpeed: number;
  speedBoosted: boolean;
  itemName: string;
}

export interface PvpCompatibilityReport {
  legalMembers: { slot: number; species: PokemonSpecies }[];
  blockedMembers: { slot: number; species: PokemonSpecies; reason: string }[];
  duplicateItems: { itemName: string; count: number }[];
  statPointIssues: { slot: number; speciesName: string; message: string }[];
  levelWarnings: number;
  speedTiers: PvpSpeedTier[];
  hasProtectCount: number;
  hasSpeedControl: boolean;
  hasMegaCandidate: boolean;
  singlesScore: number;
  doublesScore: number;
  singlesNotes: string[];
  doublesNotes: string[];
  status: 'Ready' | 'Needs Adjustments' | 'Incompatible';
}

export interface TeamAnalysisResult {
  teamSize: number;
  defensiveChart: DefensiveTypeRow[];
  offensiveCoverage: OffensiveTypeRow[];
  coveredTypesCount: number;
  uncoveredTypes: PokemonType[];
  sharedWeaknesses: DefensiveTypeRow[];
  strongResistances: DefensiveTypeRow[];
  immunities: DefensiveTypeRow[];
  strengths: string[];
  weaknesses: string[];
  warnings: string[];
  roles: Record<PokemonRole, number>;
  missingRoles: PokemonRole[];
  attackSplit: {
    physicalMoves: number;
    specialMoves: number;
    statusMoves: number;
    physicalAttackers: number;
    specialAttackers: number;
  };
  speedControl: {
    maxBaseSpeed: number;
    avgBaseSpeed: number;
    fastCount: number;
    speedControlMoves: string[];
    priorityMoves: string[];
    speedItems: string[];
    hasSpeedControl: boolean;
  };
  score: ScoreBreakdown;
  suggestedSwaps: SuggestedSwap[];
  pvp: PvpCompatibilityReport;
  regionReports: RegionCompatibilityReport[];
}

const SPEED_CONTROL_MOVE_IDS = new Set([
  'tailwind',
  'trickroom',
  'thunderwave',
  'icywind',
  'electroweb',
  'stickyweb',
  'glare',
  'nuzzle',
  'bulldoze',
  'rocktomb',
  'scaryface',
  'stringshot',
  'cottonspore',
  'stunspore',
]);

const SPEED_ITEM_IDS = new Set(['choicescarf', 'boosterenergy', 'ironball', 'roomservice']);

const REGION_LEAGUE_DATA: Record<
  string,
  {
    defaultGameId: GameId;
    structureNote: string;
    bosses: { name: string; role: string; type: PokemonType | 'Mixed' }[];
  }
> = {
  Kanto: {
    defaultGameId: 'frlg',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Brock', role: 'Gym 1', type: 'Rock' },
      { name: 'Misty', role: 'Gym 2', type: 'Water' },
      { name: 'Lt. Surge', role: 'Gym 3', type: 'Electric' },
      { name: 'Erika', role: 'Gym 4', type: 'Grass' },
      { name: 'Koga', role: 'Gym 5', type: 'Poison' },
      { name: 'Sabrina', role: 'Gym 6', type: 'Psychic' },
      { name: 'Blaine', role: 'Gym 7', type: 'Fire' },
      { name: 'Giovanni', role: 'Gym 8', type: 'Ground' },
      { name: 'Lorelei', role: 'Elite Four', type: 'Ice' },
      { name: 'Bruno', role: 'Elite Four', type: 'Fighting' },
      { name: 'Agatha', role: 'Elite Four', type: 'Ghost' },
      { name: 'Lance', role: 'Elite Four', type: 'Dragon' },
      { name: 'Blue', role: 'Champion', type: 'Mixed' },
    ],
  },
  Johto: {
    defaultGameId: 'hgss',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Falkner', role: 'Gym 1', type: 'Flying' },
      { name: 'Bugsy', role: 'Gym 2', type: 'Bug' },
      { name: 'Whitney', role: 'Gym 3', type: 'Normal' },
      { name: 'Morty', role: 'Gym 4', type: 'Ghost' },
      { name: 'Chuck', role: 'Gym 5', type: 'Fighting' },
      { name: 'Jasmine', role: 'Gym 6', type: 'Steel' },
      { name: 'Pryce', role: 'Gym 7', type: 'Ice' },
      { name: 'Clair', role: 'Gym 8', type: 'Dragon' },
      { name: 'Will', role: 'Elite Four', type: 'Psychic' },
      { name: 'Koga', role: 'Elite Four', type: 'Poison' },
      { name: 'Bruno', role: 'Elite Four', type: 'Fighting' },
      { name: 'Karen', role: 'Elite Four', type: 'Dark' },
      { name: 'Lance', role: 'Champion', type: 'Dragon' },
    ],
  },
  Hoenn: {
    defaultGameId: 'oras',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Roxanne', role: 'Gym 1', type: 'Rock' },
      { name: 'Brawly', role: 'Gym 2', type: 'Fighting' },
      { name: 'Wattson', role: 'Gym 3', type: 'Electric' },
      { name: 'Flannery', role: 'Gym 4', type: 'Fire' },
      { name: 'Norman', role: 'Gym 5', type: 'Normal' },
      { name: 'Winona', role: 'Gym 6', type: 'Flying' },
      { name: 'Tate & Liza', role: 'Gym 7 (Doubles)', type: 'Psychic' },
      { name: 'Wallace / Juan', role: 'Gym 8', type: 'Water' },
      { name: 'Sidney', role: 'Elite Four', type: 'Dark' },
      { name: 'Phoebe', role: 'Elite Four', type: 'Ghost' },
      { name: 'Glacia', role: 'Elite Four', type: 'Ice' },
      { name: 'Drake', role: 'Elite Four', type: 'Dragon' },
      { name: 'Steven / Wallace', role: 'Champion', type: 'Steel' },
    ],
  },
  Sinnoh: {
    defaultGameId: 'dppt',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Roark', role: 'Gym 1', type: 'Rock' },
      { name: 'Gardenia', role: 'Gym 2', type: 'Grass' },
      { name: 'Maylene', role: 'Gym 3/4', type: 'Fighting' },
      { name: 'Crasher Wake', role: 'Gym 4/5', type: 'Water' },
      { name: 'Fantina', role: 'Gym 3/5', type: 'Ghost' },
      { name: 'Byron', role: 'Gym 6', type: 'Steel' },
      { name: 'Candice', role: 'Gym 7', type: 'Ice' },
      { name: 'Volkner', role: 'Gym 8', type: 'Electric' },
      { name: 'Aaron', role: 'Elite Four', type: 'Bug' },
      { name: 'Bertha', role: 'Elite Four', type: 'Ground' },
      { name: 'Flint', role: 'Elite Four', type: 'Fire' },
      { name: 'Lucian', role: 'Elite Four', type: 'Psychic' },
      { name: 'Cynthia', role: 'Champion', type: 'Mixed' },
    ],
  },
  Unova: {
    defaultGameId: 'b2w2',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Cheren / Lenora', role: 'Early Gym', type: 'Normal' },
      { name: 'Roxie (B2W2)', role: 'Gym 2', type: 'Poison' },
      { name: 'Burgh', role: 'Gym 3', type: 'Bug' },
      { name: 'Elesa', role: 'Gym 4', type: 'Electric' },
      { name: 'Clay', role: 'Gym 5', type: 'Ground' },
      { name: 'Skyla', role: 'Gym 6', type: 'Flying' },
      { name: 'Brycen (BW)', role: 'Gym 7', type: 'Ice' },
      { name: 'Drayden / Iris', role: 'Dragon Gym', type: 'Dragon' },
      { name: 'Marlon (B2W2)', role: 'Gym 8', type: 'Water' },
      { name: 'Shauntal', role: 'Elite Four', type: 'Ghost' },
      { name: 'Marshal', role: 'Elite Four', type: 'Fighting' },
      { name: 'Grimsley', role: 'Elite Four', type: 'Dark' },
      { name: 'Caitlin', role: 'Elite Four', type: 'Psychic' },
    ],
  },
  Kalos: {
    defaultGameId: 'xy',
    structureNote: '8 Gyms · Elite Four · Champion',
    bosses: [
      { name: 'Viola', role: 'Gym 1', type: 'Bug' },
      { name: 'Grant', role: 'Gym 2', type: 'Rock' },
      { name: 'Korrina', role: 'Gym 3', type: 'Fighting' },
      { name: 'Ramos', role: 'Gym 4', type: 'Grass' },
      { name: 'Clemont', role: 'Gym 5', type: 'Electric' },
      { name: 'Valerie', role: 'Gym 6', type: 'Fairy' },
      { name: 'Olympia', role: 'Gym 7', type: 'Psychic' },
      { name: 'Wulfric', role: 'Gym 8', type: 'Ice' },
      { name: 'Malva', role: 'Elite Four', type: 'Fire' },
      { name: 'Wikstrom', role: 'Elite Four', type: 'Steel' },
      { name: 'Drasna', role: 'Elite Four', type: 'Dragon' },
      { name: 'Siebold', role: 'Elite Four', type: 'Water' },
      { name: 'Diantha', role: 'Champion', type: 'Mixed' },
    ],
  },
  Alola: {
    defaultGameId: 'usum',
    structureNote: 'Island Trials & 4 Kahunas · Elite Four · Title Defense',
    bosses: [
      { name: 'Hala', role: 'Melemele Kahuna', type: 'Fighting' },
      { name: 'Olivia', role: 'Akala Kahuna / E4', type: 'Rock' },
      { name: 'Nanu', role: 'Ula\'ula Kahuna', type: 'Dark' },
      { name: 'Hapu', role: 'Poni Kahuna', type: 'Ground' },
      { name: 'Molayne (USUM)', role: 'Elite Four', type: 'Steel' },
      { name: 'Acerola', role: 'Elite Four', type: 'Ghost' },
      { name: 'Kahili', role: 'Elite Four', type: 'Flying' },
      { name: 'Kukui / Hau', role: 'Champion Match', type: 'Mixed' },
    ],
  },
  Galar: {
    defaultGameId: 'swsh',
    structureNote: '8 Stadium Gyms · Champion Cup Bracket (no Elite Four) · Champion',
    bosses: [
      { name: 'Milo', role: 'Gym 1', type: 'Grass' },
      { name: 'Nessa', role: 'Gym 2', type: 'Water' },
      { name: 'Kabu', role: 'Gym 3', type: 'Fire' },
      { name: 'Bea (Sword)', role: 'Gym 4', type: 'Fighting' },
      { name: 'Allister (Shield)', role: 'Gym 4', type: 'Ghost' },
      { name: 'Opal', role: 'Gym 5', type: 'Fairy' },
      { name: 'Gordie (Sword)', role: 'Gym 6', type: 'Rock' },
      { name: 'Melony (Shield)', role: 'Gym 6', type: 'Ice' },
      { name: 'Piers', role: 'Gym 7', type: 'Dark' },
      { name: 'Raihan', role: 'Gym 8 (Doubles)', type: 'Dragon' },
      { name: 'Leon', role: 'Champion', type: 'Mixed' },
    ],
  },
  Hisui: {
    defaultGameId: 'pla',
    structureNote: 'Noble Pokémon & Expedition Ranks (no Gyms or Elite Four)',
    bosses: [
      { name: 'Kleavor', role: 'Noble 1', type: 'Bug' },
      { name: 'Lilligant (Hisui)', role: 'Noble 2', type: 'Grass' },
      { name: 'Arcanine (Hisui)', role: 'Noble 3', type: 'Fire' },
      { name: 'Electrode (Hisui)', role: 'Noble 4', type: 'Electric' },
      { name: 'Avalugg (Hisui)', role: 'Noble 5', type: 'Ice' },
    ],
  },
  Paldea: {
    defaultGameId: 'sv',
    structureNote: '8 Gyms · Elite Four · Top Champion',
    bosses: [
      { name: 'Katy', role: 'Gym 1', type: 'Bug' },
      { name: 'Brassius', role: 'Gym 2', type: 'Grass' },
      { name: 'Iono', role: 'Gym 3', type: 'Electric' },
      { name: 'Kofu', role: 'Gym 4', type: 'Water' },
      { name: 'Larry', role: 'Gym 5', type: 'Normal' },
      { name: 'Ryme', role: 'Gym 6 (Doubles)', type: 'Ghost' },
      { name: 'Tulip', role: 'Gym 7', type: 'Psychic' },
      { name: 'Grusha', role: 'Gym 8', type: 'Ice' },
      { name: 'Rika', role: 'Elite Four', type: 'Ground' },
      { name: 'Poppy', role: 'Elite Four', type: 'Steel' },
      { name: 'Larry', role: 'Elite Four', type: 'Flying' },
      { name: 'Hassel', role: 'Elite Four', type: 'Dragon' },
      { name: 'Geeta', role: 'Top Champion', type: 'Mixed' },
    ],
  },
};

export const REGION_GAME_CHOICES: Record<string, GameId[]> = {
  Kanto: ['rby', 'frlg', 'lgpe'],
  Johto: ['gs', 'hgss'],
  Hoenn: ['rse', 'oras'],
  Sinnoh: ['dppt', 'bdsp'],
  Unova: ['bw', 'b2w2'],
  Kalos: ['xy', 'plza'],
  Alola: ['sm', 'usum'],
  Galar: ['swsh'],
  Hisui: ['pla'],
  Paldea: ['sv'],
};

function evaluateBossMatchup(
  bossType: PokemonType | 'Mixed',
  defensiveMap: Map<PokemonType, DefensiveTypeRow>,
  offensiveMap: Map<PokemonType, OffensiveTypeRow>
): Pick<RegionalBossSpecialty, 'rating' | 'advantages' | 'threats'> {
  if (bossType === 'Mixed') {
    return {
      rating: 'Mixed',
      advantages: ['Balanced multi-type team'],
      threats: ['Check individual team members in Stage 4 PvE'],
    };
  }

  const defRow = defensiveMap.get(bossType);
  const offRow = offensiveMap.get(bossType);
  const advantages: string[] = [];
  const threats: string[] = [];

  if (offRow && offRow.superEffectiveMoves.length > 0) {
    const names = [...new Set(offRow.superEffectiveMoves.map(m => m.speciesName))].slice(0, 3);
    advantages.push(`SE moves: ${names.join(', ')}`);
  }
  if (defRow && defRow.immune.length > 0) {
    advantages.push(`Immune: ${defRow.immune.map(m => m.speciesName).join(', ')}`);
  } else if (defRow && defRow.resistCount > 0) {
    advantages.push(`Resists: ${[...defRow.resistQuarter, ...defRow.resistHalf].slice(0, 3).map(m => m.speciesName).join(', ')}`);
  }

  if (defRow && defRow.weakCount > 0) {
    threats.push(
      `Weak: ${[...defRow.weak4x, ...defRow.weak2x]
        .slice(0, 3)
        .map(m => `${m.speciesName}${m.multiplier === 4 ? ' (4×)' : ''}`)
        .join(', ')}`
    );
  }
  if (!offRow?.covered) {
    threats.push(`No SE move vs ${bossType}`);
  }

  const score =
    (offRow?.covered ? 2 : -1) +
    (offRow?.hasStabSE ? 1 : 0) +
    (defRow ? defRow.resistCount - defRow.weakCount : 0);

  const rating: 'Strong' | 'Even' | 'Tough' =
    score >= 2 ? 'Strong' : score <= -1 ? 'Tough' : 'Even';

  return { rating, advantages, threats };
}

export function analyzeTeam(
  db: LoadedDatabase,
  slots: (TeamMemberConfig | null)[],
  activeGameId: GameId,
  regionGameOverrides: Partial<Record<string, GameId>> = {}
): TeamAnalysisResult {
  const game = GAME_MAP[activeGameId];
  const members = slots
    .map((m, i) => {
      if (!m || !m.speciesId) return null;
      const species = db.pokemonById.get(m.speciesId);
      if (!species) return null;
      return { member: m, species, slot: i + 1 };
    })
    .filter((x): x is { member: TeamMemberConfig; species: PokemonSpecies; slot: number } => x !== null);

  // 1. 18-Type Defensive Chart (with ability effects)
  const defensiveChart: DefensiveTypeRow[] = ALL_TYPES.map(atkType => {
    const weak4x: MemberTypeRelation[] = [];
    const weak2x: MemberTypeRelation[] = [];
    const neutral: MemberTypeRelation[] = [];
    const resistHalf: MemberTypeRelation[] = [];
    const resistQuarter: MemberTypeRelation[] = [];
    const immune: MemberTypeRelation[] = [];

    for (const { member, species, slot } of members) {
      const ability = game.hasAbilities ? member.ability : undefined;
      const multWithAbility = getTypeEffectiveness(atkType, species.types, ability);
      const multNoAbility = getTypeEffectiveness(atkType, species.types, undefined);
      const entry: MemberTypeRelation = {
        slot,
        speciesId: species.id,
        speciesName: species.name,
        pokeapiId: species.pokeapiId,
        multiplier: multWithAbility,
        abilityUsed: ability && multWithAbility !== multNoAbility ? ability : null,
      };

      if (multWithAbility === 0) immune.push(entry);
      else if (multWithAbility >= 4) weak4x.push(entry);
      else if (multWithAbility > 1) weak2x.push(entry);
      else if (multWithAbility <= 0.25) resistQuarter.push(entry);
      else if (multWithAbility < 1) resistHalf.push(entry);
      else neutral.push(entry);
    }

    const weakCount = weak2x.length + weak4x.length;
    const resistCount = resistHalf.length + resistQuarter.length + immune.length;
    return {
      type: atkType,
      weak4x,
      weak2x,
      neutral,
      resistHalf,
      resistQuarter,
      immune,
      weakCount,
      resistCount,
      net: resistCount - weakCount,
    };
  });

  const defensiveMap = new Map(defensiveChart.map(r => [r.type, r]));

  // 2. 18-Type Offensive Coverage from chosen moves
  let physicalMoves = 0;
  let specialMoves = 0;
  let statusMoves = 0;
  const speedControlMoves: string[] = [];
  const priorityMoves: string[] = [];
  const speedItems: string[] = [];

  for (const { member } of members) {
    if (member.item && SPEED_ITEM_IDS.has(toId(member.item))) {
      speedItems.push(member.item);
    }
    for (const mId of member.moves) {
      if (!mId) continue;
      const mv = db.moves[mId];
      if (!mv) continue;
      if (mv.category === 'Physical') physicalMoves++;
      else if (mv.category === 'Special') specialMoves++;
      else statusMoves++;

      if (SPEED_CONTROL_MOVE_IDS.has(mv.id) && !speedControlMoves.includes(mv.name)) {
        speedControlMoves.push(mv.name);
      }
      if (mv.priority > 0 && mv.category !== 'Status' && !priorityMoves.includes(mv.name)) {
        priorityMoves.push(mv.name);
      }
    }
  }

  const offensiveCoverage: OffensiveTypeRow[] = ALL_TYPES.map(defType => {
    const superEffectiveMoves: OffensiveMoveHit[] = [];
    let neutralMovesCount = 0;

    for (const { member, species, slot } of members) {
      for (const mId of member.moves) {
        if (!mId) continue;
        const mv = db.moves[mId];
        if (!mv || mv.category === 'Status') continue;
        const mult = getTypeEffectiveness(mv.type, [defType]);
        if (mult >= 2) {
          superEffectiveMoves.push({
            slot,
            speciesName: species.name,
            moveName: mv.name,
            moveType: mv.type,
            category: mv.category,
            isStab: species.types.includes(mv.type),
            multiplier: mult,
          });
        } else if (mult === 1) {
          neutralMovesCount++;
        }
      }
    }

    return {
      type: defType,
      superEffectiveMoves,
      neutralMovesCount,
      hasStabSE: superEffectiveMoves.some(m => m.isStab),
      covered: superEffectiveMoves.length > 0,
      noNeutralHit: superEffectiveMoves.length === 0 && neutralMovesCount === 0 && members.length > 0,
    };
  });

  const offensiveMap = new Map(offensiveCoverage.map(r => [r.type, r]));
  const coveredTypesCount = offensiveCoverage.filter(r => r.covered).length;
  const uncoveredTypes = offensiveCoverage.filter(r => !r.covered).map(r => r.type);

  const sharedWeaknesses = defensiveChart
    .filter(r => r.weakCount >= 3 || (r.weak4x.length >= 1 && r.resistCount === 0 && r.weakCount >= 2))
    .sort((a, b) => b.weakCount - a.weakCount || b.weak4x.length - a.weak4x.length);

  const strongResistances = defensiveChart
    .filter(r => r.net >= 2 || r.resistCount >= 3)
    .sort((a, b) => b.net - a.net || b.resistCount - a.resistCount);

  const immunities = defensiveChart.filter(r => r.immune.length > 0);

  // 3. Roles & Attacking Split
  const roles: Record<PokemonRole, number> = {
    'Physical Sweeper': 0,
    'Special Sweeper': 0,
    'Physical Wall': 0,
    'Special Wall': 0,
    'Bulky Attacker': 0,
    'Fast Support': 0,
    Balanced: 0,
  };
  let physicalAttackers = 0;
  let specialAttackers = 0;

  for (const { species } of members) {
    roles[getPokemonRole(species)]++;
    if (species.baseStats.atk >= species.baseStats.spa) physicalAttackers++;
    else specialAttackers++;
  }

  const missingRoles = ALL_ROLES.filter(r => roles[r] === 0 && r !== 'Balanced' && r !== 'Fast Support');

  // 4. Speed Control
  const speeds = members.map(m => m.species.baseStats.spe);
  const maxBaseSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;
  const avgBaseSpeed = speeds.length > 0 ? Math.round(speeds.reduce((a, b) => a + b, 0) / speeds.length) : 0;
  const fastCount = speeds.filter(s => s >= 95).length;
  const hasSpeedControl =
    fastCount >= 2 || speedControlMoves.length > 0 || priorityMoves.length > 0 || speedItems.length > 0;

  // 5. Strengths, Weaknesses & Warnings
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const warnings: string[] = [];

  if (members.length > 0) {
    if (immunities.length > 0) {
      strengths.push(
        `Immune to ${immunities.slice(0, 4).map(r => r.type).join(', ')}${immunities.length > 4 ? ` (+${immunities.length - 4})` : ''} attacks.`
      );
    }
    if (strongResistances.length > 0) {
      strengths.push(
        `Strong resistances against ${strongResistances.slice(0, 4).map(r => r.type).join(', ')}.`
      );
    }
    if (coveredTypesCount >= 12) {
      strengths.push(`Covers ${coveredTypesCount}/18 types with super-effective moves.`);
    } else if (coveredTypesCount >= 8) {
      strengths.push(`Solid ${coveredTypesCount}/18 super-effective move coverage.`);
    }
    if (Math.abs(physicalAttackers - specialAttackers) <= 2 && members.length >= 4) {
      strengths.push(`Balanced offensive core (${physicalAttackers} Physical / ${specialAttackers} Special).`);
    }
    if (speedControlMoves.length > 0) {
      strengths.push(`Speed control available via ${speedControlMoves.slice(0, 3).join(', ')}.`);
    } else if (fastCount >= 2) {
      strengths.push(`${fastCount} fast Pokémon (95+ Base Speed) provide natural speed pressure.`);
    }
    if (priorityMoves.length > 0) {
      strengths.push(`Priority pressure from ${priorityMoves.slice(0, 3).join(', ')}.`);
    }

    // Weaknesses & Warnings
    for (const row of sharedWeaknesses) {
      const msg = `${row.weakCount} Pokémon weak to ${row.type}${row.resistCount === 0 ? ' with no resistance/immunity' : ''}.`;
      weaknesses.push(msg);
      warnings.push(msg);
    }

    const totalDamaging = physicalMoves + specialMoves;
    if (members.length >= 3 && totalDamaging === 0) {
      const msg = 'No damaging moves selected yet — add moves to compute offensive coverage.';
      weaknesses.push(msg);
      warnings.push(msg);
    } else if (uncoveredTypes.length > 0 && totalDamaging > 0) {
      const msg = `No super-effective move against ${uncoveredTypes.slice(0, 5).join(', ')}${uncoveredTypes.length > 5 ? ` (+${uncoveredTypes.length - 5} more)` : ''}.`;
      weaknesses.push(msg);
    }

    const unresisted4x = defensiveChart.filter(r => r.weak4x.length >= 1 && r.resistCount === 0);
    for (const row of unresisted4x) {
      if (!sharedWeaknesses.some(s => s.type === row.type)) {
        weaknesses.push(
          `4× weakness to ${row.type} (${row.weak4x.map(m => m.speciesName).join(', ')}) with no teammate resisting it.`
        );
      }
    }

    if (members.length >= 4 && !hasSpeedControl) {
      const msg = 'Poor speed control — add a 95+ Speed attacker, Choice Scarf, priority move, or Tailwind/Trick Room.';
      weaknesses.push(msg);
      warnings.push(msg);
    }

    if (members.length >= 4 && Math.abs(physicalAttackers - specialAttackers) >= 4) {
      const heavy = physicalAttackers > specialAttackers ? 'Physical' : 'Special';
      const msg = `Heavy ${heavy} attacker imbalance (${physicalAttackers} Phys / ${specialAttackers} Spec).`;
      weaknesses.push(msg);
      warnings.push(msg);
    }

    if (members.length >= 4 && roles['Physical Wall'] === 0 && roles['Special Wall'] === 0) {
      const msg = 'No dedicated defensive wall — bulky setups may struggle to switch in.';
      warnings.push(msg);
    }
    if (members.length >= 4 && roles['Physical Sweeper'] === 0 && roles['Special Sweeper'] === 0) {
      warnings.push('No dedicated sweeper role detected.');
    }
  }

  // 6. Score out of 100 with visible 5-part breakdown
  const sizeFactor = members.length === 0 ? 0 : Math.min(1, members.length / 6);
  const weakPenalty = sharedWeaknesses.reduce((acc, r) => acc + (r.weakCount >= 4 ? 5 : 3) + (r.resistCount === 0 ? 2 : 0), 0);
  const defenseScore = Math.max(
    0,
    Math.min(
      25,
      Math.round((14 + immunities.length * 2 + Math.min(6, strongResistances.length * 1.5) - weakPenalty) * sizeFactor)
    )
  );
  const offenseScore = Math.max(
    0,
    Math.min(25, Math.round((coveredTypesCount / 18) * 25 * (members.length > 0 ? Math.min(1, 0.35 + sizeFactor * 0.65) : 0)))
  );
  const activeRoleCount = ALL_ROLES.filter(r => roles[r] > 0).length;
  const rolesScore = Math.max(0, Math.min(20, Math.round((activeRoleCount / 5) * 20 * sizeFactor)));
  const speedScore =
    members.length === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            15,
            Math.round(
              ((fastCount >= 2 ? 7 : fastCount * 3.5) +
                (speedControlMoves.length > 0 ? 4 : 0) +
                (priorityMoves.length > 0 ? 2 : 0) +
                (speedItems.length > 0 ? 2 : 0)) *
                sizeFactor
            )
          )
        );
  const splitDiff = Math.abs(physicalAttackers - specialAttackers);
  const balanceScore =
    members.length === 0
      ? 0
      : Math.max(0, Math.min(15, Math.round((15 - Math.max(0, splitDiff - 1) * 2.5) * sizeFactor)));

  const score: ScoreBreakdown = {
    total: defenseScore + offenseScore + rolesScore + speedScore + balanceScore,
    defense: defenseScore,
    offense: offenseScore,
    roles: rolesScore,
    speed: speedScore,
    balance: balanceScore,
  };

  // 7. Suggested Legal Swaps
  const suggestedSwaps: SuggestedSwap[] = [];
  if (members.length > 0 && game.isVerified) {
    const patchTypes = sharedWeaknesses.slice(0, 3).map(w => w.type);
    const usedDex = new Set(members.map(m => m.species.dex));
    const neededRole: PokemonRole | null =
      roles['Physical Wall'] === 0 && roles['Special Wall'] === 0
        ? 'Physical Wall'
        : !hasSpeedControl
        ? 'Special Sweeper'
        : physicalAttackers - specialAttackers >= 3
        ? 'Special Sweeper'
        : specialAttackers - physicalAttackers >= 3
        ? 'Physical Sweeper'
        : null;

    // Pick candidate slot to swap: the member contributing to the most shared weaknesses (or highest duplicate type count)
    const targetTypes = new Set(patchTypes);
    const swapCandidates = [...members].sort((a, b) => {
      const aWeak = [...targetTypes].filter(t => getTypeEffectiveness(t, a.species.types, a.member.ability) > 1).length;
      const bWeak = [...targetTypes].filter(t => getTypeEffectiveness(t, b.species.types, b.member.ability) > 1).length;
      return bWeak - aWeak || a.species.bst - b.species.bst;
    });
    const toReplace = swapCandidates[0];

    if (toReplace && (patchTypes.length > 0 || uncoveredTypes.length >= 4 || neededRole)) {
      const legalPool = db.pokemon
        .filter(
          p =>
            p.isFullyEvolved &&
            !p.isGmax &&
            !(p.isMega && !game.hasMegaEvolution) &&
            !usedDex.has(p.dex) &&
            p.bst < 670 &&
            isPokemonLegalInGame(db, p, activeGameId).legal
        )
        .map(p => {
          let fit = p.bst * 0.12;
          const patched: PokemonType[] = [];
          for (const t of patchTypes) {
            const mult = getTypeEffectiveness(t, p.types, p.abilities.primary[0]);
            if (mult === 0) {
              fit += 45;
              patched.push(t);
            } else if (mult < 1) {
              fit += 30;
              patched.push(t);
            }
          }
          const role = getPokemonRole(p);
          if (neededRole && role === neededRole) fit += 28;
          // Bonus for STAB hitting uncovered types
          const hitsUncovered = uncoveredTypes.filter(ut =>
            p.types.some(pt => getTypeEffectiveness(pt, [ut]) >= 2)
          );
          fit += hitsUncovered.length * 14;
          return { p, role, fit, patched, hitsUncovered };
        })
        .sort((a, b) => b.fit - a.fit);

      const usedSwapDex = new Set<number>();
      for (const cand of legalPool) {
        if (suggestedSwaps.length >= 3) break;
        if (usedSwapDex.has(cand.p.dex)) continue;
        usedSwapDex.add(cand.p.dex);
        const reasons: string[] = [];
        if (cand.patched.length > 0) {
          reasons.push(`resists/immune to ${cand.patched.join(', ')}`);
        }
        if (cand.hitsUncovered.length > 0) {
          reasons.push(`adds STAB vs ${cand.hitsUncovered.slice(0, 2).join(', ')}`);
        }
        if (neededRole && cand.role === neededRole) {
          reasons.push(`fills ${cand.role} role`);
        }
        if (reasons.length === 0) {
          reasons.push(`upgrades bulk/BST (${cand.p.bst}) with ${cand.p.types.join('/')}`);
        }
        suggestedSwaps.push({
          species: cand.p,
          role: cand.role,
          replacesSlot: toReplace.slot,
          replacesName: toReplace.species.name,
          reason: reasons.join('; '),
          patchesTypes: cand.patched,
        });
      }
    }
  }

  // 8. Region-Wise PvE Compatibility (Kanto through Paldea + Hisui)
  const regionReports: RegionCompatibilityReport[] = Object.entries(REGION_LEAGUE_DATA).map(
    ([region, meta]) => {
      const selectedGameId = regionGameOverrides[region] || meta.defaultGameId;
      const gCfg = GAME_MAP[selectedGameId];
      const legalMembers: { slot: number; species: PokemonSpecies }[] = [];
      const blockedMembers: { slot: number; species: PokemonSpecies; reason: string }[] = [];

      for (const { species, slot } of members) {
        const chk = isPokemonLegalInGame(db, species, selectedGameId);
        if (chk.legal) legalMembers.push({ slot, species });
        else blockedMembers.push({ slot, species, reason: chk.reason || 'Unavailable in this version.' });
      }

      const compatibilityStatus: RegionCompatibilityReport['compatibilityStatus'] =
        members.length === 0
          ? 'Incompatible'
          : legalMembers.length === members.length
          ? 'Ready'
          : legalMembers.length >= Math.ceil(members.length * 0.5)
          ? 'Partial'
          : legalMembers.length > 0
          ? 'Limited'
          : 'Incompatible';

      const bossSpecialties: RegionalBossSpecialty[] = meta.bosses.map(b => {
        const ev = evaluateBossMatchup(b.type, defensiveMap, offensiveMap);
        return { ...b, ...ev };
      });

      const rated = bossSpecialties.filter(b => b.rating !== 'Mixed');
      const strongCount = rated.filter(b => b.rating === 'Strong').length;
      const toughCount = rated.filter(b => b.rating === 'Tough').length;
      const matchupRatio = rated.length > 0 ? (strongCount * 1 + (rated.length - strongCount - toughCount) * 0.55) / rated.length : 0.5;
      const legalRatio = members.length > 0 ? legalMembers.length / members.length : 0;
      const avgCompatibilityScore = Math.round((legalRatio * 0.6 + matchupRatio * 0.4) * 100);

      return {
        region,
        gameId: selectedGameId,
        gameName: gCfg.name,
        structureNote:
          selectedGameId === 'plza'
            ? 'Lumiose City & Hyperspace Dex (Legends: Z-A)'
            : meta.structureNote,
        legalMembers,
        blockedMembers,
        compatibilityStatus,
        bossSpecialties: selectedGameId === 'plza' ? [] : bossSpecialties,
        strongCount,
        toughCount,
        avgCompatibilityScore,
      };
    }
  );

  // 9. PvP Compatibility (Pokémon Champions style)
  const championsCfg = GAME_MAP.champions;
  const pvpLegal: { slot: number; species: PokemonSpecies }[] = [];
  const pvpBlocked: { slot: number; species: PokemonSpecies; reason: string }[] = [];
  const itemCounts = new Map<string, number>();
  const statPointIssues: { slot: number; speciesName: string; message: string }[] = [];
  let levelWarnings = 0;
  let hasProtectCount = 0;
  let hasMegaCandidate = false;
  const speedTiers: PvpSpeedTier[] = [];

  for (const { member, species, slot } of members) {
    const chk = isPokemonLegalInGame(db, species, 'champions');
    if (chk.legal) pvpLegal.push({ slot, species });
    else pvpBlocked.push({ slot, species, reason: chk.reason || 'Not in Pokémon Champions Dex.' });

    if (species.isMega || (member.item && db.itemsById.get(toId(member.item))?.category === 'mega_stone')) {
      hasMegaCandidate = true;
    }

    if (member.item) {
      itemCounts.set(member.item, (itemCounts.get(member.item) || 0) + 1);
    }

    if (member.level !== 50) levelWarnings++;
    const spTotal = sumSpread(member.sp);
    if (spTotal > 66) {
      statPointIssues.push({
        slot,
        speciesName: species.name,
        message: `${spTotal}/66 SP (exceeds cap by ${spTotal - 66}).`,
      });
    }
    for (const [k, v] of Object.entries(member.sp)) {
      if (v > 32) {
        statPointIssues.push({
          slot,
          speciesName: species.name,
          message: `${k.toUpperCase()} has ${v} SP (max 32).`,
        });
      }
    }

    if (member.moves.some(id => id === 'protect' || id === 'detect' || id === 'spikyshield' || id === 'kingsshield')) {
      hasProtectCount++;
    }

    const nature = db.naturesById.get(toId(member.nature));
    const spVal = game.usesChampionsSP
      ? member.sp.spe
      : member.evs.spe <= 0
      ? 0
      : Math.min(32, Math.floor((member.evs.spe - 4) / 8) + 1);
    let spe50 = calculateStat('spe', species.baseStats.spe, 50, 31, spVal, nature, championsCfg.usesChampionsSP);
    const hasScarf = toId(member.item) === 'choicescarf';
    if (hasScarf) spe50 = Math.floor(spe50 * 1.5);
    speedTiers.push({
      slot,
      species,
      speedLv50: spe50,
      baseSpeed: species.baseStats.spe,
      speedBoosted: hasScarf,
      itemName: member.item,
    });
  }

  speedTiers.sort((a, b) => b.speedLv50 - a.speedLv50);

  const duplicateItems = [...itemCounts.entries()]
    .filter(([, count]) => count > 1)
    .map(([itemName, count]) => ({ itemName, count }));

  const singlesNotes: string[] = [];
  const doublesNotes: string[] = [];

  if (members.length < 6) {
    singlesNotes.push(`Fill ${6 - members.length} more slot(s) for a full bring-6 roster.`);
    doublesNotes.push(`Fill ${6 - members.length} more slot(s) for a full bring-6 roster.`);
  }
  if (pvpBlocked.length > 0) {
    singlesNotes.push(`${pvpBlocked.length} Pokémon not legal in Pokémon Champions.`);
    doublesNotes.push(`${pvpBlocked.length} Pokémon not legal in Pokémon Champions.`);
  }
  if (duplicateItems.length > 0) {
    singlesNotes.push(`Item Clause violation: duplicate ${duplicateItems.map(d => d.itemName).join(', ')}.`);
    doublesNotes.push(`Item Clause violation: duplicate ${duplicateItems.map(d => d.itemName).join(', ')}.`);
  }
  if (hasProtectCount >= 2) {
    doublesNotes.push(`${hasProtectCount} Pokémon know Protect/Detect for Doubles positioning.`);
  } else if (members.length > 0) {
    doublesNotes.push('Add Protect/Detect on 2+ members for Doubles safety.');
  }
  if (speedControlMoves.length > 0) {
    doublesNotes.push(`Speed control moves present: ${speedControlMoves.slice(0, 3).join(', ')}.`);
  } else if (members.length > 0) {
    doublesNotes.push('Consider Tailwind, Trick Room, Icy Wind, or Electroweb for Doubles.');
  }
  if (hasMegaCandidate) {
    singlesNotes.push('Mega Evolution option ready.');
    doublesNotes.push('Mega Evolution option ready.');
  }
  if (singlesNotes.length === 0 && members.length === 6) {
    singlesNotes.push('Roster meets core Pokémon Champions legality checks.');
  }

  const pvpLegalRatio = members.length > 0 ? pvpLegal.length / members.length : 0;
  const dupPenalty = duplicateItems.length * 15;
  const spPenalty = Math.min(20, statPointIssues.length * 10);
  const singlesScore = Math.max(0, Math.min(100, Math.round(pvpLegalRatio * 70 + (score.total / 100) * 30 - dupPenalty - spPenalty)));
  const doublesScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        pvpLegalRatio * 60 +
          (hasProtectCount >= 2 ? 15 : hasProtectCount * 7) +
          (speedControlMoves.length > 0 ? 15 : 5) +
          (members.length === 6 ? 10 : 0) -
          dupPenalty -
          spPenalty
      )
    )
  );

  const pvpStatus: PvpCompatibilityReport['status'] =
    members.length === 0 || pvpLegal.length === 0
      ? 'Incompatible'
      : pvpBlocked.length === 0 && duplicateItems.length === 0 && statPointIssues.length === 0 && members.length >= 3
      ? 'Ready'
      : 'Needs Adjustments';

  return {
    teamSize: members.length,
    defensiveChart,
    offensiveCoverage,
    coveredTypesCount,
    uncoveredTypes,
    sharedWeaknesses,
    strongResistances,
    immunities,
    strengths,
    weaknesses,
    warnings,
    roles,
    missingRoles,
    attackSplit: {
      physicalMoves,
      specialMoves,
      statusMoves,
      physicalAttackers,
      specialAttackers,
    },
    speedControl: {
      maxBaseSpeed,
      avgBaseSpeed,
      fastCount,
      speedControlMoves,
      priorityMoves,
      speedItems,
      hasSpeedControl,
    },
    score,
    suggestedSwaps,
    pvp: {
      legalMembers: pvpLegal,
      blockedMembers: pvpBlocked,
      duplicateItems,
      statPointIssues,
      levelWarnings,
      speedTiers,
      hasProtectCount,
      hasSpeedControl: speedControlMoves.length > 0,
      hasMegaCandidate,
      singlesScore,
      doublesScore,
      singlesNotes,
      doublesNotes,
      status: pvpStatus,
    },
    regionReports,
  };
}
