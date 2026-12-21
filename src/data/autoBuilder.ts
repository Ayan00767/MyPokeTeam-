import { getLearnsetForGame, toId, type LoadedDatabase } from './dataStore';
import { GAME_MAP } from './games';
import { getLegalAbilitiesForGame, isItemLegalInGame, isPokemonLegalInGame } from './legality';
import { getPokemonRole, type PokemonRole } from './roles';
import { DEFAULT_IVS, ZERO_SPREAD } from './stats';
import type { GameId, LearnedMoveEntry, PokemonSpecies, PokemonType, TeamMemberConfig } from '../types/pokemon';

export type AutoBuildMode = 'balanced' | 'offense' | 'bulky' | 'champions';

export interface AutoBuildPickExplanation {
  slot: number;
  speciesName: string;
  role: PokemonRole;
  reason: string;
}

export interface AutoBuildResult {
  members: TeamMemberConfig[];
  explanations: AutoBuildPickExplanation[];
}

function chooseBestNature(species: PokemonSpecies): string {
  const { atk, spa, def, spd, spe } = species.baseStats;
  if (spe >= 85) {
    if (atk >= spa + 10) return 'jolly';
    if (spa > atk + 10) return 'timid';
  }
  if (atk >= spa + 10) return 'adamant';
  if (spa > atk + 10) return 'modest';
  if (def >= spd) return 'impish';
  return 'calm';
}

function chooseEvsAndSp(species: PokemonSpecies): {
  evs: TeamMemberConfig['evs'];
  sp: TeamMemberConfig['sp'];
} {
  const { atk, spa, def, spd, spe } = species.baseStats;
  if (spe >= 80) {
    if (atk >= spa) {
      return {
        evs: { hp: 0, atk: 252, def: 0, spa: 0, spd: 4, spe: 252 },
        sp: { hp: 0, atk: 32, def: 0, spa: 0, spd: 2, spe: 32 },
      };
    }
    return {
      evs: { hp: 0, atk: 0, def: 0, spa: 252, spd: 4, spe: 252 },
      sp: { hp: 0, atk: 0, def: 0, spa: 32, spd: 2, spe: 32 },
    };
  }
  if (atk >= 95) {
    return {
      evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 },
      sp: { hp: 32, atk: 32, def: 2, spa: 0, spd: 0, spe: 0 },
    };
  }
  if (spa >= 95) {
    return {
      evs: { hp: 252, atk: 0, def: 4, spa: 252, spd: 0, spe: 0 },
      sp: { hp: 32, atk: 0, def: 2, spa: 32, spd: 0, spe: 0 },
    };
  }
  return {
    evs: { hp: 252, atk: 0, def: def >= spd ? 252 : 4, spa: 0, spd: spd > def ? 252 : 4, spe: 0 },
    sp: { hp: 32, atk: 0, def: def >= spd ? 32 : 2, spa: 0, spd: spd > def ? 32 : 2, spe: 0 },
  };
}

function pickLegalMoves(
  species: PokemonSpecies,
  learnset: LearnedMoveEntry[],
  hasAbilities: boolean
): string[] {
  if (learnset.length === 0) return [];
  const preferPhysical = species.baseStats.atk >= species.baseStats.spa;
  const preferredCat = preferPhysical ? 'Physical' : 'Special';

  const scored = learnset
    .filter(l => !l.move.isZ && !l.move.isMax)
    .map(l => {
      const m = l.move;
      let score = 0;
      const isStab = species.types.includes(m.type);

      if (m.category === 'Status') {
        if (['protect', 'swordsdance', 'nastyplot', 'calmmind', 'recover', 'roost', 'stealthrock', 'thunderwave', 'willowisp', 'tailwind', 'trickroom'].includes(m.id)) {
          score += 65;
        } else {
          score += 15;
        }
      } else {
        score += Math.min(120, m.basePower);
        if (m.category === preferredCat) score += 40;
        else score -= 25;
        if (isStab) score += 55;
        if (m.accuracy !== true && typeof m.accuracy === 'number' && m.accuracy < 80) score -= 25;
        // Avoid recharge moves unless nothing else
        if (m.flags.includes('recharge')) score -= 40;
        // Avoid self-KO
        if (['explosion', 'selfdestruct', 'mistyexplosion'].includes(m.id)) score -= 50;
      }

      if (!hasAbilities && m.category === 'Status') score -= 5;
      return { id: m.id, type: m.type, category: m.category, score };
    })
    .sort((a, b) => b.score - a.score);

  const chosen: string[] = [];
  const usedTypes = new Set<PokemonType>();
  let statusCount = 0;

  for (const cand of scored) {
    if (chosen.length >= 4) break;
    if (cand.category === 'Status' && statusCount >= 1) continue;
    if (cand.category !== 'Status' && usedTypes.has(cand.type) && chosen.length < 3) continue;
    chosen.push(cand.id);
    if (cand.category === 'Status') statusCount++;
    else usedTypes.add(cand.type);
  }

  for (const cand of scored) {
    if (chosen.length >= 4) break;
    if (!chosen.includes(cand.id)) chosen.push(cand.id);
  }

  return chosen;
}

function pickLegalItem(
  db: LoadedDatabase,
  species: PokemonSpecies,
  gameId: GameId,
  usedItems: Set<string>
): string {
  const game = GAME_MAP[gameId];
  if (!game.hasHeldItems) return '';

  if (species.requiredItem) {
    const req = db.itemsById.get(toId(species.requiredItem));
    if (req && isItemLegalInGame(req, species, gameId).legal) {
      return req.name;
    }
  }

  const preferPhysical = species.baseStats.atk >= species.baseStats.spa;
  const isBulky = species.baseStats.hp + species.baseStats.def + species.baseStats.spd >= 250;
  const candidateNames = !species.isFullyEvolved
    ? ['Eviolite', 'Sitrus Berry', 'Focus Sash']
    : isBulky
    ? ['Leftovers', 'Sitrus Berry', 'Rocky Helmet', 'Heavy-Duty Boots', 'Lum Berry']
    : preferPhysical
    ? ['Life Orb', 'Choice Band', 'Choice Scarf', 'Focus Sash', 'Muscle Band', 'Expert Belt', 'Sitrus Berry']
    : ['Life Orb', 'Choice Specs', 'Choice Scarf', 'Focus Sash', 'Wise Glasses', 'Expert Belt', 'Sitrus Berry'];

  for (const name of candidateNames) {
    const item = db.itemsById.get(toId(name));
    if (!item) continue;
    if (!isItemLegalInGame(item, species, gameId).legal) continue;
    if (game.usesChampionsSP && usedItems.has(item.id)) continue;
    usedItems.add(item.id);
    return item.name;
  }
  return '';
}

export async function generateAutoBuildTeam(
  db: LoadedDatabase,
  gameId: GameId,
  regionFilter: string,
  mode: AutoBuildMode
): Promise<AutoBuildResult> {
  const game = GAME_MAP[gameId];

  // Pool of fully-evolved legal Pokémon (no G-Max placeholders, no duplicate dex numbers)
  let pool = db.pokemon.filter(p => {
    if (!p.isFullyEvolved) return false;
    if (p.isGmax) return false;
    if (p.isMega && !game.hasMegaEvolution) return false;
    if (!isPokemonLegalInGame(db, p, gameId).legal) return false;
    if (regionFilter !== 'All' && !p.region.startsWith(regionFilter)) return false;
    return true;
  });

  // Fallback if region filter + game yields fewer than 6 species
  if (pool.length < 6) {
    pool = db.pokemon.filter(
      p => p.isFullyEvolved && !p.isGmax && isPokemonLegalInGame(db, p, gameId).legal
    );
  }

  // Filter out unrestricted cover legendaries (BST >= 670) for balanced standard teams
  const nonRestricted = pool.filter(p => p.bst < 670);
  if (nonRestricted.length >= 12) {
    pool = nonRestricted;
  }

  const desiredRoles: PokemonRole[] =
    mode === 'offense'
      ? ['Physical Sweeper', 'Special Sweeper', 'Physical Sweeper', 'Special Sweeper', 'Bulky Attacker', 'Fast Support']
      : mode === 'bulky'
      ? ['Physical Wall', 'Special Wall', 'Bulky Attacker', 'Bulky Attacker', 'Physical Sweeper', 'Special Sweeper']
      : ['Physical Sweeper', 'Special Sweeper', 'Physical Wall', 'Special Wall', 'Bulky Attacker', 'Balanced'];

  const picked: PokemonSpecies[] = [];
  const usedDex = new Set<number>();
  const usedTypes = new Set<PokemonType>();
  const usedItems = new Set<string>();
  let usedMega = false;

  for (let slot = 0; slot < 6; slot++) {
    const targetRole = desiredRoles[slot];

    const ranked = pool
      .filter(p => !usedDex.has(p.dex) && !(p.isMega && usedMega))
      .map(p => {
        const role = getPokemonRole(p);
        let score = p.bst * 0.45;
        if (role === targetRole) score += 120;
        // Encourage type diversity across the 6 slots
        const newTypes = p.types.filter(t => !usedTypes.has(t)).length;
        score += newTypes * 55;
        // Slight preference for Fire/Water/Grass core in early slots
        if (slot === 0 && p.types.includes('Fire')) score += 25;
        if (slot === 1 && p.types.includes('Water')) score += 25;
        if (slot === 2 && p.types.includes('Grass')) score += 25;
        // Slight randomization among top contenders so consecutive Auto-builds feel fresh
        score += Math.random() * 25;
        return { p, role, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = ranked[0];
    if (!best) break;
    picked.push(best.p);
    usedDex.add(best.p.dex);
    best.p.types.forEach(t => usedTypes.add(t));
    if (best.p.isMega) usedMega = true;
  }

  const members: TeamMemberConfig[] = [];
  const explanations: AutoBuildPickExplanation[] = [];

  for (let i = 0; i < picked.length; i++) {
    const sp = picked[i];
    const role = getPokemonRole(sp);
    const legalAbils = getLegalAbilitiesForGame(sp, gameId);
    const ability = legalAbils[0] || '';
    const nature = chooseBestNature(sp);
    const item = pickLegalItem(db, sp, gameId, usedItems);
    const { evs, sp: championsSp } = chooseEvsAndSp(sp);
    const { moves: learnset } = await getLearnsetForGame(db, sp, gameId);
    const moves = pickLegalMoves(sp, learnset, game.hasAbilities);

    members.push({
      slot: i + 1,
      speciesId: sp.id,
      level: game.defaultLevel,
      shiny: false,
      ability,
      nature,
      item,
      moves,
      ivs: { ...DEFAULT_IVS },
      evs: game.usesChampionsSP ? { ...ZERO_SPREAD } : evs,
      sp: game.usesChampionsSP ? championsSp : { ...ZERO_SPREAD },
    });

    const moveNames = moves.map(id => db.moves[id]?.name || id).join(', ');
    explanations.push({
      slot: i + 1,
      speciesName: sp.name,
      role,
      reason: `Chosen as ${role} (${sp.types.join('/')} · BST ${sp.bst}) for type diversity and stat balance${
        item ? ` holding ${item}` : ''
      }. Moves: ${moveNames || 'None verified'}.`,
    });
  }

  return { members, explanations };
}
