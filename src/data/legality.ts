import type {
  GameId,
  ItemData,
  LegalityIssue,
  LegalityResult,
  PokemonSpecies,
  TeamMemberConfig,
} from '../types/pokemon';
import type { LoadedDatabase } from './dataStore';
import { toId } from './dataStore';
import { GAME_MAP } from './games';
import { sumSpread } from './stats';

export function isPokemonLegalInGame(
  db: LoadedDatabase,
  species: PokemonSpecies,
  gameId: GameId
): { legal: boolean; reason?: string } {
  const game = GAME_MAP[gameId];
  if (!game.isVerified) {
    return { legal: false, reason: game.unverifiedReason || 'Unverified ROM hack dataset.' };
  }

  // Era / Gen check
  if (species.gen > game.gen) {
    return { legal: false, reason: `${species.name} was introduced in Gen ${species.gen} (after ${game.name}).` };
  }

  // G-Max only in Sword/Shield or HOME
  if (species.isGmax && gameId !== 'swsh' && gameId !== 'home') {
    return { legal: false, reason: `Gigantamax forms are only available in Sword/Shield.` };
  }

  // Mega Evolutions check
  if (species.isMega && !game.hasMegaEvolution && gameId !== 'home') {
    return { legal: false, reason: `Mega Evolution is not available in ${game.name}.` };
  }

  // Check if a Mega was introduced in Legends Z-A (gen 9) vs XY/ORAS (gen 6)
  if (species.isMega && species.gen === 9 && game.gen < 9 && gameId !== 'home') {
    return { legal: false, reason: `${species.name} was introduced in Legends: Z-A / Gen 9.` };
  }

  // Regional forms can't exist before their intro gen
  if (species.isRegional && species.gen > game.gen) {
    return { legal: false, reason: `${species.name} did not exist in Gen ${game.gen}.` };
  }

  // Check Game Pokédex membership (except HOME which allows all 1,025+)
  if (gameId === 'home') {
    return { legal: true };
  }

  const dexSet = db.gamePokedexes[gameId];
  if (dexSet && !dexSet.has(species.dex)) {
    // Special case: FRLG National Dex postgame allows #1-386, BDSP National Dex allows #1-493
    if (gameId === 'frlg' && species.dex <= 386 && !species.isRegional && !species.isMega) {
      return { legal: true };
    }
    if (gameId === 'bdsp' && species.dex <= 493 && !species.isRegional && !species.isMega) {
      return { legal: true };
    }
    return { legal: false, reason: `${species.name} (#${species.dex}) is not in the ${game.name} Pokédex.` };
  }

  return { legal: true };
}

export function getLegalAbilitiesForGame(species: PokemonSpecies, gameId: GameId): string[] {
  const game = GAME_MAP[gameId];
  if (!game.hasAbilities) return [];
  const list = [...species.abilities.primary];
  if (game.hasHiddenAbilities && species.abilities.hidden) {
    list.push(species.abilities.hidden);
  }
  if (species.abilities.special) {
    list.push(species.abilities.special);
  }
  return [...new Set(list)];
}

export function isItemLegalInGame(
  item: ItemData,
  species: PokemonSpecies | undefined,
  gameId: GameId
): { legal: boolean; reason?: string } {
  const game = GAME_MAP[gameId];
  if (!game.isVerified) {
    return { legal: false, reason: game.unverifiedReason };
  }
  if (!game.hasHeldItems) {
    return { legal: false, reason: `${game.name} does not support held items.` };
  }
  if (item.introGen > game.gen) {
    return { legal: false, reason: `${item.name} was introduced in Gen ${item.introGen}.` };
  }
  if (item.category === 'mega_stone' && !game.hasMegaEvolution && gameId !== 'home') {
    return { legal: false, reason: `Mega Stones are not usable in ${game.name}.` };
  }
  if (item.category === 'z_crystal' && !game.hasZMoves && gameId !== 'home') {
    return { legal: false, reason: `Z-Crystals are only usable in Gen 7 (Alola).` };
  }
  if (item.category === 'berry_gen2' && game.gen !== 2) {
    return { legal: false, reason: `${item.name} is a Gen 2 exclusive berry.` };
  }
  if (item.id === 'eviolite' && species && species.isFullyEvolved) {
    return { legal: false, reason: `Eviolite has no effect on fully evolved ${species.name}.` };
  }
  if (species?.requiredItem && toId(species.requiredItem) !== item.id && species.isMega) {
    return { legal: false, reason: `${species.name} requires ${species.requiredItem}.` };
  }
  return { legal: true };
}

export function stripIllegalMoves(moveIds: string[], legalMoveIds: Set<string>): string[] {
  return moveIds.filter(m => m && legalMoveIds.has(m));
}

export function validateTeamMember(
  db: LoadedDatabase,
  member: TeamMemberConfig,
  gameId: GameId,
  legalMoveIds: Set<string> | null,
  allTeamItems: string[] = []
): LegalityResult {
  const issues: LegalityIssue[] = [];
  const illegalMoveIds: string[] = [];
  const unverifiedNotes: string[] = [];

  const game = GAME_MAP[gameId];
  const species = db.pokemonById.get(member.speciesId);

  if (!game.isVerified) {
    issues.push({
      severity: 'warning',
      field: 'game',
      message: game.unverifiedReason || 'This game dataset could not be verified.',
    });
    unverifiedNotes.push(game.unverifiedReason || game.name);
  }

  if (!species) {
    issues.push({ severity: 'error', field: 'species', message: 'Select a Pokémon species.' });
    return { isLegal: false, issues, illegalMoveIds, unverifiedNotes };
  }

  const spCheck = isPokemonLegalInGame(db, species, gameId);
  if (!spCheck.legal) {
    issues.push({ severity: 'error', field: 'species', message: spCheck.reason! });
  }

  // Ability check
  const legalAbilities = getLegalAbilitiesForGame(species, gameId);
  if (game.hasAbilities) {
    if (!member.ability || !legalAbilities.includes(member.ability)) {
      issues.push({
        severity: 'error',
        field: 'ability',
        message: member.ability
          ? `${member.ability} is not legal on ${species.name} in ${game.name}.`
          : `Select a legal ability for ${species.name}.`,
      });
    }
  } else if (member.ability) {
    issues.push({
      severity: 'warning',
      field: 'ability',
      message: `${game.name} has no abilities; ${member.ability} will not apply.`,
    });
  }

  // Nature check
  if (game.hasNatures && member.nature && !db.naturesById.has(toId(member.nature))) {
    issues.push({ severity: 'error', field: 'nature', message: `Unknown nature: ${member.nature}.` });
  }

  // Item check
  if (member.item) {
    const item = db.itemsById.get(toId(member.item));
    if (!item) {
      issues.push({ severity: 'error', field: 'item', message: `Unknown item: ${member.item}.` });
    } else {
      const itemCheck = isItemLegalInGame(item, species, gameId);
      if (!itemCheck.legal) {
        issues.push({
          severity: item.id === 'eviolite' ? 'warning' : 'error',
          field: 'item',
          message: itemCheck.reason!,
        });
      }
      if (game.usesChampionsSP) {
        const dupCount = allTeamItems.filter(i => toId(i) === item.id).length;
        if (dupCount > 1) {
          issues.push({
            severity: 'error',
            field: 'item',
            message: `Duplicate item "${item.name}" is blocked under Pokémon Champions Item Clause.`,
          });
        }
      }
    }
  }

  // Moves check
  if (legalMoveIds) {
    for (const mId of member.moves) {
      if (!mId) continue;
      if (!legalMoveIds.has(mId)) {
        illegalMoveIds.push(mId);
        const moveName = db.moves[mId]?.name || mId;
        issues.push({
          severity: 'error',
          field: 'moves',
          message: `${species.name} cannot legally learn ${moveName} in ${game.name}.`,
        });
      }
    }
  }

  // Stat check (Mainline EV/IV vs Pokémon Champions SP)
  if (game.usesChampionsSP) {
    if (member.level !== 50) {
      issues.push({
        severity: 'warning',
        field: 'stats',
        message: 'Pokémon Champions battles are fixed at Level 50.',
      });
    }
    const spTotal = sumSpread(member.sp);
    if (spTotal > 66) {
      issues.push({
        severity: 'error',
        field: 'stats',
        message: `Total Stat Points (${spTotal}) exceed the Pokémon Champions cap of 66 SP.`,
      });
    }
    for (const [k, v] of Object.entries(member.sp)) {
      if (v < 0 || v > 32) {
        issues.push({
          severity: 'error',
          field: 'stats',
          message: `${k.toUpperCase()} Stat Points (${v}) must be between 0 and 32.`,
        });
      }
    }
  } else {
    if (member.level < 1 || member.level > 100) {
      issues.push({ severity: 'error', field: 'stats', message: 'Level must be between 1 and 100.' });
    }
    const evTotal = sumSpread(member.evs);
    if (evTotal > 510) {
      issues.push({
        severity: 'error',
        field: 'stats',
        message: `Total EVs (${evTotal}) exceed the 510 EV cap.`,
      });
    }
    for (const [k, v] of Object.entries(member.evs)) {
      if (v < 0 || v > 252) {
        issues.push({
          severity: 'error',
          field: 'stats',
          message: `${k.toUpperCase()} EVs (${v}) must be between 0 and 252.`,
        });
      }
    }
    for (const [k, v] of Object.entries(member.ivs)) {
      if (v < 0 || v > 31) {
        issues.push({
          severity: 'error',
          field: 'stats',
          message: `${k.toUpperCase()} IV (${v}) must be between 0 and 31.`,
        });
      }
    }
  }

  return {
    isLegal: issues.every(i => i.severity !== 'error'),
    issues,
    illegalMoveIds,
    unverifiedNotes,
  };
}
