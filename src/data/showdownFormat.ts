import { toId, type LoadedDatabase } from './dataStore';
import { GAME_MAP } from './games';
import { getLegalAbilitiesForGame } from './legality';
import { DEFAULT_IVS, ZERO_SPREAD } from './stats';
import type { GameId, PokemonType, StatKey, StatSpread, TeamMemberConfig } from '../types/pokemon';
import { ALL_TYPES } from './typeChart';

const STAT_TOKEN_TO_KEY: Record<string, StatKey> = {
  hp: 'hp',
  atk: 'atk',
  def: 'def',
  spa: 'spa',
  spd: 'spd',
  spe: 'spe',
};

const KEY_TO_SHOWDOWN_LABEL: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

export function exportMemberToShowdown(
  db: LoadedDatabase,
  member: TeamMemberConfig,
  gameId: GameId
): string {
  const species = db.pokemonById.get(member.speciesId);
  if (!species) return '';

  const game = GAME_MAP[gameId];
  const lines: string[] = [];

  const headerName = member.nickname
    ? `${member.nickname} (${species.name})`
    : species.name;
  lines.push(member.item ? `${headerName} @ ${member.item}` : headerName);

  if (game.hasAbilities && member.ability) {
    lines.push(`Ability: ${member.ability}`);
  }
  if (member.level && member.level !== 100) {
    lines.push(`Level: ${member.level}`);
  }
  if (member.shiny) {
    lines.push('Shiny: Yes');
  }
  if (game.hasTera && member.teraType) {
    lines.push(`Tera Type: ${member.teraType}`);
  }

  // Convert Champions SP -> Showdown EVs when exporting so Showdown paste stays standard
  const spread: StatSpread = game.usesChampionsSP
    ? {
        hp: member.sp.hp <= 0 ? 0 : 4 + (member.sp.hp - 1) * 8,
        atk: member.sp.atk <= 0 ? 0 : 4 + (member.sp.atk - 1) * 8,
        def: member.sp.def <= 0 ? 0 : 4 + (member.sp.def - 1) * 8,
        spa: member.sp.spa <= 0 ? 0 : 4 + (member.sp.spa - 1) * 8,
        spd: member.sp.spd <= 0 ? 0 : 4 + (member.sp.spd - 1) * 8,
        spe: member.sp.spe <= 0 ? 0 : 4 + (member.sp.spe - 1) * 8,
      }
    : member.evs;

  const evParts = (Object.keys(spread) as StatKey[])
    .filter(k => spread[k] > 0)
    .map(k => `${spread[k]} ${KEY_TO_SHOWDOWN_LABEL[k]}`);
  if (evParts.length > 0) {
    lines.push(`EVs: ${evParts.join(' / ')}`);
  }

  if (game.hasNatures && member.nature) {
    const nat = db.naturesById.get(toId(member.nature));
    if (nat) {
      lines.push(`${nat.name} Nature`);
    }
  }

  if (!game.usesChampionsSP) {
    const ivParts = (Object.keys(member.ivs) as StatKey[])
      .filter(k => member.ivs[k] !== 31)
      .map(k => `${member.ivs[k]} ${KEY_TO_SHOWDOWN_LABEL[k]}`);
    if (ivParts.length > 0) {
      lines.push(`IVs: ${ivParts.join(' / ')}`);
    }
  }

  for (const mId of member.moves) {
    if (!mId) continue;
    const mv = db.moves[mId];
    lines.push(`- ${mv ? mv.name : mId}`);
  }

  return lines.join('\n');
}

export function exportTeamToShowdown(
  db: LoadedDatabase,
  team: (TeamMemberConfig | null)[],
  gameId: GameId
): string {
  return team
    .filter((m): m is TeamMemberConfig => m !== null && !!m.speciesId)
    .map(m => exportMemberToShowdown(db, m, gameId))
    .join('\n\n');
}

function evToChampionsSp(ev: number): number {
  if (ev <= 0) return 0;
  return Math.min(32, Math.floor((ev - 4) / 8) + 1);
}

export function importTeamFromShowdown(
  db: LoadedDatabase,
  rawText: string,
  gameId: GameId
): { members: (TeamMemberConfig | null)[]; warnings: string[] } {
  const game = GAME_MAP[gameId];
  const warnings: string[] = [];
  const blocks = rawText
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map(b => b.trim())
    .filter(Boolean)
    .slice(0, 6);

  const members: (TeamMemberConfig | null)[] = [null, null, null, null, null, null];

  blocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) return;

    // Line 0: [Nickname (]Species[)] [@ Item]
    const first = lines[0];
    const [namePart, itemPart] = first.split(/\s+@\s+/);
    let cleanName = namePart.replace(/\s+\((M|F)\)$/i, '').trim();
    let nickname: string | undefined;

    const parenMatch = /^(.+?)\s+\(([^()]+)\)$/.exec(cleanName);
    if (parenMatch) {
      nickname = parenMatch[1].trim();
      cleanName = parenMatch[2].trim();
    }

    const species = db.pokemonById.get(toId(cleanName));
    if (!species) {
      warnings.push(`Slot ${idx + 1}: Could not match Pokémon "${cleanName}".`);
      return;
    }

    let item = '';
    if (itemPart) {
      const matchedItem = db.itemsById.get(toId(itemPart));
      if (matchedItem) {
        item = matchedItem.name;
      } else {
        warnings.push(`Slot ${idx + 1}: Unknown item "${itemPart}".`);
      }
    }

    const legalAbils = getLegalAbilitiesForGame(species, gameId);
    let ability = legalAbils[0] || '';
    let level = game.defaultLevel;
    let shiny = false;
    let nature = 'hardy';
    let teraType: PokemonType | undefined;
    const evs: StatSpread = { ...ZERO_SPREAD };
    const ivs: StatSpread = { ...DEFAULT_IVS };
    const moves: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('Ability:')) {
        const ab = line.slice(8).trim();
        if (game.hasAbilities && legalAbils.includes(ab)) {
          ability = ab;
        } else if (game.hasAbilities) {
          warnings.push(`Slot ${idx + 1}: Ability "${ab}" adjusted to "${ability || 'None'}" for ${game.name}.`);
        }
      } else if (line.startsWith('Level:')) {
        const lvl = Number(line.slice(6).trim());
        if (!Number.isNaN(lvl) && lvl >= 1 && lvl <= 100) {
          level = game.usesChampionsSP ? 50 : lvl;
        }
      } else if (line.startsWith('Shiny:')) {
        shiny = line.slice(6).trim().toLowerCase() === 'yes';
      } else if (line.startsWith('Tera Type:')) {
        const tt = line.slice(9).trim();
        const found = ALL_TYPES.find(t => t.toLowerCase() === tt.toLowerCase());
        if (found) teraType = found;
      } else if (line.startsWith('EVs:')) {
        const parts = line.slice(4).split('/');
        for (const p of parts) {
          const m = /(\d+)\s+([a-zA-Z]+)/.exec(p.trim());
          if (m) {
            const key = STAT_TOKEN_TO_KEY[m[2].toLowerCase()];
            if (key) evs[key] = Math.max(0, Math.min(252, Number(m[1])));
          }
        }
      } else if (line.startsWith('IVs:')) {
        const parts = line.slice(4).split('/');
        for (const p of parts) {
          const m = /(\d+)\s+([a-zA-Z]+)/.exec(p.trim());
          if (m) {
            const key = STAT_TOKEN_TO_KEY[m[2].toLowerCase()];
            if (key) ivs[key] = Math.max(0, Math.min(31, Number(m[1])));
          }
        }
      } else if (line.endsWith('Nature')) {
        const natName = line.replace(/Nature$/i, '').trim();
        const nat = db.naturesById.get(toId(natName));
        if (nat) nature = nat.id;
      } else if (line.startsWith('-')) {
        const mvName = line.slice(1).trim();
        const mv = db.movesByNameId.get(toId(mvName));
        if (mv && moves.length < 4) {
          moves.push(mv.id);
        } else if (!mv) {
          warnings.push(`Slot ${idx + 1}: Unknown move "${mvName}".`);
        }
      }
    }

    const sp: StatSpread = {
      hp: evToChampionsSp(evs.hp),
      atk: evToChampionsSp(evs.atk),
      def: evToChampionsSp(evs.def),
      spa: evToChampionsSp(evs.spa),
      spd: evToChampionsSp(evs.spd),
      spe: evToChampionsSp(evs.spe),
    };

    members[idx] = {
      slot: idx + 1,
      speciesId: species.id,
      nickname,
      level,
      shiny,
      ability,
      nature,
      item,
      moves,
      ivs,
      evs,
      sp,
      teraType,
    };
  });

  return { members, warnings };
}
