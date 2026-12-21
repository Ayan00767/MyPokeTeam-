import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  FileText,
  Info,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  generateAutoBuildTeam,
  type AutoBuildMode,
  type AutoBuildPickExplanation,
} from '../data/autoBuilder';
import { getLearnsetForGame, toId, type LoadedDatabase } from '../data/dataStore';
import { GAMES, GAME_MAP } from '../data/games';
import { getLegalAbilitiesForGame, stripIllegalMoves } from '../data/legality';
import { exportTeamToShowdown, importTeamFromShowdown } from '../data/showdownFormat';
import { DEFAULT_IVS, ZERO_SPREAD } from '../data/stats';
import { analyzeTeam } from '../data/teamAnalysis';
import { TypeBadge } from './TypeBadge';
import type {
  GameId,
  LearnedMoveEntry,
  PokemonSpecies,
  PokemonType,
  TeamMemberConfig,
} from '../types/pokemon';
import {
  AutoBuildModal,
  ItemPickerModal,
  MovePickerModal,
  PokemonPickerModal,
  ShowdownModal,
} from './TeamModals';
import { TeamSlotCard } from './TeamSlotCard';

export interface SavedTeam {
  id: string;
  name: string;
  gameId: GameId;
  slots: (TeamMemberConfig | null)[];
  updatedAt: string;
}

const LS_TEAMS_KEY = 'mypoketeam_saved_teams_v1';
const LS_ACTIVE_TEAM_KEY = 'mypoketeam_active_team_v1';

function createEmptyTeam(name = 'My Dream Team', gameId: GameId = 'sv'): SavedTeam {
  return {
    id: `team_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    gameId,
    slots: [null, null, null, null, null, null],
    updatedAt: new Date().toISOString(),
  };
}

interface TeamBuilderProps {
  db: LoadedDatabase;
  teams: SavedTeam[];
  activeTeamId: string;
  onUpdateTeams: (teams: SavedTeam[], activeId: string) => void;
  onOpenReview: () => void;
}

export function useSavedTeams() {
  const [teams, setTeams] = useState<SavedTeam[]>(() => {
    try {
      const raw = localStorage.getItem(LS_TEAMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedTeam[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [createEmptyTeam('Kanto Dream Team', 'xy')];
  });

  const [activeTeamId, setActiveTeamId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LS_ACTIVE_TEAM_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return '';
  });

  const resolvedActiveId = teams.some(t => t.id === activeTeamId)
    ? activeTeamId
    : teams[0].id;

  const updateTeams = (nextTeams: SavedTeam[], nextActiveId: string) => {
    const safeTeams = nextTeams.length > 0 ? nextTeams : [createEmptyTeam()];
    const safeId = safeTeams.some(t => t.id === nextActiveId) ? nextActiveId : safeTeams[0].id;
    setTeams(safeTeams);
    setActiveTeamId(safeId);
    try {
      localStorage.setItem(LS_TEAMS_KEY, JSON.stringify(safeTeams));
      localStorage.setItem(LS_ACTIVE_TEAM_KEY, safeId);
    } catch {
      // ignore quota errors
    }
  };

  return { teams, activeTeamId: resolvedActiveId, updateTeams };
}

export function TeamBuilder({
  db,
  teams,
  activeTeamId,
  onUpdateTeams,
  onOpenReview,
}: TeamBuilderProps) {
  const activeTeam = teams.find(t => t.id === activeTeamId) || teams[0];
  const game = GAME_MAP[activeTeam.gameId];

  // Learnsets per slot
  const [slotLearnsets, setSlotLearnsets] = useState<Record<number, LearnedMoveEntry[]>>({});
  const [loadingSlots, setLoadingSlots] = useState<Record<number, boolean>>({});
  const [notices, setNotices] = useState<string[]>([]);

  // Modal states
  const [pokemonPickerSlot, setPokemonPickerSlot] = useState<number | null>(null);
  const [movePickerTarget, setMovePickerTarget] = useState<{ slot: number; moveIdx: number } | null>(null);
  const [itemPickerSlot, setItemPickerSlot] = useState<number | null>(null);
  const [showAutoBuild, setShowAutoBuild] = useState(false);
  const [generatingAuto, setGeneratingAuto] = useState(false);
  const [autoExplanations, setAutoExplanations] = useState<AutoBuildPickExplanation[]>([]);
  const [showShowdown, setShowShowdown] = useState(false);

  const patchActiveTeam = (patch: Partial<SavedTeam>) => {
    const next = teams.map(t =>
      t.id === activeTeam.id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
    );
    onUpdateTeams(next, activeTeam.id);
  };

  // Load learnsets for all populated slots whenever species or game changes, and strip illegal moves automatically
  useEffect(() => {
    let cancelled = false;
    const gameId = activeTeam.gameId;
    const gameCfg = GAME_MAP[gameId];

    activeTeam.slots.forEach((member, idx) => {
      if (!member) {
        setSlotLearnsets(prev => ({ ...prev, [idx]: [] }));
        return;
      }
      const species = db.pokemonById.get(member.speciesId);
      if (!species) return;

      setLoadingSlots(prev => ({ ...prev, [idx]: true }));
      getLearnsetForGame(db, species, gameId)
        .then(res => {
          if (cancelled) return;
          setSlotLearnsets(prev => ({ ...prev, [idx]: res.moves }));

          if (gameCfg.isVerified && res.moves.length > 0 && member.moves.some(Boolean)) {
            const legalSet = new Set(res.moves.map(m => m.moveId));
            const cleaned = member.moves.map(id => (id && legalSet.has(id) ? id : ''));
            const removed = member.moves
              .filter(id => id && !legalSet.has(id))
              .map(id => db.moves[id]?.name || id);
            if (removed.length > 0) {
              setNotices(prev => [
                `Cleared illegal moves for ${species.name} in ${gameCfg.name}: ${removed.join(', ')}.`,
                ...prev.slice(0, 3),
              ]);
              const updatedSlots = [...activeTeam.slots];
              updatedSlots[idx] = { ...member, moves: cleaned };
              patchActiveTeam({ slots: updatedSlots });
            }
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingSlots(prev => ({ ...prev, [idx]: false }));
        });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTeam.id, activeTeam.gameId, activeTeam.slots.map(s => s?.speciesId || '').join(',')]);

  const handleSelectPokemon = async (slotIdx: number, species: PokemonSpecies) => {
    setPokemonPickerSlot(null);
    const legalAbils = getLegalAbilitiesForGame(species, activeTeam.gameId);
    const prev = activeTeam.slots[slotIdx];

    // Fetch legal learnset immediately to check if any existing moves stay legal
    const { moves: ls } = await getLearnsetForGame(db, species, activeTeam.gameId);
    const legalSet = new Set(ls.map(l => l.moveId));
    const keptMoves = prev ? stripIllegalMoves(prev.moves, legalSet) : [];

    if (prev && keptMoves.length < prev.moves.length) {
      setNotices(n => [
        `Cleared moves that ${species.name} cannot learn in ${game.name}.`,
        ...n.slice(0, 3),
      ]);
    }

    const nextMember: TeamMemberConfig = {
      slot: slotIdx + 1,
      speciesId: species.id,
      level: game.usesChampionsSP ? 50 : prev?.level || game.defaultLevel,
      shiny: prev?.shiny || false,
      ability: legalAbils[0] || '',
      nature: prev?.nature || 'hardy',
      item: species.requiredItem || '',
      moves: keptMoves,
      ivs: prev?.ivs || { ...DEFAULT_IVS },
      evs: prev?.evs || { ...ZERO_SPREAD },
      sp: prev?.sp || { ...ZERO_SPREAD },
      teraType: species.types[0],
    };

    const nextSlots = [...activeTeam.slots];
    nextSlots[slotIdx] = nextMember;
    patchActiveTeam({ slots: nextSlots });
  };

  const handleGameChange = (newGameId: GameId) => {
    const nextGame = GAME_MAP[newGameId];
    const nextSlots = activeTeam.slots.map(m => {
      if (!m) return null;
      const sp = db.pokemonById.get(m.speciesId);
      const legalAbils = sp ? getLegalAbilitiesForGame(sp, newGameId) : [];
      const ability = nextGame.hasAbilities
        ? legalAbils.includes(m.ability)
          ? m.ability
          : legalAbils[0] || ''
        : '';
      return {
        ...m,
        level: nextGame.usesChampionsSP ? 50 : m.level,
        ability,
        item: nextGame.hasHeldItems ? m.item : '',
      };
    });
    setNotices([]);
    patchActiveTeam({ gameId: newGameId, slots: nextSlots });
  };

  const handleAutoBuild = async (region: string, mode: AutoBuildMode) => {
    setGeneratingAuto(true);
    try {
      const targetGameId = mode === 'champions' ? 'champions' : activeTeam.gameId;
      const result = await generateAutoBuildTeam(db, targetGameId, region, mode);
      const paddedSlots: (TeamMemberConfig | null)[] = [null, null, null, null, null, null];
      result.members.forEach((m, i) => {
        if (i < 6) paddedSlots[i] = m;
      });
      setAutoExplanations(result.explanations);
      patchActiveTeam({
        gameId: targetGameId,
        slots: paddedSlots,
      });
    } finally {
      setGeneratingAuto(false);
    }
  };

  const handleImportShowdown = async (raw: string) => {
    const { members, warnings } = importTeamFromShowdown(db, raw, activeTeam.gameId);
    // Validate moves for each imported slot immediately
    const cleanedMembers = await Promise.all(
      members.map(async m => {
        if (!m) return null;
        const sp = db.pokemonById.get(m.speciesId);
        if (!sp || !game.isVerified) return m;
        const { moves: ls } = await getLearnsetForGame(db, sp, activeTeam.gameId);
        const legalSet = new Set(ls.map(l => l.moveId));
        const kept = stripIllegalMoves(m.moves, legalSet);
        if (kept.length < m.moves.length) {
          warnings.push(`${sp.name}: Removed ${m.moves.length - kept.length} illegal move(s) for ${game.name}.`);
        }
        return { ...m, moves: kept };
      })
    );
    if (warnings.length > 0) {
      setNotices(warnings.slice(0, 5));
    }
    patchActiveTeam({ slots: cleanedMembers });
    setShowShowdown(false);
  };

  const allTeamItems = useMemo(
    () => activeTeam.slots.map(m => m?.item || '').filter(Boolean),
    [activeTeam.slots]
  );

  const populatedCount = activeTeam.slots.filter(Boolean).length;

  const getOtherAttackTypes = (excludeIdx: number): Set<PokemonType> => {
    const types = new Set<PokemonType>();
    activeTeam.slots.forEach((m, i) => {
      if (!m || i === excludeIdx) return;
      m.moves.forEach(mId => {
        if (!mId) return;
        const mv = db.moves[mId];
        if (mv && mv.category !== 'Status') types.add(mv.type);
      });
    });
    return types;
  };

  const liveAnalysis = useMemo(
    () => analyzeTeam(db, activeTeam.slots, activeTeam.gameId),
    [db, activeTeam.slots, activeTeam.gameId]
  );

  return (
    <div className="space-y-5">
      {/* Header & Team Controls */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Stage 2 · Team Builder</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{populatedCount}/6 Pokémon</span>
              <span aria-hidden="true">·</span>
              <span>Saved locally</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Choose your Team.
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenReview}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <BarChart3 className="w-4 h-4" />
              Review Team
            </button>
            <button
              type="button"
              onClick={() => setShowAutoBuild(true)}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4 text-rose-500" />
              Auto-Build
            </button>
            <button
              type="button"
              onClick={() => setShowShowdown(true)}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              Showdown
            </button>
          </div>
        </div>

        {/* Team switcher + Game Version selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="lg:col-span-5 flex items-center gap-2">
            <select
              value={activeTeam.id}
              onChange={e => onUpdateTeams(teams, e.target.value)}
              aria-label="Select saved team"
              className="flex-1 min-w-0 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {teams.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.slots.filter(Boolean).length}/6)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const nt = createEmptyTeam(`Team ${teams.length + 1}`, activeTeam.gameId);
                onUpdateTeams([...teams, nt], nt.id);
              }}
              title="New Team"
              className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-rose-500"
            >
              <Plus className="w-4 h-4" />
            </button>
            {teams.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const remaining = teams.filter(t => t.id !== activeTeam.id);
                  onUpdateTeams(remaining, remaining[0].id);
                }}
                title="Delete Team"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="lg:col-span-3">
            <input
              type="text"
              value={activeTeam.name}
              onChange={e => patchActiveTeam({ name: e.target.value })}
              placeholder="Team name..."
              aria-label="Team name"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="lg:col-span-4">
            <select
              value={activeTeam.gameId}
              onChange={e => handleGameChange(e.target.value as GameId)}
              aria-label="Game version"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm font-medium text-slate-900 dark:text-slate-100"
            >
              {GAMES.map(g => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.region}){!g.isVerified ? ' [Unverified]' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!game.isVerified && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <span>{game.unverifiedReason}</span>
          </div>
        )}

        {notices.length > 0 && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-800 dark:text-sky-200">
            <div className="space-y-1">
              {notices.map((n, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  <span>{n}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setNotices([])} className="font-semibold underline shrink-0">
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Live Team Strengths & Weaknesses Summary */}
      {populatedCount > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="font-bold text-slate-900 dark:text-white text-sm">
                Team Snapshot
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                Score <strong>{liveAnalysis.score.total}</strong>/100
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                Coverage <strong>{liveAnalysis.coveredTypesCount}</strong>/18
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500 dark:text-slate-400">
                PvP: <strong className={liveAnalysis.pvp.status === 'Ready' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{liveAnalysis.pvp.status}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenReview}
              className="min-h-[36px] px-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/20 transition-colors whitespace-nowrap"
            >
              Open Full Review →
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Strengths &amp; Resistances
              </div>
              {liveAnalysis.strongResistances.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {liveAnalysis.strongResistances.slice(0, 6).map(r => (
                    <TypeBadge key={r.type} type={r.type} />
                  ))}
                </div>
              )}
              <p className="text-slate-600 dark:text-slate-300">
                {liveAnalysis.strengths[0] || 'Add more Pokémon and moves to strengthen your core.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                Weaknesses &amp; Risks
              </div>
              {liveAnalysis.sharedWeaknesses.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {liveAnalysis.sharedWeaknesses.slice(0, 6).map(r => (
                    <TypeBadge key={r.type} type={r.type} />
                  ))}
                </div>
              )}
              <p className="text-slate-600 dark:text-slate-300">
                {liveAnalysis.weaknesses[0] || 'No major shared weaknesses detected right now.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Auto-build explanations strip (if generated) */}
      {autoExplanations.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Auto-Build Team Rationale
            </h2>
            <button
              onClick={() => setAutoExplanations([])}
              className="text-xs text-slate-500 hover:text-slate-300"
            >
              Hide
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {autoExplanations.map(exp => (
              <div
                key={exp.slot}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 text-xs"
              >
                <div className="font-bold text-slate-900 dark:text-white">
                  {exp.slot}. {exp.speciesName} · <span className="text-rose-500">{exp.role}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-1">{exp.reason}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6-Slot Structured Team List (Mobile: 1 col like screenshot, Desktop: 2 cols) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {activeTeam.slots.map((member, idx) => (
          <TeamSlotCard
            key={idx}
            db={db}
            slotIndex={idx}
            member={member}
            gameId={activeTeam.gameId}
            learnset={slotLearnsets[idx] || []}
            loadingLearnset={!!loadingSlots[idx]}
            allTeamItems={allTeamItems}
            teamOtherAttackTypes={getOtherAttackTypes(idx)}
            onOpenPokemonPicker={() => setPokemonPickerSlot(idx)}
            onOpenMovePicker={moveIdx => setMovePickerTarget({ slot: idx, moveIdx })}
            onOpenItemPicker={() => setItemPickerSlot(idx)}
            onChange={updated => {
              const nextSlots = [...activeTeam.slots];
              nextSlots[idx] = updated;
              patchActiveTeam({ slots: nextSlots });
            }}
          />
        ))}
      </section>

      {/* Modals */}
      {pokemonPickerSlot !== null && (
        <PokemonPickerModal
          db={db}
          gameId={activeTeam.gameId}
          onSelect={sp => handleSelectPokemon(pokemonPickerSlot, sp)}
          onClose={() => setPokemonPickerSlot(null)}
        />
      )}

      {movePickerTarget !== null && activeTeam.slots[movePickerTarget.slot] && (
        <MovePickerModal
          species={db.pokemonById.get(activeTeam.slots[movePickerTarget.slot]!.speciesId)!}
          gameName={game.name}
          learnset={slotLearnsets[movePickerTarget.slot] || []}
          loading={!!loadingSlots[movePickerTarget.slot]}
          currentMoves={activeTeam.slots[movePickerTarget.slot]!.moves}
          abilityName={activeTeam.slots[movePickerTarget.slot]!.ability}
          teamOtherAttackTypes={getOtherAttackTypes(movePickerTarget.slot)}
          defaultSuggestMode={game.usesChampionsSP ? 'pvp' : 'pve'}
          onSelect={moveId => {
            const m = activeTeam.slots[movePickerTarget.slot]!;
            const nextMoves = [0, 1, 2, 3].map(i => m.moves[i] || '');
            // Remove duplicate if picked elsewhere
            for (let i = 0; i < 4; i++) {
              if (i !== movePickerTarget.moveIdx && nextMoves[i] === moveId) {
                nextMoves[i] = '';
              }
            }
            nextMoves[movePickerTarget.moveIdx] = moveId;
            const nextSlots = [...activeTeam.slots];
            nextSlots[movePickerTarget.slot] = { ...m, moves: nextMoves };
            patchActiveTeam({ slots: nextSlots });
            setMovePickerTarget(null);
          }}
          onClearMove={() => {
            const m = activeTeam.slots[movePickerTarget.slot]!;
            const nextMoves = [0, 1, 2, 3].map(i => (i === movePickerTarget.moveIdx ? '' : m.moves[i] || ''));
            const nextSlots = [...activeTeam.slots];
            nextSlots[movePickerTarget.slot] = { ...m, moves: nextMoves };
            patchActiveTeam({ slots: nextSlots });
            setMovePickerTarget(null);
          }}
          onClose={() => setMovePickerTarget(null)}
        />
      )}

      {itemPickerSlot !== null && activeTeam.slots[itemPickerSlot] && (
        <ItemPickerModal
          db={db}
          species={db.pokemonById.get(activeTeam.slots[itemPickerSlot]!.speciesId)!}
          gameId={activeTeam.gameId}
          onSelect={itemName => {
            const m = activeTeam.slots[itemPickerSlot]!;
            const nextSlots = [...activeTeam.slots];
            nextSlots[itemPickerSlot] = { ...m, item: itemName };
            patchActiveTeam({ slots: nextSlots });
            setItemPickerSlot(null);
          }}
          onClose={() => setItemPickerSlot(null)}
        />
      )}

      {showAutoBuild && (
        <AutoBuildModal
          gameName={game.name}
          explanations={autoExplanations}
          generating={generatingAuto}
          onGenerate={handleAutoBuild}
          onClose={() => setShowAutoBuild(false)}
        />
      )}

      {showShowdown && (
        <ShowdownModal
          initialExportText={exportTeamToShowdown(db, activeTeam.slots, activeTeam.gameId)}
          onImport={handleImportShowdown}
          onClose={() => setShowShowdown(false)}
        />
      )}
    </div>
  );
}
