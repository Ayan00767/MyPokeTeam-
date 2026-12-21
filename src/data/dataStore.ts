import type {
  AbilityData,
  DataAudit,
  GameId,
  ItemData,
  LearnedMoveEntry,
  LearnMethod,
  MoveData,
  NatureData,
  PokemonSpecies,
} from '../types/pokemon';
import { GAME_MAP } from './games';

export interface TmHmTables {
  rby: { name: string; tm: { n: number; move: string }[]; hm: string[] };
  rse: { name: string; tm: { n: number; move: string }[]; hm: string[] };
  frlg: { name: string; tm: { n: number; move: string }[]; hm: string[] };
  hmByGen: Record<string, string[]>;
  gmaxMoves: { move: string; type: string; pokemon: string }[];
}

export interface LoadedDatabase {
  pokemon: PokemonSpecies[];
  pokemonById: Map<string, PokemonSpecies>;
  moves: Record<string, MoveData>;
  movesByNameId: Map<string, MoveData>;
  abilities: Record<string, AbilityData>;
  items: ItemData[];
  itemsById: Map<string, ItemData>;
  natures: NatureData[];
  naturesById: Map<string, NatureData>;
  gamePokedexes: Record<string, Set<number>>;
  learnsets: Record<string, Record<string, string[]>>;
  tmHmTables: TmHmTables;
  audit: DataAudit;
}

let dbPromise: Promise<LoadedDatabase> | null = null;
const pokeApiLearnsetMemoryCache = new Map<string, PokeApiPokemonMove[]>();

interface PokeApiPokemonMove {
  move: { name: string };
  version_group_details: {
    level_learned_at: number;
    move_learn_method: { name: string };
    version_group: { name: string };
  }[];
}

export function toId(str: string): string {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return res.json();
}

export function loadDatabase(): Promise<LoadedDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    const [
      pokemon,
      moves,
      abilities,
      items,
      natures,
      rawDexes,
      learnsets,
      tmHmTables,
      audit,
    ] = await Promise.all([
      fetchJson<PokemonSpecies[]>('/data/pokemon.json'),
      fetchJson<Record<string, MoveData>>('/data/moves.json'),
      fetchJson<Record<string, AbilityData>>('/data/abilities.json'),
      fetchJson<ItemData[]>('/data/items.json'),
      fetchJson<NatureData[]>('/data/natures.json'),
      fetchJson<Record<string, number[]>>('/data/game_pokedexes.json'),
      fetchJson<Record<string, Record<string, string[]>>>('/data/learnsets.json'),
      fetchJson<TmHmTables>('/data/tm_hm_tables.json'),
      fetchJson<DataAudit>('/data/data_audit.json'),
    ]);

    const pokemonById = new Map<string, PokemonSpecies>();
    for (const p of pokemon) pokemonById.set(p.id, p);

    const movesByNameId = new Map<string, MoveData>();
    for (const [id, m] of Object.entries(moves)) {
      movesByNameId.set(id, m);
      movesByNameId.set(toId(m.name), m);
    }

    const itemsById = new Map<string, ItemData>();
    for (const it of items) itemsById.set(it.id, it);

    const naturesById = new Map<string, NatureData>();
    for (const n of natures) naturesById.set(n.id, n);

    const gamePokedexes: Record<string, Set<number>> = {};
    for (const [k, arr] of Object.entries(rawDexes)) {
      gamePokedexes[k] = new Set(arr);
    }

    return {
      pokemon,
      pokemonById,
      moves,
      movesByNameId,
      abilities,
      items,
      itemsById,
      natures,
      naturesById,
      gamePokedexes,
      learnsets,
      tmHmTables,
      audit,
    };
  })();

  return dbPromise;
}

const LS_LEARNSET_PREFIX = 'mypoketeam_ls_v1_';

async function fetchPokeApiLearnset(slug: string): Promise<PokeApiPokemonMove[] | null> {
  if (pokeApiLearnsetMemoryCache.has(slug)) {
    return pokeApiLearnsetMemoryCache.get(slug)!;
  }

  try {
    const cached = localStorage.getItem(LS_LEARNSET_PREFIX + slug);
    if (cached) {
      const parsed = JSON.parse(cached) as PokeApiPokemonMove[];
      pokeApiLearnsetMemoryCache.set(slug, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }

  try {
    const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${slug}`);
    if (!res.ok) return null;
    const data = await res.json();
    const compact: PokeApiPokemonMove[] = (data.moves || []).map((m: PokeApiPokemonMove) => ({
      move: { name: m.move.name },
      version_group_details: (m.version_group_details || []).map(d => ({
        level_learned_at: d.level_learned_at,
        move_learn_method: { name: d.move_learn_method.name },
        version_group: { name: d.version_group.name },
      })),
    }));
    pokeApiLearnsetMemoryCache.set(slug, compact);
    try {
      localStorage.setItem(LS_LEARNSET_PREFIX + slug, JSON.stringify(compact));
    } catch {
      // ignore quota errors
    }
    return compact;
  } catch {
    return null;
  }
}

function mapPokeApiMethod(raw: string, level: number): { method: LearnMethod; level?: number; label: string } {
  if (raw === 'level-up') {
    return { method: 'level-up', level, label: level > 0 ? `Lv ${level}` : 'Level-Up' };
  }
  if (raw === 'machine') return { method: 'machine', label: 'TM/HM' };
  if (raw === 'egg' || raw === 'light-ball-egg') return { method: 'egg', label: 'Egg' };
  if (raw === 'tutor') return { method: 'tutor', label: 'Tutor' };
  if (raw === 'train') return { method: 'train', label: 'Champions Training' };
  return { method: 'other', label: raw };
}

function parseShowdownCode(code: string): { gen: number; method: LearnMethod; level?: number; label: string } | null {
  const match = /^(\d+)([A-Z])(\d+)?/.exec(code);
  if (!match) return null;
  const gen = Number(match[1]);
  const kind = match[2];
  const lvl = match[3] ? Number(match[3]) : undefined;
  if (kind === 'L') return { gen, method: 'level-up', level: lvl, label: lvl ? `Lv ${lvl}` : 'Level-Up' };
  if (kind === 'M') return { gen, method: 'machine', label: 'TM/HM' };
  if (kind === 'E') return { gen, method: 'egg', label: 'Egg' };
  if (kind === 'T') return { gen, method: 'tutor', label: 'Tutor' };
  if (kind === 'S') return { gen, method: 'event', label: 'Event' };
  return null;
}

/**
 * Resolves legal learnset for a given Pokémon in a given Game.
 * Prefers exact version-group data from PokeAPI (cached), falling back to Showdown generation learnsets.
 */
export async function getLearnsetForGame(
  db: LoadedDatabase,
  species: PokemonSpecies,
  gameId: GameId
): Promise<{ moves: LearnedMoveEntry[]; source: 'pokeapi' | 'showdown-gen' | 'unverified' }> {
  const game = GAME_MAP[gameId];

  if (!game.isVerified) {
    return { moves: [], source: 'unverified' };
  }

  // Try PokeAPI exact version-group learnset first
  if (game.pokeapiVersionGroups.length > 0) {
    const targetSlug = species.isMega || species.isGmax ? toId(species.baseSpecies) : species.pokeapiSlug;
    const pokeApiMoves = await fetchPokeApiLearnset(targetSlug);
    if (pokeApiMoves) {
      const vgSet = new Set(game.pokeapiVersionGroups);
      const entries: LearnedMoveEntry[] = [];

      for (const item of pokeApiMoves) {
        const matching = item.version_group_details.filter(d => vgSet.has(d.version_group.name));
        if (matching.length === 0) continue;

        const moveId = toId(item.move.name);
        const moveData = db.movesByNameId.get(moveId);
        if (!moveData) continue;

        const methodsMap = new Map<string, { method: LearnMethod; level?: number; label: string }>();
        for (const d of matching) {
          const parsed = mapPokeApiMethod(d.move_learn_method.name, d.level_learned_at);
          const key = `${parsed.method}:${parsed.level ?? ''}`;
          if (!methodsMap.has(key)) methodsMap.set(key, parsed);
        }

        entries.push({
          moveId: moveData.id,
          move: moveData,
          methods: [...methodsMap.values()],
          source: 'pokeapi',
        });
      }

      if (entries.length > 0) {
        entries.sort((a, b) => a.move.name.localeCompare(b.move.name));
        return { moves: entries, source: 'pokeapi' };
      }
    }
  }

  // Fallback to bundled Showdown generation-level learnsets
  const lsKey =
    db.learnsets[species.id]
      ? species.id
      : toId(species.baseSpecies);
  const rawLs = db.learnsets[lsKey] || {};
  const entries: LearnedMoveEntry[] = [];

  for (const [moveId, codes] of Object.entries(rawLs)) {
    const moveData = db.moves[moveId];
    if (!moveData || moveData.gen > game.gen) continue;

    const matched = codes
      .map(parseShowdownCode)
      .filter((c): c is NonNullable<typeof c> => c !== null && c.gen === game.gen);

    if (matched.length === 0) continue;

    const methodsMap = new Map<string, { method: LearnMethod; level?: number; label: string }>();
    for (const m of matched) {
      const key = `${m.method}:${m.level ?? ''}`;
      if (!methodsMap.has(key)) methodsMap.set(key, { method: m.method, level: m.level, label: m.label });
    }

    entries.push({
      moveId: moveData.id,
      move: moveData,
      methods: [...methodsMap.values()],
      source: 'showdown-gen',
    });
  }

  entries.sort((a, b) => a.move.name.localeCompare(b.move.name));
  return { moves: entries, source: 'showdown-gen' };
}
