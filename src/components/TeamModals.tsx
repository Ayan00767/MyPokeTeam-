import { useMemo, useState } from 'react';
import { Copy, Search, Sparkles, Upload, Wand2, X } from 'lucide-react';
import type { AutoBuildMode, AutoBuildPickExplanation } from '../data/autoBuilder';
import type { LoadedDatabase } from '../data/dataStore';
import { GAME_MAP } from '../data/games';
import { isItemLegalInGame, isPokemonLegalInGame } from '../data/legality';
import { suggestMovesForPokemon, type MoveSuggestMode } from '../data/moveSuggester';
import { ALL_ROLES, getPokemonRole, type PokemonRole } from '../data/roles';
import { ALL_TYPES } from '../data/typeChart';
import type {
  GameId,
  ItemData,
  LearnedMoveEntry,
  LearnMethod,
  PokemonSpecies,
  PokemonType,
} from '../types/pokemon';
import { ItemSprite, PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';

const REGIONS = ['All', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Hisui', 'Paldea'];

/* ------------------ 1. POKEMON PICKER MODAL ------------------ */
export function PokemonPickerModal({
  db,
  gameId,
  onSelect,
  onClose,
}: {
  db: LoadedDatabase;
  gameId: GameId;
  onSelect: (species: PokemonSpecies) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PokemonType | 'All'>('All');
  const [regionFilter, setRegionFilter] = useState('All');
  const [genFilter, setGenFilter] = useState<number | 'All'>('All');
  const [roleFilter, setRoleFilter] = useState<PokemonRole | 'All'>('All');
  const [legalOnly, setLegalOnly] = useState(true);

  const game = GAME_MAP[gameId];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.pokemon.filter(p => {
      if (q && !p.name.toLowerCase().includes(q) && String(p.dex) !== q) return false;
      if (typeFilter !== 'All' && !p.types.includes(typeFilter)) return false;
      if (regionFilter !== 'All' && !p.region.startsWith(regionFilter)) return false;
      if (genFilter !== 'All' && p.gen !== genFilter) return false;
      if (roleFilter !== 'All' && getPokemonRole(p) !== roleFilter) return false;
      if (legalOnly && game.isVerified && !isPokemonLegalInGame(db, p, gameId).legal) return false;
      return true;
    });
  }, [db, query, typeFilter, regionFilter, genFilter, roleFilter, legalOnly, gameId, game.isVerified]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Select Pokémon ({game.name})
          </h2>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name or Dex #..."
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as PokemonType | 'All')}
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs"
            >
              <option value="All">All Types</option>
              {ALL_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <select
              value={regionFilter}
              onChange={e => setRegionFilter(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs"
            >
              {REGIONS.map(r => (
                <option key={r} value={r}>{r === 'All' ? 'All Regions' : r}</option>
              ))}
            </select>

            <select
              value={genFilter}
              onChange={e => setGenFilter(e.target.value === 'All' ? 'All' : Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs"
            >
              <option value="All">All Gens</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => (
                <option key={g} value={g}>Gen {g}</option>
              ))}
            </select>

            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value as PokemonRole | 'All')}
              className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 text-xs"
            >
              <option value="All">All Roles</option>
              {ALL_ROLES.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span>Show only legal Pokémon in {game.name} ({results.length} matches)</span>
            <input
              type="checkbox"
              checked={legalOnly}
              onChange={e => setLegalOnly(e.target.checked)}
              className="w-4 h-4 accent-rose-600"
            />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
          {results.slice(0, 120).map(p => (
            <button
              key={p.id}
              onClick={() => onSelect(p)}
              className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
            >
              <PokemonSprite pokeapiId={p.pokeapiId} name={p.name} className="w-12 h-12" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-slate-400">#{String(p.dex).padStart(4, '0')}</span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  {p.types.map(t => <TypeBadge key={t} type={t} />)}
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1">
                    {getPokemonRole(p)} · {p.region}
                  </span>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 shrink-0">
                <div className="font-bold text-slate-800 dark:text-slate-200">BST {p.bst}</div>
                <div>Spe {p.baseStats.spe}</div>
              </div>
            </button>
          ))}
          {results.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">No legal Pokémon match your filters.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------ 2. LEGAL MOVE PICKER MODAL ------------------ */
export function MovePickerModal({
  species,
  gameName,
  learnset,
  loading,
  currentMoves,
  abilityName = '',
  teamOtherAttackTypes,
  defaultSuggestMode = 'pve',
  onSelect,
  onClearMove,
  onClose,
}: {
  species: PokemonSpecies;
  gameName: string;
  learnset: LearnedMoveEntry[];
  loading: boolean;
  currentMoves: string[];
  abilityName?: string;
  teamOtherAttackTypes?: Set<PokemonType>;
  defaultSuggestMode?: MoveSuggestMode;
  onSelect: (moveId: string) => void;
  onClearMove: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<LearnMethod | 'all'>('all');
  const [suggestMode, setSuggestMode] = useState<MoveSuggestMode>(defaultSuggestMode);

  const suggestions = useMemo(
    () =>
      suggestMovesForPokemon(
        species,
        learnset,
        suggestMode,
        teamOtherAttackTypes || new Set(),
        abilityName,
        6
      ),
    [species, learnset, suggestMode, teamOtherAttackTypes, abilityName]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return learnset.filter(l => {
      if (methodFilter !== 'all' && !l.methods.some(m => m.method === methodFilter)) return false;
      if (q && !l.move.name.toLowerCase().includes(q) && !l.move.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [learnset, methodFilter, query]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {species.name} — Legal Moves ({gameName})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Showing only moves learnable in {gameName}, labeled by method.
            </p>
          </div>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search legal moves..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={methodFilter}
            onChange={e => setMethodFilter(e.target.value as LearnMethod | 'all')}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">All Methods ({learnset.length})</option>
            <option value="level-up">Level-Up</option>
            <option value="machine">TM / HM</option>
            <option value="egg">Egg</option>
            <option value="tutor">Tutor</option>
            <option value="train">Champions Training</option>
          </select>
          <button
            onClick={onClearMove}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
          >
            Clear Move
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
          {!loading && suggestions.length > 0 && !query.trim() && (
            <div className="p-2 mb-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                  <Wand2 className="w-3.5 h-3.5 text-rose-500" />
                  <span>Suggested Legal Moves</span>
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSuggestMode('pve')}
                    className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                      suggestMode === 'pve'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    PvE
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestMode('pvp')}
                    className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold transition-colors ${
                      suggestMode === 'pvp'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    PvP
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {suggestions.map(s => {
                  const picked = currentMoves.includes(s.entry.moveId);
                  return (
                    <button
                      key={s.entry.moveId}
                      type="button"
                      onClick={() => onSelect(s.entry.moveId)}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        picked
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-rose-500/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {s.entry.move.name}
                        </span>
                        <TypeBadge type={s.entry.move.type} />
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {s.tag} · {s.reason}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {loading && (
            <p className="py-10 text-center text-sm text-slate-500">Loading verified learnset...</p>
          )}
          {!loading &&
            filtered.map(entry => {
              const alreadyPicked = currentMoves.includes(entry.moveId);
              return (
                <button
                  key={entry.moveId}
                  onClick={() => onSelect(entry.moveId)}
                  className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl text-left transition-colors ${
                    alreadyPicked
                      ? 'bg-rose-500/10'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {entry.move.name}
                      </span>
                      <TypeBadge type={entry.move.type} />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {entry.move.category}
                        {entry.move.basePower > 0 ? ` · ${entry.move.basePower} BP` : ''}
                        {entry.move.accuracy === true
                          ? ' · —'
                          : entry.move.accuracy
                          ? ` · ${entry.move.accuracy}%`
                          : ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {entry.move.shortDesc}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {entry.methods.map(m => m.label).join(' / ')}
                  </span>
                </button>
              );
            })}
          {!loading && filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500">
              No legal moves match your filter in {gameName}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------ 3. LEGAL ITEM & BERRY PICKER MODAL ------------------ */
export function ItemPickerModal({
  db,
  species,
  gameId,
  onSelect,
  onClose,
}: {
  db: LoadedDatabase;
  species: PokemonSpecies;
  gameId: GameId;
  onSelect: (itemName: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.items.filter(it => {
      if (!isItemLegalInGame(it, species, gameId).legal) return false;
      if (category !== 'all' && it.category !== category) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.effect.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.items, species, gameId, category, query]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Select Held Item or Berry ({species.name})
          </h2>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search legal items or berries..."
              className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={category}
            onChange={e => setCategory(e.target.value)}
            className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs"
          >
            <option value="all">All Legal Items ({items.length})</option>
            <option value="battle_item">Battle Items</option>
            <option value="berry">Berries</option>
            <option value="mega_stone">Mega Stones</option>
            <option value="z_crystal">Z-Crystals</option>
            <option value="type_boost_plate">Plates</option>
            <option value="type_gem">Gems</option>
          </select>
          <button
            onClick={() => onSelect('')}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"
          >
            Remove Item
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 p-2">
          {items.slice(0, 150).map((it: ItemData) => (
            <button
              key={it.id}
              onClick={() => onSelect(it.name)}
              className="w-full flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
            >
              <ItemSprite spriteSlug={it.spriteSlug} name={it.name} className="w-8 h-8 mt-0.5" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{it.name}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{it.effect}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------ 4. AUTO-BUILD MODAL ------------------ */
export function AutoBuildModal({
  gameName,
  explanations,
  generating,
  onGenerate,
  onClose,
}: {
  gameName: string;
  explanations: AutoBuildPickExplanation[];
  generating: boolean;
  onGenerate: (region: string, mode: AutoBuildMode) => void;
  onClose: () => void;
}) {
  const [region, setRegion] = useState('All');
  const [mode, setMode] = useState<AutoBuildMode>('balanced');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-rose-500" />
            Auto-Build Legal Team ({gameName})
          </h2>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Preferred Region</span>
              <select
                value={region}
                onChange={e => setRegion(e.target.value)}
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                {REGIONS.map(r => (
                  <option key={r} value={r}>
                    {r === 'All' ? `Any Region legal in ${gameName}` : r}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Team Strategy Mode</span>
              <select
                value={mode}
                onChange={e => setMode(e.target.value as AutoBuildMode)}
                className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="balanced">Balanced Core (Sweeper + Walls)</option>
                <option value="offense">Hyper Offense (Fast Sweepers)</option>
                <option value="bulky">Bulky Balance (Walls + Bruisers)</option>
                <option value="champions">Competitive Core</option>
              </select>
            </label>
          </div>

          <button
            disabled={generating}
            onClick={() => onGenerate(region, mode)}
            className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {generating ? 'Building legal team & verifying movesets...' : 'Generate 6-Pokémon Legal Team'}
          </button>

          {explanations.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Why Each Pokémon Was Picked
              </h3>
              {explanations.map(exp => (
                <div
                  key={exp.slot}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 text-xs space-y-1"
                >
                  <div className="font-bold text-slate-900 dark:text-white">
                    {exp.slot}. {exp.speciesName} · <span className="text-rose-500">{exp.role}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{exp.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------ 5. SHOWDOWN IMPORT / EXPORT MODAL ------------------ */
export function ShowdownModal({
  initialExportText,
  onImport,
  onClose,
}: {
  initialExportText: string;
  onImport: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(initialExportText);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Showdown Format — Import &amp; Export
          </h2>
          <button onClick={onClose} className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Copy this Showdown paste or paste an existing Showdown team below. Illegal moves for the active game will be automatically stripped on import.
          </p>

          <textarea
            value={text}
            onChange={e => setText(e.target.value)}
            rows={12}
            placeholder="Charizard @ Charizardite X&#10;Ability: Solar Power&#10;EVs: 252 Atk / 4 SpD / 252 Spe&#10;Jolly Nature&#10;- Dragon Claw&#10;- Flare Blitz"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100"
          />

          <div className="flex flex-wrap justify-end gap-2">
            <button
              onClick={handleCopy}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied!' : 'Copy Showdown Text'}
            </button>
            <button
              onClick={() => onImport(text)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Into Team
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
