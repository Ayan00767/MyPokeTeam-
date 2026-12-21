import { useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Sparkles, Wand2, X, XCircle } from 'lucide-react';
import { toId, type LoadedDatabase } from '../data/dataStore';
import { GAME_MAP } from '../data/games';
import { getLegalAbilitiesForGame, validateTeamMember } from '../data/legality';
import {
  getBestMoveset,
  suggestMovesForPokemon,
  type MoveSuggestMode,
} from '../data/moveSuggester';
import { TYPE_SHORT } from '../data/roles';
import { calculateAllStats, STAT_LABELS, sumSpread } from '../data/stats';
import { ALL_TYPES, TYPE_COLORS } from '../data/typeChart';
import type {
  GameId,
  LearnedMoveEntry,
  PokemonType,
  StatKey,
  TeamMemberConfig,
} from '../types/pokemon';
import { ItemSprite, PokemonSprite } from './PokemonSprite';

const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

interface TeamSlotCardProps {
  db: LoadedDatabase;
  slotIndex: number;
  member: TeamMemberConfig | null;
  gameId: GameId;
  learnset: LearnedMoveEntry[];
  loadingLearnset: boolean;
  allTeamItems: string[];
  teamOtherAttackTypes: Set<PokemonType>;
  onOpenPokemonPicker: () => void;
  onOpenMovePicker: (moveIndex: number) => void;
  onOpenItemPicker: () => void;
  onChange: (updated: TeamMemberConfig | null) => void;
}

export function TeamSlotCard({
  db,
  slotIndex,
  member,
  gameId,
  learnset,
  loadingLearnset,
  allTeamItems,
  teamOtherAttackTypes,
  onOpenPokemonPicker,
  onOpenMovePicker,
  onOpenItemPicker,
  onChange,
}: TeamSlotCardProps) {
  const [showDetails, setShowDetails] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const [suggestMode, setSuggestMode] = useState<MoveSuggestMode>(
    GAME_MAP[gameId].usesChampionsSP ? 'pvp' : 'pve'
  );

  const game = GAME_MAP[gameId];
  const species = member ? db.pokemonById.get(member.speciesId) : undefined;
  const itemData = member?.item ? db.itemsById.get(toId(member.item)) : undefined;
  const legalAbilities = species ? getLegalAbilitiesForGame(species, gameId) : [];

  const legalMoveIds = loadingLearnset || !game.isVerified
    ? null
    : new Set(learnset.map(l => l.moveId));

  const validation = member
    ? validateTeamMember(db, member, gameId, legalMoveIds, allTeamItems)
    : null;

  const natureObj = member ? db.naturesById.get(toId(member.nature)) : undefined;
  const computedStats =
    species && member
      ? calculateAllStats(
          species.baseStats,
          member.level,
          member.ivs,
          member.evs,
          member.sp,
          natureObj,
          game
        )
      : null;

  const errorCount = validation ? validation.issues.filter(i => i.severity === 'error').length : 0;

  const bestFour = useMemo(() => {
    if (!species || learnset.length === 0) return [];
    return getBestMoveset(
      species,
      learnset,
      suggestMode,
      teamOtherAttackTypes,
      member?.ability || ''
    );
  }, [species, learnset, suggestMode, teamOtherAttackTypes, member?.ability]);

  const topSuggestions = useMemo(() => {
    if (!species || learnset.length === 0) return [];
    return suggestMovesForPokemon(
      species,
      learnset,
      suggestMode,
      teamOtherAttackTypes,
      member?.ability || '',
      8
    );
  }, [species, learnset, suggestMode, teamOtherAttackTypes, member?.ability]);

  const handleAddSuggestedMove = (moveId: string) => {
    if (!member) return;
    const nextMoves = [0, 1, 2, 3].map(i => member.moves[i] || '');
    if (nextMoves.includes(moveId)) return;
    const emptyIdx = nextMoves.indexOf('');
    nextMoves[emptyIdx !== -1 ? emptyIdx : 3] = moveId;
    onChange({ ...member, moves: nextMoves });
  };

  const handleApplyBestFour = (mode: MoveSuggestMode) => {
    if (!member || !species || learnset.length === 0) return;
    const set = getBestMoveset(species, learnset, mode, teamOtherAttackTypes, member.ability);
    const nextMoves = [0, 1, 2, 3].map(i => set[i]?.entry.moveId || '');
    onChange({ ...member, moves: nextMoves });
  };

  return (
    <div className="rounded-xl border border-slate-300 dark:border-slate-700/80 bg-slate-100/90 dark:bg-slate-800/55 p-3 sm:p-3.5 space-y-2.5">
      {/* Row 1: Sprite + Pokemon selector bar + Shiny + Clear */}
      <div className="flex items-center gap-2">
        <div className="w-11 h-11 flex items-center justify-center shrink-0">
          {species ? (
            <PokemonSprite
              pokeapiId={species.pokeapiId}
              name={species.name}
              shiny={member?.shiny}
              variant="sprite"
              className="w-11 h-11"
            />
          ) : (
            <div className="w-9 h-9 rounded-full border border-dashed border-slate-300 dark:border-slate-600 flex items-center justify-center text-[11px] font-mono text-slate-400">
              {slotIndex + 1}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenPokemonPicker}
          className="flex-1 min-w-0 min-h-[40px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 px-3 text-left flex items-center justify-between gap-2 hover:border-rose-500/60 transition-colors"
        >
          <span
            className={`text-sm font-semibold truncate ${
              species ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {species ? species.name : `Select Pokémon (Slot ${slotIndex + 1})`}
          </span>
          {species && (
            <span className="text-[11px] font-mono text-slate-400 shrink-0">
              {species.types.map(t => TYPE_SHORT[t]).join('/')}
            </span>
          )}
        </button>

        <button
          type="button"
          disabled={!member}
          onClick={() => member && onChange({ ...member, shiny: !member.shiny })}
          aria-label="Toggle shiny"
          title="Toggle Shiny"
          className={`min-h-[40px] min-w-[40px] rounded-md border flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
            member?.shiny
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-500'
              : 'bg-white dark:bg-slate-900/90 border-slate-300 dark:border-slate-700 text-slate-400 hover:text-amber-500'
          }`}
        >
          <Sparkles className="w-4 h-4" />
        </button>

        <button
          type="button"
          disabled={!member}
          onClick={() => onChange(null)}
          aria-label="Clear slot"
          title="Clear Slot"
          className="min-h-[40px] min-w-[40px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors shrink-0 disabled:opacity-40"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Row 2: 2x2 Move Grid */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {[0, 1, 2, 3].map(moveIdx => {
          const moveId = member?.moves[moveIdx] || '';
          const move = moveId ? db.moves[moveId] : undefined;
          const isIllegal = validation?.illegalMoveIds.includes(moveId);
          const typeStyle = move ? TYPE_COLORS[move.type] : null;

          return (
            <div key={moveIdx} className="flex items-center gap-1.5 min-w-0">
              {move && typeStyle ? (
                <span
                  className={`w-9 sm:w-10 h-6 rounded border ${typeStyle.bg} ${typeStyle.text} ${typeStyle.border} text-[10px] font-mono font-bold flex items-center justify-center shrink-0`}
                >
                  {TYPE_SHORT[move.type]}
                </span>
              ) : (
                <span className="w-9 sm:w-10 h-6 rounded border border-slate-300 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-900/60 text-[10px] font-mono text-slate-400 flex items-center justify-center shrink-0">
                  —
                </span>
              )}

              <button
                type="button"
                disabled={!species}
                onClick={() => onOpenMovePicker(moveIdx)}
                className={`flex-1 min-w-0 min-h-[36px] rounded-md border px-2 sm:px-2.5 text-left text-xs font-medium truncate transition-colors disabled:opacity-45 ${
                  isIllegal
                    ? 'border-rose-500/70 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 hover:border-rose-500/60'
                }`}
              >
                {move ? move.name : <span className="text-slate-400 dark:text-slate-500">Move</span>}
              </button>
            </div>
          );
        })}
      </div>

      {/* Row 3: Item (Left) + Ability (Right) */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2 pt-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-6 sm:w-7 h-7 flex items-center justify-center shrink-0">
            {itemData ? (
              <ItemSprite spriteSlug={itemData.spriteSlug} name={itemData.name} className="w-6 h-6" />
            ) : (
              <span className="w-3.5 h-3.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            )}
          </div>
          <button
            type="button"
            disabled={!species || !game.hasHeldItems}
            onClick={onOpenItemPicker}
            className="flex-1 min-w-0 min-h-[36px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 px-2.5 text-left text-xs font-medium truncate hover:border-rose-500/60 transition-colors disabled:opacity-45"
          >
            {!game.hasHeldItems ? (
              <span className="text-slate-400">No Items ({game.region})</span>
            ) : member?.item ? (
              <span className="text-slate-800 dark:text-slate-100">{member.item}</span>
            ) : (
              <span className="text-slate-400 dark:text-slate-500">Item</span>
            )}
          </button>
        </div>

        <div className="min-w-0">
          <select
            disabled={!species || !game.hasAbilities}
            value={member?.ability || ''}
            onChange={e => member && onChange({ ...member, ability: e.target.value })}
            aria-label="Ability"
            className="w-full min-h-[36px] rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/90 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-45"
          >
            {!species && <option value="">Ability</option>}
            {species && !game.hasAbilities && <option value="">No Abilities</option>}
            {species &&
              game.hasAbilities &&
              legalAbilities.map(ab => (
                <option key={ab} value={ab}>
                  {ab}
                  {ab === species.abilities.hidden ? ' (HA)' : ''}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Compact Meta + Expandable Nature / Level / EVs / IVs / SP Drawer */}
      {member && species && (
        <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/60">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-mono tabular-nums">
                Lv.{game.usesChampionsSP ? 50 : member.level}
              </span>
              {game.hasNatures && natureObj && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{natureObj.name}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {game.usesChampionsSP
                  ? `${sumSpread(member.sp)}/66 SP`
                  : `${sumSpread(member.evs)}/510 EV`}
              </span>
              {errorCount > 0 && (
                <span className="inline-flex items-center gap-1 text-rose-500 font-semibold ml-1">
                  <XCircle className="w-3.5 h-3.5" /> {errorCount} issue{errorCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={loadingLearnset || !game.isVerified}
                onClick={() => {
                  setShowSuggest(s => !s);
                  if (!showSuggest) setShowDetails(false);
                }}
                className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 py-1 disabled:opacity-45 ${
                  showSuggest
                    ? 'text-rose-500'
                    : 'text-rose-600 dark:text-rose-400 hover:text-rose-500'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Suggest Moves</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowDetails(s => !s);
                  if (!showDetails) setShowSuggest(false);
                }}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-500 whitespace-nowrap shrink-0 py-1"
              >
                <span>{showDetails ? 'Hide Stats' : 'Nature & Stats'}</span>
                {showDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {showSuggest && (
            <div className="mt-2.5 space-y-2.5 rounded-lg bg-white/90 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setSuggestMode('pve')}
                    className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      suggestMode === 'pve'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Best for PvE
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestMode('pvp')}
                    className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      suggestMode === 'pvp'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Best for PvP
                  </button>
                </div>

                <button
                  type="button"
                  disabled={bestFour.length === 0}
                  onClick={() => handleApplyBestFour(suggestMode)}
                  className="min-h-[30px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  Apply Best 4 ({suggestMode.toUpperCase()})
                </button>
              </div>

              {loadingLearnset ? (
                <p className="text-[11px] text-slate-500 py-2">Loading legal moveset for {game.name}...</p>
              ) : topSuggestions.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-2">
                  No verified legal moves found for {species.name} in {game.name}.
                </p>
              ) : (
                <div className="space-y-1">
                  <div className="text-[10px] font-medium text-slate-400">
                    Tap any legal move to add it to {species.name}:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {topSuggestions.map(item => {
                      const mv = item.entry.move;
                      const style = TYPE_COLORS[mv.type];
                      const alreadySelected = member.moves.includes(mv.id);
                      return (
                        <button
                          key={mv.id}
                          type="button"
                          onClick={() => handleAddSuggestedMove(mv.id)}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-left transition-colors ${
                            alreadySelected
                              ? 'border-emerald-500/40 bg-emerald-500/10'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-rose-500/60'
                          }`}
                        >
                          <span
                            className={`w-9 h-5 rounded border ${style.bg} ${style.text} ${style.border} text-[9px] font-mono font-bold flex items-center justify-center shrink-0 mt-0.5`}
                          >
                            {TYPE_SHORT[mv.type]}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {mv.name}
                              </span>
                              <span className="text-[10px] font-medium text-slate-400 shrink-0">
                                {alreadySelected ? 'Added' : item.tag}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {item.reason}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {showDetails && (
            <div className="mt-2.5 space-y-3 rounded-lg bg-white/80 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/70 p-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <label className="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Level</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    disabled={game.usesChampionsSP}
                    value={game.usesChampionsSP ? 50 : member.level}
                    onChange={e =>
                      onChange({
                        ...member,
                        level: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                      })
                    }
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 disabled:opacity-50"
                  />
                </label>

                <label className="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Nature</span>
                  <select
                    disabled={!game.hasNatures}
                    value={member.nature}
                    onChange={e => onChange({ ...member, nature: e.target.value })}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-50"
                  >
                    {db.natures.map(n => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                        {n.increasedStat
                          ? ` (+${STAT_LABELS[n.increasedStat]}/-${STAT_LABELS[n.decreasedStat!]})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </label>

                {game.hasTera && (
                  <label className="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Tera Type</span>
                    <select
                      value={member.teraType || species.types[0]}
                      onChange={e =>
                        onChange({ ...member, teraType: e.target.value as PokemonType })
                      }
                      className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {ALL_TYPES.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {/* EVs / IVs or Champions SP table */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5 text-[10px] font-semibold text-slate-400 px-1">
                  <span>Stat</span>
                  <span>{game.usesChampionsSP ? 'SP (0-32)' : 'EV (0-252)'}</span>
                  <span>{game.usesChampionsSP ? 'Mode' : 'IV (0-31)'}</span>
                  <span className="text-right">Final</span>
                </div>
                {STAT_KEYS.map(k => (
                  <div key={k} className="grid grid-cols-4 gap-1.5 items-center text-xs">
                    <span className="font-mono text-slate-600 dark:text-slate-300 pl-1">
                      {STAT_LABELS[k]}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={game.usesChampionsSP ? 32 : 252}
                      step={game.usesChampionsSP ? 1 : 4}
                      value={game.usesChampionsSP ? member.sp[k] : member.evs[k]}
                      onChange={e => {
                        const max = game.usesChampionsSP ? 32 : 252;
                        const val = Math.max(0, Math.min(max, Number(e.target.value) || 0));
                        onChange(
                          game.usesChampionsSP
                            ? { ...member, sp: { ...member.sp, [k]: val } }
                            : { ...member, evs: { ...member.evs, [k]: val } }
                        );
                      }}
                      className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1 text-xs font-mono tabular-nums"
                    />
                    {game.usesChampionsSP ? (
                      <span className="text-[11px] font-mono text-slate-400 text-center">Fixed</span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={31}
                        value={member.ivs[k]}
                        onChange={e => {
                          const val = Math.max(0, Math.min(31, Number(e.target.value) || 0));
                          onChange({ ...member, ivs: { ...member.ivs, [k]: val } });
                        }}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1 text-xs font-mono tabular-nums"
                      />
                    )}
                    <span className="text-right font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 pr-1">
                      {computedStats?.[k] ?? '—'}
                    </span>
                  </div>
                ))}
              </div>

              {validation && validation.issues.length > 0 && (
                <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                  {validation.issues.map((iss, idx) => (
                    <div
                      key={idx}
                      className={`flex items-start gap-1.5 text-[11px] ${
                        iss.severity === 'error'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {iss.severity === 'error' ? (
                        <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      )}
                      <span>{iss.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
