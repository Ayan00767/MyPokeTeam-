import type { PokemonSpecies, PokemonType } from '../types/pokemon';

export type PokemonRole =
  | 'Physical Sweeper'
  | 'Special Sweeper'
  | 'Physical Wall'
  | 'Special Wall'
  | 'Bulky Attacker'
  | 'Fast Support'
  | 'Balanced';

export const ALL_ROLES: PokemonRole[] = [
  'Physical Sweeper',
  'Special Sweeper',
  'Physical Wall',
  'Special Wall',
  'Bulky Attacker',
  'Fast Support',
  'Balanced',
];

export const TYPE_SHORT: Record<PokemonType, string> = {
  Normal: 'NOR',
  Fire: 'FIR',
  Water: 'WAT',
  Electric: 'ELE',
  Grass: 'GRS',
  Ice: 'ICE',
  Fighting: 'FIG',
  Poison: 'POI',
  Ground: 'GRO',
  Flying: 'FLY',
  Psychic: 'PSY',
  Bug: 'BUG',
  Rock: 'ROC',
  Ghost: 'GHO',
  Dragon: 'DRA',
  Dark: 'DAR',
  Steel: 'STE',
  Fairy: 'FAI',
};

/**
 * Classifies a Pokémon's primary battle role strictly from its verified base stats.
 */
export function getPokemonRole(species: PokemonSpecies): PokemonRole {
  const { hp, atk, def, spa, spd, spe } = species.baseStats;
  const bulkPhys = hp + def;
  const bulkSpec = hp + spd;
  const maxOff = Math.max(atk, spa);

  if (spe >= 90 && atk >= spa && atk >= 85) return 'Physical Sweeper';
  if (spe >= 90 && spa > atk && spa >= 85) return 'Special Sweeper';
  if (spe >= 95 && maxOff < 85) return 'Fast Support';
  if (bulkPhys >= 185 && def >= spd + 10 && maxOff < 105) return 'Physical Wall';
  if (bulkSpec >= 185 && spd > def && maxOff < 105) return 'Special Wall';
  if (maxOff >= 95 && hp >= 75) return 'Bulky Attacker';
  if (atk >= spa + 20 && atk >= 80) return 'Physical Sweeper';
  if (spa >= atk + 20 && spa >= 80) return 'Special Sweeper';
  if (def >= 95 || spd >= 95) return def >= spd ? 'Physical Wall' : 'Special Wall';
  return 'Balanced';
}
