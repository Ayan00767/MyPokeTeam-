import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { getLearnsetForGame, type LoadedDatabase } from '../data/dataStore';
import { GAMES, GAME_MAP } from '../data/games';
import {
  getLegalAbilitiesForGame,
  isItemLegalInGame,
  isPokemonLegalInGame,
  stripIllegalMoves,
  validateTeamMember,
} from '../data/legality';
import { calculateAllStats, DEFAULT_IVS, STAT_LABELS, sumSpread, ZERO_SPREAD } from '../data/stats';
import { ALL_TYPES } from '../data/typeChart';
import type {
  GameId,
  LearnedMoveEntry,
  LearnMethod,
  PokemonSpecies,
  PokemonType,
  StatKey,
  TeamMemberConfig,
} from '../types/pokemon';
import { ItemSprite, PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';

type InspectorTab = 'pokedex' | 'items' | 'moves' | 'audit';

interface Stage1Props {
  db: LoadedDatabase;
}

const REGIONS = ['All', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar', 'Hisui', 'Paldea'];
const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

export function Stage1DataWorkbench({ db }: Stage1Props) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('pokedex');
  const [gameId, setGameId] = useState<GameId>('sv');

  // Pokedex search & filters
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<PokemonType | 'All'>('All');
  const [regionFilter, setRegionFilter] = useState('All');
  const [onlyLegalInGame, setOnlyLegalInGame] = useState(true);
  const [selectedSpeciesId, setSelectedSpeciesId] = useState('bulbasaur');

  // Learnset state for selected species + game
  const [learnset, setLearnset] = useState<LearnedMoveEntry[]>([]);
  const [learnsetSource, setLearnsetSource] = useState<'pokeapi' | 'showdown-gen' | 'unverified'>('pokeapi');
  const [loadingLearnset, setLoadingLearnset] = useState(false);
  const [methodFilter, setMethodFilter] = useState<LearnMethod | 'all'>('all');
  const [moveSearch, setMoveSearch] = useState('');

  // Legality test sandbox for the selected species
  const [testMember, setTestMember] = useState<TeamMemberConfig>({
    slot: 1,
    speciesId: 'bulbasaur',
    level: 50,
    shiny: false,
    ability: 'Overgrow',
    nature: 'modest',
    item: 'Eviolite',
    moves: ['gigadrain', 'sludgebomb', 'leechseed', 'protect'],
    ivs: { ...DEFAULT_IVS },
    evs: { hp: 252, atk: 0, def: 4, spa: 252, spd: 0, spe: 0 },
    sp: { hp: 32, atk: 0, def: 2, spa: 32, spd: 0, spe: 0 },
  });

  // Items filter
  const [itemQuery, setItemQuery] = useState('');
  const [itemCategory, setItemCategory] = useState('all');

  // Moves catalog filter
  const [catalogMoveQuery, setCatalogMoveQuery] = useState('');
  const [catalogMoveType, setCatalogMoveType] = useState<PokemonType | 'All'>('All');

  const game = GAME_MAP[gameId];
  const selectedSpecies = db.pokemonById.get(selectedSpeciesId) || db.pokemon[0];

  // Fetch learnset whenever selected species or game changes
  useEffect(() => {
    let cancelled = false;
    setLoadingLearnset(true);
    getLearnsetForGame(db, selectedSpecies, gameId)
      .then(res => {
        if (cancelled) return;
        setLearnset(res.moves);
        setLearnsetSource(res.source);
      })
      .finally(() => {
        if (!cancelled) setLoadingLearnset(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, selectedSpecies, gameId]);

  // Sync testMember defaults when species or game changes
  const handleSelectSpecies = (sp: PokemonSpecies) => {
    setSelectedSpeciesId(sp.id);
    const legalAbils = getLegalAbilitiesForGame(sp, gameId);
    setTestMember(prev => ({
      ...prev,
      speciesId: sp.id,
      ability: legalAbils[0] || '',
      item: sp.requiredItem || prev.item,
      moves: [],
    }));
  };

  const handleGameChange = (newGameId: GameId) => {
    setGameId(newGameId);
    const newGame = GAME_MAP[newGameId];
    const legalAbils = getLegalAbilitiesForGame(selectedSpecies, newGameId);
    setTestMember(prev => ({
      ...prev,
      level: newGame.usesChampionsSP ? 50 : prev.level,
      ability: legalAbils.includes(prev.ability) ? prev.ability : legalAbils[0] || '',
    }));
  };

  // Filtered species list
  const filteredSpecies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.pokemon.filter(p => {
      if (q && !p.name.toLowerCase().includes(q) && String(p.dex) !== q) return false;
      if (typeFilter !== 'All' && !p.types.includes(typeFilter)) return false;
      if (regionFilter !== 'All' && !p.region.startsWith(regionFilter)) return false;
      if (onlyLegalInGame && game.isVerified && !isPokemonLegalInGame(db, p, gameId).legal) {
        return false;
      }
      return true;
    });
  }, [db, query, typeFilter, regionFilter, onlyLegalInGame, gameId, game.isVerified]);

  const legalMoveIdSet = useMemo(() => new Set(learnset.map(l => l.moveId)), [learnset]);

  const filteredLearnset = useMemo(() => {
    const q = moveSearch.trim().toLowerCase();
    return learnset.filter(entry => {
      if (methodFilter !== 'all' && !entry.methods.some(m => m.method === methodFilter)) return false;
      if (q && !entry.move.name.toLowerCase().includes(q) && !entry.move.type.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [learnset, methodFilter, moveSearch]);

  const legalityCheck = useMemo(() => {
    const effectiveSet = loadingLearnset || !game.isVerified ? null : legalMoveIdSet;
    return validateTeamMember(db, testMember, gameId, effectiveSet, testMember.item ? [testMember.item] : []);
  }, [db, testMember, gameId, legalMoveIdSet, loadingLearnset, game.isVerified]);

  const computedStats = useMemo(() => {
    const nat = db.naturesById.get(testMember.nature);
    return calculateAllStats(
      selectedSpecies.baseStats,
      testMember.level,
      testMember.ivs,
      testMember.evs,
      testMember.sp,
      nat,
      game
    );
  }, [db, selectedSpecies, testMember, game]);

  const speciesLegality = isPokemonLegalInGame(db, selectedSpecies, gameId);
  const legalAbilities = getLegalAbilitiesForGame(selectedSpecies, gameId);

  // Filtered items
  const filteredItems = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    return db.items.filter(it => {
      if (itemCategory !== 'all' && it.category !== itemCategory) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.effect.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.items, itemQuery, itemCategory]);

  // Filtered moves catalog
  const allMovesList = useMemo(() => {
    const q = catalogMoveQuery.trim().toLowerCase();
    return Object.values(db.moves)
      .filter(m => {
        if (catalogMoveType !== 'All' && m.type !== catalogMoveType) return false;
        if (q && !m.name.toLowerCase().includes(q) && !m.shortDesc.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.num - b.num);
  }, [db.moves, catalogMoveQuery, catalogMoveType]);

  const toggleTestMove = (moveId: string) => {
    setTestMember(prev => {
      if (prev.moves.includes(moveId)) {
        return { ...prev, moves: prev.moves.filter(m => m !== moveId) };
      }
      if (prev.moves.length >= 4) {
        return { ...prev, moves: [...prev.moves.slice(1), moveId] };
      }
      return { ...prev, moves: [...prev.moves, moveId] };
    });
  };

  return (
    <div className="space-y-6">
      {/* Game context + sub-navigation bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Stage 1 · Data Layer &amp; Legality Engine</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{db.audit.counts.pokemonAndForms} forms</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{db.audit.counts.moves} moves</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{db.audit.counts.itemsAndBerries} items</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Verified Pokédex &amp; Game Legality Inspector
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Active Game Ruleset</span>
              <select
                value={gameId}
                onChange={e => handleGameChange(e.target.value as GameId)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                {GAMES.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.region}){!g.isVerified ? ' [Unverified]' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Unverified game warning */}
        {!game.isVerified && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-500" />
            <div>
              <p className="font-semibold">Unverified Ruleset: {game.name}</p>
              <p className="text-xs mt-0.5 opacity-90">{game.unverifiedReason}</p>
            </div>
          </div>
        )}

        {/* Section tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-200 dark:border-slate-800 pt-4">
          {(
            [
              ['pokedex', 'Pokédex & Legality'],
              ['items', `Items & Berries (${db.items.length})`],
              ['moves', `Moves & Natures (${Object.keys(db.moves).length})`],
              ['audit', 'JSON Gap Audit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: POKEDEX & LEGALITY */}
      {activeTab === 'pokedex' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left column: Search & Species List */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search Pokémon name or Dex #..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value as PokemonType | 'All')}
                className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <option value="All">All Types</option>
                {ALL_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                value={regionFilter}
                onChange={e => setRegionFilter(e.target.value)}
                className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {REGIONS.map(r => (
                  <option key={r} value={r}>
                    {r === 'All' ? 'All Regions' : r}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 py-1 cursor-pointer">
              <span>Only legal in {game.name}</span>
              <input
                type="checkbox"
                checked={onlyLegalInGame}
                onChange={e => setOnlyLegalInGame(e.target.checked)}
                className="w-4 h-4 accent-rose-600"
              />
            </label>

            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums border-b border-slate-200 dark:border-slate-800 pb-2">
              Showing {filteredSpecies.length} of {db.pokemon.length} Pokémon &amp; forms
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 pr-1">
              {filteredSpecies.slice(0, 120).map(p => {
                const isSelected = p.id === selectedSpecies.id;
                const legal = isPokemonLegalInGame(db, p, gameId);
                return (
                  <button
                    key={p.id}
                    onClick={() => handleSelectSpecies(p)}
                    className={`w-full min-h-[56px] flex items-center gap-3 px-2.5 py-2 text-left rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-rose-500/15 ring-1 ring-rose-500/40'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <PokemonSprite pokeapiId={p.pokeapiId} name={p.name} className="w-11 h-11" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          #{String(p.dex).padStart(4, '0')}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1">
                        {p.types.map(t => (
                          <TypeBadge key={t} type={t} />
                        ))}
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-1 tabular-nums">
                          BST {p.bst}
                        </span>
                      </div>
                    </div>
                    {!legal.legal && game.isVerified && (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0" aria-label={legal.reason} />
                    )}
                  </button>
                );
              })}
              {filteredSpecies.length > 120 && (
                <p className="py-3 text-center text-xs text-slate-500">
                  Showing first 120 matches — narrow your search to view more.
                </p>
              )}
              {filteredSpecies.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-500">
                  No Pokémon match those filters in {game.name}.
                </p>
              )}
            </div>
          </div>

          {/* Right column: Selected Species Detail, Legality Check, & Move Pool */}
          <div className="lg:col-span-7 space-y-6">
            {/* Species Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="flex items-center justify-center w-28 h-28 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0 mx-auto sm:mx-0">
                  <PokemonSprite
                    pokeapiId={selectedSpecies.pokeapiId}
                    name={selectedSpecies.name}
                    shiny={testMember.shiny}
                    variant="artwork"
                    className="w-24 h-24"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums">#{String(selectedSpecies.dex).padStart(4, '0')}</span>
                      <span aria-hidden="true">·</span>
                      <span>Gen {selectedSpecies.gen}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedSpecies.region}</span>
                      {selectedSpecies.tier && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Tier {selectedSpecies.tier}</span>
                        </>
                      )}
                    </div>

                    <button
                      onClick={() => setTestMember(p => ({ ...p, shiny: !p.shiny }))}
                      className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        testMember.shiny
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-600 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {testMember.shiny ? 'Shiny On' : 'Shiny Off'}
                    </button>
                  </div>

                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white truncate">
                    {selectedSpecies.name}
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedSpecies.types.map(t => (
                      <TypeBadge key={t} type={t} size="md" />
                    ))}
                    <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                      {speciesLegality.legal ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Legal in {game.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" /> {speciesLegality.reason}
                        </span>
                      )}
                    </span>
                  </div>

                  {/* Base stats bar */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-2">
                    {STAT_KEYS.map(k => (
                      <div
                        key={k}
                        className="rounded-lg bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-center"
                      >
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{STAT_LABELS[k]}</div>
                        <div className="text-sm font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {selectedSpecies.baseStats[k]}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Legality Sandbox Controls */}
              <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-rose-500" />
                    Legality &amp; Stat Sandbox ({game.usesChampionsSP ? 'Pokémon Champions SP Rules' : `${game.name} Rules`})
                  </h3>
                  {testMember.moves.length > 0 && (
                    <button
                      onClick={() =>
                        setTestMember(prev => ({
                          ...prev,
                          moves: stripIllegalMoves(prev.moves, legalMoveIdSet),
                        }))
                      }
                      className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      Strip illegal moves
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Ability {game.hasAbilities ? '' : '(Inactive in this game)'}</span>
                    <select
                      disabled={!game.hasAbilities}
                      value={testMember.ability}
                      onChange={e => setTestMember(p => ({ ...p, ability: e.target.value }))}
                      className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
                    >
                      {!game.hasAbilities && <option value="">None (Gen 1-2 / Legends)</option>}
                      {legalAbilities.map(ab => (
                        <option key={ab} value={ab}>
                          {ab}
                          {ab === selectedSpecies.abilities.hidden ? ' (Hidden)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Nature {game.hasNatures ? '' : '(Inactive)'}</span>
                    <select
                      disabled={!game.hasNatures}
                      value={testMember.nature}
                      onChange={e => setTestMember(p => ({ ...p, nature: e.target.value }))}
                      className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
                    >
                      {db.natures.map(n => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                          {n.increasedStat
                            ? ` (+${STAT_LABELS[n.increasedStat]} / -${STAT_LABELS[n.decreasedStat!]})`
                            : ' (Neutral)'}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Held Item {game.hasHeldItems ? '' : '(Inactive)'}</span>
                    <select
                      disabled={!game.hasHeldItems}
                      value={testMember.item}
                      onChange={e => setTestMember(p => ({ ...p, item: e.target.value }))}
                      className="min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
                    >
                      <option value="">No Item</option>
                      {db.items
                        .filter(it => isItemLegalInGame(it, selectedSpecies, gameId).legal)
                        .slice(0, 220)
                        .map(it => (
                          <option key={it.id} value={it.name}>
                            {it.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                {/* EVs / SP comparison row */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {game.usesChampionsSP
                        ? `Champions Stat Points (SP): ${sumSpread(testMember.sp)} / 66 (Level 50 · No IVs)`
                        : `Mainline EVs: ${sumSpread(testMember.evs)} / 510 (Level ${testMember.level})`}
                    </span>
                    <button
                      onClick={() =>
                        setTestMember(p =>
                          game.usesChampionsSP
                            ? { ...p, sp: { ...ZERO_SPREAD } }
                            : { ...p, evs: { ...ZERO_SPREAD } }
                        )
                      }
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Reset
                    </button>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {STAT_KEYS.map(k => {
                      const val = game.usesChampionsSP ? testMember.sp[k] : testMember.evs[k];
                      const max = game.usesChampionsSP ? 32 : 252;
                      return (
                        <div key={k} className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{STAT_LABELS[k]}</span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {computedStats[k]}
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={max}
                            step={game.usesChampionsSP ? 1 : 4}
                            value={val}
                            onChange={e => {
                              const num = Math.max(0, Math.min(max, Number(e.target.value) || 0));
                              setTestMember(p =>
                                game.usesChampionsSP
                                  ? { ...p, sp: { ...p.sp, [k]: num } }
                                  : { ...p, evs: { ...p.evs, [k]: num } }
                              );
                            }}
                            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Selected test moves */}
                {testMember.moves.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {testMember.moves.map(mId => {
                      const mv = db.moves[mId];
                      const isIllegal = legalityCheck.illegalMoveIds.includes(mId);
                      return (
                        <button
                          key={mId}
                          onClick={() => toggleTestMove(mId)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            isIllegal
                              ? 'border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <span>{mv?.name || mId}</span>
                          <span className="opacity-60">×</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Legality Issues Output */}
                <div className="space-y-1.5">
                  {legalityCheck.issues.length === 0 ? (
                    <div className="flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      All build parameters pass {game.name} legality checks.
                    </div>
                  ) : (
                    legalityCheck.issues.map((iss, idx) => (
                      <div
                        key={idx}
                        className={`flex items-start gap-2 text-xs font-medium ${
                          iss.severity === 'error'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {iss.severity === 'error' ? (
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        )}
                        <span>{iss.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Legal Moves Table */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Legal Moves in {game.name} ({learnset.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Source:{' '}
                    {loadingLearnset ? (
                      <span className="inline-flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin" /> Checking PokeAPI version group...
                      </span>
                    ) : learnsetSource === 'pokeapi' ? (
                      'Exact version-group learnset (PokeAPI, cached locally)'
                    ) : learnsetSource === 'showdown-gen' ? (
                      `Generation ${game.gen} learnset fallback (Pokémon Showdown)`
                    ) : (
                      'Unverified ROM hack — learnset unavailable'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={moveSearch}
                    onChange={e => setMoveSearch(e.target.value)}
                    placeholder="Filter legal moves (click a move to test in sandbox)..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <select
                  value={methodFilter}
                  onChange={e => setMethodFilter(e.target.value as LearnMethod | 'all')}
                  className="min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Learn Methods</option>
                  <option value="level-up">Level-Up</option>
                  <option value="machine">TM / HM</option>
                  <option value="egg">Egg</option>
                  <option value="tutor">Tutor</option>
                  <option value="train">Champions Training</option>
                </select>
              </div>

              <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredLearnset.map(entry => {
                  const selected = testMember.moves.includes(entry.moveId);
                  return (
                    <button
                      key={entry.moveId}
                      onClick={() => toggleTestMove(entry.moveId)}
                      className={`w-full flex items-center justify-between gap-3 py-2.5 px-2 text-left rounded-lg transition-colors ${
                        selected
                          ? 'bg-rose-500/10'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {entry.move.name}
                          </span>
                          <TypeBadge type={entry.move.type} />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.move.category}
                            {entry.move.basePower > 0 ? ` · ${entry.move.basePower} BP` : ''}
                            {entry.move.accuracy === true
                              ? ' · — Acc'
                              : entry.move.accuracy
                              ? ` · ${entry.move.accuracy}%`
                              : ''}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {entry.move.shortDesc}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0 text-right">
                        {entry.methods.map(m => m.label).join(' / ')}
                      </span>
                    </button>
                  );
                })}
                {!loadingLearnset && filteredLearnset.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-500">
                    {learnsetSource === 'unverified'
                      ? 'Learnset verification is unavailable for unofficial ROM hacks.'
                      : 'No legal moves match your filter for this Pokémon and game.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ITEMS & BERRIES */}
      {activeTab === 'items' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemQuery}
                onChange={e => setItemQuery(e.target.value)}
                placeholder="Search items, Mega Stones, Z-Crystals, Berries..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              value={itemCategory}
              onChange={e => setItemCategory(e.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Categories ({db.items.length})</option>
              <option value="battle_item">Battle Items</option>
              <option value="berry">Berries (Gen 3+)</option>
              <option value="berry_gen2">Berries (Gen 2)</option>
              <option value="mega_stone">Mega Stones</option>
              <option value="z_crystal">Z-Crystals</option>
              <option value="type_boost_plate">Type Plates</option>
              <option value="type_gem">Type Gems</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-1">
            {filteredItems.slice(0, 120).map(item => {
              const legal = isItemLegalInGame(item, undefined, gameId);
              return (
                <div
                  key={item.id}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3"
                >
                  <ItemSprite spriteSlug={item.spriteSlug} name={item.name} className="w-9 h-9 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.name}
                      </span>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          legal.legal ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        Gen {item.introGen}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {item.effect || 'No competitive description.'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: MOVES & NATURES */}
      {activeTab === 'moves' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={catalogMoveQuery}
                  onChange={e => setCatalogMoveQuery(e.target.value)}
                  placeholder="Search all 951 moves..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 text-sm"
                />
              </div>
              <select
                value={catalogMoveType}
                onChange={e => setCatalogMoveType(e.target.value as PokemonType | 'All')}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm"
              >
                <option value="All">All Types</option>
                {ALL_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {allMovesList.slice(0, 120).map(m => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{m.name}</span>
                      <TypeBadge type={m.type} />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {m.category} · Gen {m.gen}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{m.shortDesc}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 shrink-0">
                    <div>{m.basePower > 0 ? `${m.basePower} BP` : 'Status'}</div>
                    <div className="text-slate-400">
                      {m.accuracy === true ? '—' : `${m.accuracy}%`} · {m.pp} PP
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">All 25 Natures (PokeAPI)</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {db.natures.map(n => (
                <div key={n.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{n.name}</span>
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    {n.increasedStat
                      ? `+${STAT_LABELS[n.increasedStat]} / -${STAT_LABELS[n.decreasedStat!]}`
                      : 'Neutral'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: JSON GAP AUDIT */}
      {activeTab === 'audit' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-6">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-rose-500 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Attached JSON Inspection &amp; Verification Report
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Cross-checked <code className="font-mono text-xs">pokemon_battle_sheet_02f0b190.json</code> and{' '}
                <code className="font-mono text-xs">pokemon_tm_hm_sheet_3d59ee59.json</code> against Pokémon Showdown
                and PokeAPI v2.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                National Dex Number Swaps Fixed ({db.audit.attachedSheetFindings.dexMismatches.length})
              </h3>
              <div className="space-y-1.5 text-xs">
                {db.audit.attachedSheetFindings.dexMismatches.map(d => (
                  <div key={d.name} className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{d.name}</span>
                    <span className="font-mono tabular-nums">
                      Sheet #{d.attachedDex} → Verified #{d.verifiedDex}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Ability Corrections ({db.audit.attachedSheetFindings.abilityMismatches.length})
              </h3>
              <div className="max-h-56 overflow-y-auto space-y-2 text-xs pr-1">
                {db.audit.attachedSheetFindings.abilityMismatches.map(m => (
                  <div key={m.dex + m.name} className="border-b border-slate-100 dark:border-slate-800 pb-1.5">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      #{m.dex} {m.name}
                    </div>
                    <div className="text-rose-500 line-through">
                      Sheet: {[...m.attached.abilities, m.attached.hidden ? `H:${m.attached.hidden}` : ''].filter(Boolean).join(', ')}
                    </div>
                    <div className="text-emerald-600 dark:text-emerald-400">
                      Verified: {[...m.verified.abilities, m.verified.hidden ? `H:${m.verified.hidden}` : ''].filter(Boolean).join(', ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
            <h3 className="text-sm font-bold text-amber-700 dark:text-amber-300">
              Unverified / Incomplete Data Flagged
            </h3>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                ROM hacks listed in the attached sheets ({db.audit.attachedSheetFindings.unverifiedGames.join(', ')}) have no
                public PokeAPI or Showdown data and are flagged as unverified.
              </li>
              <li>
                Attached TM/HM sheet only populated 5 Pokémon in RBY (all 5 had discrepancies when checked against PokeAPI);
                all 20 other games were marked pending. Resolved via PokeAPI per-version-group learnsets + Showdown generation learnsets.
              </li>
              <li>
                Pokémon Champions uses the verified 254-species PokeAPI Champions Pokédex, Champions train learnsets, and 66 SP cap (32 max/stat, no IVs).
                Official seasonal regulation start/end dates and live usage stats will be added in Stage 5 (PvP).
              </li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
