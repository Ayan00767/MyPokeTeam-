import type { PokemonType } from '../types/pokemon';

export const ALL_TYPES: PokemonType[] = [
  'Normal',
  'Fire',
  'Water',
  'Electric',
  'Grass',
  'Ice',
  'Fighting',
  'Poison',
  'Ground',
  'Flying',
  'Psychic',
  'Bug',
  'Rock',
  'Ghost',
  'Dragon',
  'Dark',
  'Steel',
  'Fairy',
];

export const TYPE_COLORS: Record<PokemonType, { bg: string; text: string; border: string }> = {
  Normal: { bg: 'bg-stone-500/20', text: 'text-stone-700 dark:text-stone-300', border: 'border-stone-500/40' },
  Fire: { bg: 'bg-orange-500/20', text: 'text-orange-700 dark:text-orange-300', border: 'border-orange-500/40' },
  Water: { bg: 'bg-sky-500/20', text: 'text-sky-700 dark:text-sky-300', border: 'border-sky-500/40' },
  Electric: { bg: 'bg-amber-400/20', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-400/40' },
  Grass: { bg: 'bg-emerald-500/20', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-500/40' },
  Ice: { bg: 'bg-cyan-400/20', text: 'text-cyan-700 dark:text-cyan-300', border: 'border-cyan-400/40' },
  Fighting: { bg: 'bg-red-600/20', text: 'text-red-700 dark:text-red-300', border: 'border-red-500/40' },
  Poison: { bg: 'bg-purple-500/20', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-500/40' },
  Ground: { bg: 'bg-yellow-600/20', text: 'text-yellow-800 dark:text-yellow-300', border: 'border-yellow-600/40' },
  Flying: { bg: 'bg-indigo-400/20', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-400/40' },
  Psychic: { bg: 'bg-pink-500/20', text: 'text-pink-700 dark:text-pink-300', border: 'border-pink-500/40' },
  Bug: { bg: 'bg-lime-500/20', text: 'text-lime-700 dark:text-lime-300', border: 'border-lime-500/40' },
  Rock: { bg: 'bg-yellow-700/20', text: 'text-yellow-800 dark:text-amber-200', border: 'border-yellow-700/40' },
  Ghost: { bg: 'bg-violet-600/20', text: 'text-violet-700 dark:text-violet-300', border: 'border-violet-500/40' },
  Dragon: { bg: 'bg-blue-600/20', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-500/40' },
  Dark: { bg: 'bg-neutral-700/25', text: 'text-neutral-800 dark:text-neutral-300', border: 'border-neutral-600/45' },
  Steel: { bg: 'bg-slate-400/20', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-400/40' },
  Fairy: { bg: 'bg-rose-400/20', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-400/40' },
};

// Attacking type -> Defending type effectiveness multiplier (Gen 6+ 18-type chart)
const EFFECTIVENESS: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass: { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
  Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
  Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
  Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

export function getTypeEffectiveness(
  attackType: PokemonType,
  defenderTypes: PokemonType[],
  abilityName?: string
): number {
  let mult = 1;
  for (const def of defenderTypes) {
    mult *= EFFECTIVENESS[attackType]?.[def] ?? 1;
  }

  // Ability defensive modifiers
  const ab = (abilityName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (ab === 'levitate' || ab === 'eartheater') {
    if (attackType === 'Ground') return 0;
  }
  if (ab === 'flashfire' || ab === 'wellbakedbody') {
    if (attackType === 'Fire') return 0;
  }
  if (ab === 'waterabsorb' || ab === 'stormdrain' || ab === 'dryskin') {
    if (attackType === 'Water') return 0;
    if (ab === 'dryskin' && attackType === 'Fire') mult *= 1.25;
  }
  if (ab === 'voltabsorb' || ab === 'lightningrod' || ab === 'motordrive') {
    if (attackType === 'Electric') return 0;
  }
  if (ab === 'sapsipper') {
    if (attackType === 'Grass') return 0;
  }
  if (ab === 'thickfat') {
    if (attackType === 'Fire' || attackType === 'Ice') mult *= 0.5;
  }
  if (ab === 'purifyingsalt') {
    if (attackType === 'Ghost') mult *= 0.5;
  }
  if (ab === 'heatproof' || ab === 'waterbubble') {
    if (attackType === 'Fire') mult *= 0.5;
  }
  if (ab === 'fluffy') {
    if (attackType === 'Fire') mult *= 2;
  }
  if (ab === 'wonderguard') {
    if (mult <= 1) return 0;
  }

  return mult;
}
