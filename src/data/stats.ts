import type { GameConfig, NatureData, StatKey, StatSpread } from '../types/pokemon';

export const DEFAULT_IVS: StatSpread = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
export const ZERO_SPREAD: StatSpread = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };

export const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

export function calculateStat(
  stat: StatKey,
  base: number,
  level: number,
  iv: number,
  evOrSp: number,
  nature: NatureData | undefined,
  usesChampionsSP: boolean
): number {
  const effectiveIv = usesChampionsSP ? 31 : iv;
  const effectiveEv = usesChampionsSP
    ? evOrSp <= 0
      ? 0
      : 4 + (evOrSp - 1) * 8
    : evOrSp;

  if (stat === 'hp') {
    if (base === 1) return 1; // Shedinja
    return (
      Math.floor(((2 * base + effectiveIv + Math.floor(effectiveEv / 4)) * level) / 100) +
      level +
      10
    );
  }

  let val =
    Math.floor(((2 * base + effectiveIv + Math.floor(effectiveEv / 4)) * level) / 100) + 5;

  if (nature) {
    if (nature.increasedStat === stat) val = Math.floor(val * 1.1);
    else if (nature.decreasedStat === stat) val = Math.floor(val * 0.9);
  }

  return val;
}

export function calculateAllStats(
  baseStats: StatSpread,
  level: number,
  ivs: StatSpread,
  evs: StatSpread,
  sp: StatSpread,
  nature: NatureData | undefined,
  game: GameConfig
): StatSpread {
  const effectiveLevel = game.usesChampionsSP ? 50 : level;
  const alloc = game.usesChampionsSP ? sp : evs;
  const activeNature = game.hasNatures ? nature : undefined;

  return {
    hp: calculateStat('hp', baseStats.hp, effectiveLevel, ivs.hp, alloc.hp, activeNature, game.usesChampionsSP),
    atk: calculateStat('atk', baseStats.atk, effectiveLevel, ivs.atk, alloc.atk, activeNature, game.usesChampionsSP),
    def: calculateStat('def', baseStats.def, effectiveLevel, ivs.def, alloc.def, activeNature, game.usesChampionsSP),
    spa: calculateStat('spa', baseStats.spa, effectiveLevel, ivs.spa, alloc.spa, activeNature, game.usesChampionsSP),
    spd: calculateStat('spd', baseStats.spd, effectiveLevel, ivs.spd, alloc.spd, activeNature, game.usesChampionsSP),
    spe: calculateStat('spe', baseStats.spe, effectiveLevel, ivs.spe, alloc.spe, activeNature, game.usesChampionsSP),
  };
}

export function sumSpread(spread: StatSpread): number {
  return spread.hp + spread.atk + spread.def + spread.spa + spread.spd + spread.spe;
}
