import { toId } from './dataStore';
import { getTypeEffectiveness } from './typeChart';
import type { LearnedMoveEntry, PokemonSpecies, PokemonType } from '../types/pokemon';

export type MoveSuggestMode = 'pve' | 'pvp';

export interface SuggestedMoveItem {
  entry: LearnedMoveEntry;
  score: number;
  reason: string;
  tag: 'STAB' | 'Coverage' | 'Setup' | 'Support' | 'Priority' | 'Recovery';
}

const SELF_KO_MOVES = new Set([
  'explosion',
  'selfdestruct',
  'mistyexplosion',
  'finalgambit',
  'healingwish',
  'lunardance',
  'memento',
]);

const PVE_SETUP_MOVES = new Set([
  'swordsdance',
  'nastyplot',
  'dragondance',
  'calmmind',
  'quiverdance',
  'bulkup',
  'shellsmash',
  'agility',
  'coil',
  'victorydance',
  'tidyup',
  'shiftgear',
  'clangoroussoul',
]);

const PVP_UTILITY_MOVES = new Set([
  'protect',
  'detect',
  'spikyshield',
  'kingsshield',
  'banefulbunker',
  'fakeout',
  'tailwind',
  'trickroom',
  'helpinghand',
  'followme',
  'ragepowder',
  'willowisp',
  'thunderwave',
  'icywind',
  'electroweb',
  'spore',
  'partingshot',
  'stealthrock',
  'stickyweb',
  'encore',
  'taunt',
  'wideguard',
  'quickguard',
  'snarl',
  'yawn',
  'toxic',
  'knockoff',
  'uturn',
  'voltswitch',
  'flipturn',
]);

const RECOVERY_MOVES = new Set([
  'recover',
  'roost',
  'softboiled',
  'slackoff',
  'moonlight',
  'synthesis',
  'morningsun',
  'milkdrink',
  'shoreup',
  'wish',
  'drainpunch',
  'gigadrain',
  'hornleech',
  'bitterblade',
  'matchagotcha',
  'leechseed',
]);

const PVP_CORE_STAPLE_DESC: Record<string, string> = {
  protect: 'Core PvP move — shields from attacks & scouts threats',
  detect: 'Core PvP move — shields from attacks & scouts threats',
  spikyshield: 'Shields & punishes contact attackers',
  kingsshield: 'Shields & drops contact Atk',
  fakeout: 'Priority flinch — creates safe turns in PvP',
  tailwind: 'Doubles team Speed for 4 turns',
  trickroom: 'Reverses turn order for slow teams',
  helpinghand: 'Boosts ally damage by 50% in Doubles',
  followme: 'Redirects single-target attacks to protect ally',
  ragepowder: 'Redirects attacks (Grass/Safety Goggles immune)',
  willowisp: 'Burns physical attackers to halve Attack',
  thunderwave: 'Paralyzes & halves target Speed',
  icywind: 'Spread damage + guaranteed Speed drop',
  electroweb: 'Spread damage + guaranteed Speed drop',
  spore: '100% accurate Sleep control',
  partingshot: 'Lowers offenses & pivots out',
  stealthrock: 'Chip hazard on every switch-in',
  stickyweb: 'Slows grounded switch-ins',
  taunt: 'Shuts down setup & Trick Room',
  encore: 'Locks opponents into one move',
  knockoff: 'Removes held items + strong Dark hit',
  uturn: 'Momentum pivot + Bug damage',
  voltswitch: 'Momentum pivot + Electric damage',
  flipturn: 'Momentum pivot + Water damage',
};

function getAbilityMultiplierNote(
  abilityId: string,
  entry: LearnedMoveEntry,
  species: PokemonSpecies
): { bonus: number; note?: string } {
  const m = entry.move;
  const isStab = species.types.includes(m.type);
  if (m.category === 'Status') return { bonus: 0 };

  if (abilityId === 'technician' && m.basePower > 0 && m.basePower <= 60) {
    return { bonus: 32, note: 'Technician 1.5× boost' };
  }
  if (abilityId === 'ironfist' && m.flags.includes('punch')) {
    return { bonus: 22, note: 'Iron Fist boost' };
  }
  if (abilityId === 'strongjaw' && m.flags.includes('bite')) {
    return { bonus: 28, note: 'Strong Jaw 1.5× boost' };
  }
  if (abilityId === 'toughclaws' && m.flags.includes('contact')) {
    return { bonus: 22, note: 'Tough Claws contact boost' };
  }
  if (abilityId === 'megalauncher' && m.flags.includes('pulse')) {
    return { bonus: 26, note: 'Mega Launcher boost' };
  }
  if (abilityId === 'sharpness' && m.flags.includes('slicing')) {
    return { bonus: 28, note: 'Sharpness 1.5× boost' };
  }
  if (abilityId === 'adaptability' && isStab) {
    return { bonus: 24, note: 'Adaptability 2× STAB' };
  }
  if (abilityId === 'pixilate' && m.type === 'Normal') {
    return { bonus: 35, note: 'Pixilate Fairy STAB' };
  }
  if (abilityId === 'aerilate' && m.type === 'Normal') {
    return { bonus: 35, note: 'Aerilate Flying STAB' };
  }
  if (abilityId === 'refrigerate' && m.type === 'Normal') {
    return { bonus: 35, note: 'Refrigerate Ice STAB' };
  }
  return { bonus: 0 };
}

function scoreEntry(
  species: PokemonSpecies,
  entry: LearnedMoveEntry,
  mode: MoveSuggestMode,
  teamOtherAttackTypes: Set<PokemonType>,
  abilityId: string
): SuggestedMoveItem {
  const m = entry.move;
  const preferPhysical = species.baseStats.atk >= species.baseStats.spa;
  const preferredCat = preferPhysical ? 'Physical' : 'Special';
  const isStab = species.types.includes(m.type);
  const acc = m.accuracy === true ? 100 : typeof m.accuracy === 'number' ? m.accuracy : 100;
  const isBulky = species.baseStats.hp + species.baseStats.def + species.baseStats.spd >= 245;
  const isSlow = species.baseStats.spe <= 65;

  let score = 0;
  let tag: SuggestedMoveItem['tag'] = isStab ? 'STAB' : 'Coverage';
  const reasons: string[] = [];

  if (m.category === 'Status') {
    if (mode === 'pvp') {
      if (PVP_UTILITY_MOVES.has(m.id)) {
        score += 115;
        tag = 'Support';
        if (m.id === 'protect' || m.id === 'detect') score += 28;
        if (m.id === 'trickroom' && isSlow) score += 35;
        if (m.id === 'tailwind' && species.baseStats.spe >= 85) score += 22;
        if (m.id === 'spore') score += 45;
        if (m.id === 'willowisp' && isBulky) score += 25;
        reasons.push(PVP_CORE_STAPLE_DESC[m.id] || 'Strong PvP utility move');
      } else if (PVE_SETUP_MOVES.has(m.id)) {
        score += 98;
        tag = 'Setup';
        if (m.id === 'dragondance' && preferPhysical) score += 25;
        if (m.id === 'swordsdance' && preferPhysical) score += 20;
        if (m.id === 'nastyplot' && !preferPhysical) score += 20;
        if (m.id === 'quiverdance' && !preferPhysical) score += 30;
        if (m.id === 'calmmind' && !preferPhysical && isBulky) score += 22;
        reasons.push('Setup booster to sweep late-game');
      } else if (RECOVERY_MOVES.has(m.id) && isBulky) {
        score += 92;
        tag = 'Recovery';
        reasons.push('Reliable HP recovery for bulky sets');
      } else {
        score += 12;
        tag = 'Support';
        reasons.push('Situational status option');
      }
    } else {
      // PvE: prefer setup & recovery, avoid passive Doubles stall
      if (PVE_SETUP_MOVES.has(m.id)) {
        score += 102;
        tag = 'Setup';
        if ((m.id === 'swordsdance' || m.id === 'dragondance' || m.id === 'bulkup') && !preferPhysical) {
          score -= 45;
        }
        if ((m.id === 'nastyplot' || m.id === 'calmmind' || m.id === 'quiverdance') && preferPhysical) {
          score -= 45;
        }
        reasons.push('Easy sweeps in Gyms & Elite Four');
      } else if (RECOVERY_MOVES.has(m.id)) {
        score += isBulky ? 88 : 55;
        tag = 'Recovery';
        reasons.push('Saves healing items during story runs');
      } else if (m.id === 'thunderwave' || m.id === 'willowisp' || m.id === 'toxic' || m.id === 'spore') {
        score += 68;
        tag = 'Support';
        reasons.push('Helpful for tough bosses & catching');
      } else if (['protect', 'helpinghand', 'followme', 'ragepowder', 'wideguard', 'quickguard'].includes(m.id)) {
        score += 18;
        tag = 'Support';
        reasons.push('More suited for Doubles / PvP');
      } else {
        score += 8;
        tag = 'Support';
        reasons.push('Situational status move');
      }
    }
  } else {
    // Damaging moves
    const effPower = m.basePower > 0 ? m.basePower : 60;
    score += Math.min(130, effPower * 1.1);

    if (m.category === preferredCat) {
      score += 42;
    } else {
      // Mixed attackers take less penalty
      const atkDiff = Math.abs(species.baseStats.atk - species.baseStats.spa);
      score -= atkDiff >= 25 ? 42 : atkDiff >= 10 ? 18 : 0;
    }

    if (isStab) {
      score += 58;
      tag = 'STAB';
      reasons.push(`STAB (${m.type})`);
    } else {
      tag = 'Coverage';
      // Check if it adds coverage against types teammates don't hit SE
      if (!teamOtherAttackTypes.has(m.type)) {
        score += 12;
      }
      const seTargets = (['Steel', 'Ground', 'Fairy', 'Dragon', 'Water', 'Fire', 'Grass', 'Ice'] as PokemonType[]).filter(
        t => getTypeEffectiveness(m.type, [t]) >= 2
      );
      if (seTargets.length > 0) {
        reasons.push(`Hits ${seTargets.slice(0, 3).join('/')} SE`);
      } else {
        reasons.push(`${m.type} coverage`);
      }
    }

    // Accuracy reliability
    if (acc === 100) {
      score += 12;
    } else if (acc < 80) {
      score -= mode === 'pve' ? 32 : 24;
      reasons.push(`Low acc (${acc}%)`);
    } else if (acc < 90) {
      score -= mode === 'pve' ? 14 : 10;
    }

    // PP discipline in PvE
    if (mode === 'pve') {
      if (m.pp <= 5) {
        score -= 18;
        reasons.push(`Low PP (${m.pp})`);
      } else if (m.pp >= 15) {
        score += 8;
      }
    }

    // Priority bonus
    if (m.priority > 0) {
      score += mode === 'pvp' ? 36 : 16;
      if (m.id === 'fakeout') {
        score += mode === 'pvp' ? 50 : -15;
        tag = 'Support';
        reasons.unshift('Turn-1 flinch control');
      } else {
        tag = 'Priority';
        reasons.unshift(`Priority (+${m.priority})`);
      }
    }

    // Competitive utility attacks (Knock Off, U-turn, Volt Switch, Icy Wind, Drain Punch)
    if (mode === 'pvp' && PVP_UTILITY_MOVES.has(m.id)) {
      score += 34;
      if (PVP_CORE_STAPLE_DESC[m.id]) {
        reasons.unshift(PVP_CORE_STAPLE_DESC[m.id]);
      }
    }
    if (RECOVERY_MOVES.has(m.id)) {
      score += mode === 'pve' ? 24 : 14;
      reasons.push('Restores HP');
    }

    // Ability synergy
    const abNote = getAbilityMultiplierNote(abilityId, entry, species);
    score += abNote.bonus;
    if (abNote.note) reasons.unshift(abNote.note);

    // Penalties for recharge / self-KO / charge-turn moves
    if (m.flags.includes('recharge')) {
      score -= 60;
      reasons.push('Recharge turn');
    }
    if (SELF_KO_MOVES.has(m.id)) {
      score -= 90;
      reasons.push('Faints user');
    }
    if (m.flags.includes('charge')) {
      score -= 38;
      reasons.push('2-turn charge');
    }
    if (m.basePower > 0) {
      reasons.push(`${m.basePower} BP · ${acc}%`);
    }
  }

  // Filter out Z/Max moves from normal recommendations
  if (m.isZ || m.isMax) {
    score = -999;
  }

  return {
    entry,
    score,
    tag,
    reason: reasons.slice(0, 2).join(' · ') || `${m.type} ${m.category}`,
  };
}

export function suggestMovesForPokemon(
  species: PokemonSpecies,
  learnset: LearnedMoveEntry[],
  mode: MoveSuggestMode,
  teamOtherAttackTypes: Set<PokemonType> = new Set(),
  abilityName = '',
  limit = 12
): SuggestedMoveItem[] {
  const abilityId = toId(abilityName);
  return learnset
    .filter(l => !l.move.isZ && !l.move.isMax)
    .map(entry => scoreEntry(species, entry, mode, teamOtherAttackTypes, abilityId))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Picks the best balanced legal 4-move set for PvE or PvP.
 * Strictly draws from the Pokémon's verified legal learnset.
 */
export function getBestMoveset(
  species: PokemonSpecies,
  learnset: LearnedMoveEntry[],
  mode: MoveSuggestMode,
  teamOtherAttackTypes: Set<PokemonType> = new Set(),
  abilityName = ''
): SuggestedMoveItem[] {
  const ranked = suggestMovesForPokemon(
    species,
    learnset,
    mode,
    teamOtherAttackTypes,
    abilityName,
    Math.min(learnset.length, 60)
  );
  if (ranked.length === 0) return [];

  const picked: SuggestedMoveItem[] = [];
  const usedMoveIds = new Set<string>();
  const usedAttackTypes = new Set<PokemonType>();
  let statusCount = 0;
  const maxStatus = mode === 'pvp' ? 2 : 1;

  // Pass 1: In PvP, guarantee Protect/Fake Out/Speed Control if high scoring
  if (mode === 'pvp') {
    const topStaple = ranked.find(
      r =>
        (r.entry.moveId === 'protect' ||
          r.entry.moveId === 'detect' ||
          r.entry.moveId === 'fakeout' ||
          r.entry.moveId === 'tailwind' ||
          r.entry.moveId === 'trickroom' ||
          r.entry.moveId === 'spore') &&
        r.score >= 100
    );
    if (topStaple) {
      picked.push(topStaple);
      usedMoveIds.add(topStaple.entry.moveId);
      if (topStaple.entry.move.category === 'Status') statusCount++;
      else usedAttackTypes.add(topStaple.entry.move.type);
    }
  }

  // Pass 2: Best STAB per unique species type
  for (const type of species.types) {
    if (picked.length >= 4) break;
    const bestStab = ranked.find(
      r =>
        !usedMoveIds.has(r.entry.moveId) &&
        r.entry.move.category !== 'Status' &&
        r.entry.move.type === type &&
        r.score > 40
    );
    if (bestStab) {
      picked.push(bestStab);
      usedMoveIds.add(bestStab.entry.moveId);
      usedAttackTypes.add(bestStab.entry.move.type);
    }
  }

  // Pass 3: Coverage + allowed Status/Setup
  for (const cand of ranked) {
    if (picked.length >= 4) break;
    if (usedMoveIds.has(cand.entry.moveId)) continue;
    if (cand.entry.move.category === 'Status' && statusCount >= maxStatus) continue;
    if (
      cand.entry.move.category !== 'Status' &&
      usedAttackTypes.has(cand.entry.move.type) &&
      picked.length < 3
    ) {
      continue;
    }
    picked.push(cand);
    usedMoveIds.add(cand.entry.moveId);
    if (cand.entry.move.category === 'Status') statusCount++;
    else usedAttackTypes.add(cand.entry.move.type);
  }

  // Pass 4: Backfill to 4 moves if learnset is small
  for (const cand of ranked) {
    if (picked.length >= 4) break;
    if (!usedMoveIds.has(cand.entry.moveId)) {
      picked.push(cand);
      usedMoveIds.add(cand.entry.moveId);
    }
  }

  return picked;
}
