import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Compass,
  Shield,
  Swords,
  Trophy,
  XCircle,
} from 'lucide-react';
import type { LoadedDatabase } from '../data/dataStore';
import { GAME_MAP } from '../data/games';
import {
  analyzeTeam,
  REGION_GAME_CHOICES,
  type DefensiveTypeRow,
  type OffensiveTypeRow,
} from '../data/teamAnalysis';
import { ALL_ROLES, TYPE_SHORT } from '../data/roles';
import { TYPE_COLORS } from '../data/typeChart';
import type { GameId, PokemonSpecies, PokemonType, TeamMemberConfig } from '../types/pokemon';
import { PokemonSprite } from './PokemonSprite';
import { TypeBadge } from './TypeBadge';

type ReviewSubTab = 'overview' | 'types' | 'pve' | 'pvp';

interface TeamReviewProps {
  db: LoadedDatabase;
  teamName: string;
  gameId: GameId;
  slots: (TeamMemberConfig | null)[];
  onBackToBuilder: () => void;
  onSwapMember: (slotIndex: number, newSpecies: PokemonSpecies) => void;
}

export function TeamReview({
  db,
  teamName,
  gameId,
  slots,
  onBackToBuilder,
  onSwapMember,
}: TeamReviewProps) {
  const [subTab, setSubTab] = useState<ReviewSubTab>('overview');
  const [selectedType, setSelectedType] = useState<PokemonType | null>(null);
  const [regionGameOverrides, setRegionGameOverrides] = useState<Partial<Record<string, GameId>>>({});
  const [expandedRegion, setExpandedRegion] = useState<string | null>(GAME_MAP[gameId].region.split(' ')[0]);

  const game = GAME_MAP[gameId];
  const analysis = useMemo(
    () => analyzeTeam(db, slots, gameId, regionGameOverrides),
    [db, slots, gameId, regionGameOverrides]
  );

  const selectedDefRow: DefensiveTypeRow | undefined = selectedType
    ? analysis.defensiveChart.find(r => r.type === selectedType)
    : undefined;
  const selectedOffRow: OffensiveTypeRow | undefined = selectedType
    ? analysis.offensiveCoverage.find(r => r.type === selectedType)
    : undefined;

  if (analysis.teamSize === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-8 text-center space-y-4">
        <p className="text-base font-bold text-slate-900 dark:text-white">No Pokémon in this team yet</p>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Add Pokémon or use Auto-Build in the Team Builder to review strengths, weaknesses, type advantages, region compatibility, and PvP readiness.
        </p>
        <button
          type="button"
          onClick={onBackToBuilder}
          className="min-h-[42px] inline-flex items-center gap-2 px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Team Builder
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Review Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Team Review</span>
              <span aria-hidden="true">·</span>
              <span>{game.name}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{analysis.teamSize}/6 Pokémon</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {teamName}
            </h1>
          </div>

          <button
            type="button"
            onClick={onBackToBuilder}
            className="min-h-[40px] self-start sm:self-auto inline-flex items-center gap-2 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Edit Team
          </button>
        </div>

        {/* Team Roster Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {slots.map((m, idx) => {
            const sp = m ? db.pokemonById.get(m.speciesId) : undefined;
            if (!sp) return null;
            return (
              <div
                key={idx}
                className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 pr-3 pl-1.5 py-1 shrink-0"
              >
                <PokemonSprite
                  pokeapiId={sp.pokeapiId}
                  name={sp.name}
                  shiny={m?.shiny}
                  className="w-10 h-10"
                />
                <div className="text-xs">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {sp.name}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {sp.types.map(t => TYPE_SHORT[t]).join('/')}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Sub-navigation segmented tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview & Score', icon: Shield },
              { id: 'types', label: '18-Type Chart', icon: Swords },
              { id: 'pve', label: 'Region PvE Compatibility', icon: Compass },
              { id: 'pvp', label: 'PvP Champions', icon: Trophy },
            ] as const
          ).map(tab => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`flex-1 min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* ---------------- SUB-TAB 1: OVERVIEW & SCORE ---------------- */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* Score Breakdown */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Overall Team Score
                </p>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-5xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {analysis.score.total}
                  </span>
                  <span className="text-lg font-mono text-slate-400">/ 100</span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  Scored strictly from your team&apos;s verified defensive typing, move coverage, role diversity, speed control, and physical/special split.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div>
                  <div className="text-slate-400">Coverage</div>
                  <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {analysis.coveredTypesCount}/18
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Immunities</div>
                  <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {analysis.immunities.length}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Avg Spe</div>
                  <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {analysis.speedControl.avgBaseSpeed}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Score Breakdown</h2>
              {(
                [
                  { label: 'Defensive Typing & Immunities', value: analysis.score.defense, max: 25, color: 'bg-sky-500' },
                  { label: 'Offensive Move Coverage', value: analysis.score.offense, max: 25, color: 'bg-rose-500' },
                  { label: 'Role Diversity', value: analysis.score.roles, max: 20, color: 'bg-emerald-500' },
                  { label: 'Speed Control & Priority', value: analysis.score.speed, max: 15, color: 'bg-amber-500' },
                  { label: 'Physical / Special Balance', value: analysis.score.balance, max: 15, color: 'bg-violet-500' },
                ] as const
              ).map(item => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {item.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                      {item.value}/{item.max}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{ width: `${Math.round((item.value / item.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Strengths vs Weaknesses */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Team Strengths
              </h2>
              {analysis.strengths.length > 0 ? (
                <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {analysis.strengths.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">Add more Pokémon and moves to reveal team strengths.</p>
              )}

              {analysis.strongResistances.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Top Defensive Resistances
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.strongResistances.slice(0, 8).map(r => (
                      <button
                        key={r.type}
                        type="button"
                        onClick={() => {
                          setSelectedType(r.type);
                          setSubTab('types');
                        }}
                        className="hover:opacity-85 transition-opacity"
                      >
                        <TypeBadge type={r.type} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3">
              <h2 className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Team Weaknesses &amp; Warnings
              </h2>
              {analysis.weaknesses.length > 0 || analysis.warnings.length > 0 ? (
                <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  {[...new Set([...analysis.weaknesses, ...analysis.warnings])].map((w, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  No major shared weaknesses or structural warnings detected.
                </p>
              )}

              {analysis.sharedWeaknesses.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Shared Weakness Types (tap to inspect)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.sharedWeaknesses.map(r => (
                      <button
                        key={r.type}
                        type="button"
                        onClick={() => {
                          setSelectedType(r.type);
                          setSubTab('types');
                        }}
                        className="hover:opacity-85 transition-opacity"
                      >
                        <TypeBadge type={r.type} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Role & Attacking Split */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Roles &amp; Attacking Balance
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {ALL_ROLES.map(role => (
                <div
                  key={role}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3"
                >
                  <div className="text-slate-500 dark:text-slate-400 truncate">{role}</div>
                  <div className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                    {analysis.roles[role]}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              <span>
                Attackers: <strong className="font-mono tabular-nums">{analysis.attackSplit.physicalAttackers}</strong> Physical ·{' '}
                <strong className="font-mono tabular-nums">{analysis.attackSplit.specialAttackers}</strong> Special
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Moves: <strong className="font-mono tabular-nums">{analysis.attackSplit.physicalMoves}</strong> Physical ·{' '}
                <strong className="font-mono tabular-nums">{analysis.attackSplit.specialMoves}</strong> Special ·{' '}
                <strong className="font-mono tabular-nums">{analysis.attackSplit.statusMoves}</strong> Status
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Max Base Speed: <strong className="font-mono tabular-nums">{analysis.speedControl.maxBaseSpeed}</strong>
              </span>
            </div>
          </section>

          {/* Suggested Legal Swaps */}
          {analysis.suggestedSwaps.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Suggested Legal Swaps ({game.name})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real Pokémon legal in {game.name} computed to patch your biggest shared weaknesses and coverage gaps.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {analysis.suggestedSwaps.map(swap => (
                  <div
                    key={swap.species.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <PokemonSprite
                        pokeapiId={swap.species.pokeapiId}
                        name={swap.species.name}
                        className="w-12 h-12"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {swap.species.name}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {swap.species.types.map(t => (
                            <TypeBadge key={t} type={t} />
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5">
                          {swap.role} · {swap.reason}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSwapMember(swap.replacesSlot - 1, swap.species)}
                      className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-rose-500/60 hover:text-rose-500 transition-colors"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      Swap in for Slot {swap.replacesSlot} ({swap.replacesName})
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ---------------- SUB-TAB 2: 18-TYPE CHART ---------------- */}
      {subTab === 'types' && (
        <div className="space-y-5">
          {/* Selected Type Drilldown */}
          {selectedType && selectedDefRow && selectedOffRow && (
            <section className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <TypeBadge type={selectedType} size="md" />
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {selectedType} Matchup Details
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedType(null)}
                  className="text-xs font-semibold text-slate-500 hover:text-rose-500"
                >
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Taking {selectedType} attacks (Defensively)
                  </div>
                  <div className="space-y-1">
                    {selectedDefRow.weak4x.length > 0 && (
                      <div className="text-rose-600 dark:text-rose-400">
                        4× Weak: {selectedDefRow.weak4x.map(m => m.speciesName).join(', ')}
                      </div>
                    )}
                    {selectedDefRow.weak2x.length > 0 && (
                      <div className="text-rose-500 dark:text-rose-300">
                        2× Weak: {selectedDefRow.weak2x.map(m => m.speciesName).join(', ')}
                      </div>
                    )}
                    {selectedDefRow.resistHalf.length > 0 && (
                      <div className="text-emerald-600 dark:text-emerald-400">
                        ½× Resist: {selectedDefRow.resistHalf.map(m => `${m.speciesName}${m.abilityUsed ? ` (${m.abilityUsed})` : ''}`).join(', ')}
                      </div>
                    )}
                    {selectedDefRow.resistQuarter.length > 0 && (
                      <div className="text-emerald-700 dark:text-emerald-300">
                        ¼× Resist: {selectedDefRow.resistQuarter.map(m => m.speciesName).join(', ')}
                      </div>
                    )}
                    {selectedDefRow.immune.length > 0 && (
                      <div className="text-sky-600 dark:text-sky-400">
                        0× Immune: {selectedDefRow.immune.map(m => `${m.speciesName}${m.abilityUsed ? ` (${m.abilityUsed})` : ''}`).join(', ')}
                      </div>
                    )}
                    {selectedDefRow.neutral.length > 0 && (
                      <div className="text-slate-500 dark:text-slate-400">
                        1× Neutral: {selectedDefRow.neutral.map(m => m.speciesName).join(', ')}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-slate-500 dark:text-slate-400">
                    Hitting {selectedType} defenders (Offensively)
                  </div>
                  {selectedOffRow.superEffectiveMoves.length > 0 ? (
                    <ul className="space-y-1 text-slate-700 dark:text-slate-200">
                      {selectedOffRow.superEffectiveMoves.map((mv, i) => (
                        <li key={i}>
                          <span className="font-semibold">{mv.speciesName}</span> — {mv.moveName}{' '}
                          <span className="text-slate-500 dark:text-slate-400">
                            ({mv.moveType} · {mv.category}{mv.isStab ? ' · STAB' : ''})
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-rose-500 dark:text-rose-400">
                      No super-effective moves selected against {selectedType}.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 18-Type Defensive Table */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                18-Type Defensive Chart (Includes Abilities)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tap any row to inspect which Pokémon are weak, resistant, or immune.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Attack Type</th>
                    <th className="py-2 px-2 text-center font-semibold">4× Weak</th>
                    <th className="py-2 px-2 text-center font-semibold">2× Weak</th>
                    <th className="py-2 px-2 text-center font-semibold">½× / ¼× Resist</th>
                    <th className="py-2 px-2 text-center font-semibold">0× Immune</th>
                    <th className="py-2 pl-2 text-right font-semibold">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {analysis.defensiveChart.map(row => {
                    const resistTotal = row.resistHalf.length + row.resistQuarter.length;
                    const rowHighlight =
                      selectedType === row.type
                        ? 'bg-slate-100 dark:bg-slate-800'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40';
                    return (
                      <tr
                        key={row.type}
                        onClick={() => setSelectedType(row.type)}
                        className={`cursor-pointer transition-colors ${rowHighlight}`}
                      >
                        <td className="py-2 pr-3">
                          <TypeBadge type={row.type} />
                        </td>
                        <td className={`py-2 px-2 text-center font-mono tabular-nums ${row.weak4x.length > 0 ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-slate-400'}`}>
                          {row.weak4x.length || '—'}
                        </td>
                        <td className={`py-2 px-2 text-center font-mono tabular-nums ${row.weak2x.length > 0 ? 'font-semibold text-rose-500 dark:text-rose-300' : 'text-slate-400'}`}>
                          {row.weak2x.length || '—'}
                        </td>
                        <td className={`py-2 px-2 text-center font-mono tabular-nums ${resistTotal > 0 ? 'font-semibold text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                          {resistTotal || '—'}
                        </td>
                        <td className={`py-2 px-2 text-center font-mono tabular-nums ${row.immune.length > 0 ? 'font-semibold text-sky-600 dark:text-sky-400' : 'text-slate-400'}`}>
                          {row.immune.length || '—'}
                        </td>
                        <td
                          className={`py-2 pl-2 text-right font-mono font-bold tabular-nums ${
                            row.net >= 2
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.net <= -2
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.net > 0 ? `+${row.net}` : row.net}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 18-Type Offensive Coverage Grid */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Offensive Move Coverage ({analysis.coveredTypesCount}/18 Super-Effective)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Based strictly on your selected damaging moves. Tap any type for move details.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {analysis.offensiveCoverage.map(row => {
                const palette = TYPE_COLORS[row.type];
                return (
                  <button
                    key={row.type}
                    type="button"
                    onClick={() => setSelectedType(row.type)}
                    className={`rounded-xl border p-2.5 text-left transition-colors ${
                      row.covered
                        ? `${palette.bg} ${palette.border}`
                        : 'border-dashed border-rose-500/50 bg-rose-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-xs font-bold ${row.covered ? palette.text : 'text-rose-600 dark:text-rose-400'}`}>
                        {row.type}
                      </span>
                      <span className="font-mono text-[11px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        {row.superEffectiveMoves.length}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-1">
                      {row.covered
                        ? row.hasStabSE
                          ? 'Covered (STAB)'
                          : 'Covered'
                        : row.noNeutralHit
                        ? 'No neutral hit'
                        : 'No SE move'}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ---------------- SUB-TAB 3: REGION-WISE PVE COMPATIBILITY ---------------- */}
      {subTab === 'pve' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 text-xs text-slate-600 dark:text-slate-300">
            Checks your current team&apos;s official Pokédex legality and type matchups across every mainline region&apos;s Gyms, Island Trials/Kahunas, and Elite Four specialties. Full trainer-by-trainer teams, levels, and move lists are planned for Stage 4.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {analysis.regionReports.map(rep => {
              const versionChoices = REGION_GAME_CHOICES[rep.region] || [rep.gameId];
              const isExpanded = expandedRegion === rep.region;
              const statusTone =
                rep.compatibilityStatus === 'Ready'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : rep.compatibilityStatus === 'Partial'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-rose-600 dark:text-rose-400';

              return (
                <div
                  key={rep.region}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {rep.region}
                        </h3>
                        <span className={`text-xs font-semibold ${statusTone}`}>
                          {rep.compatibilityStatus} · {rep.legalMembers.length}/{analysis.teamSize} legal
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {rep.structureNote}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {rep.avgCompatibilityScore}%
                      </div>
                      <div className="text-[10px] text-slate-400">Compat.</div>
                    </div>
                  </div>

                  {versionChoices.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {versionChoices.map(gid => (
                        <button
                          key={gid}
                          type="button"
                          onClick={() =>
                            setRegionGameOverrides(prev => ({ ...prev, [rep.region]: gid }))
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors ${
                            rep.gameId === gid
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {GAME_MAP[gid].name}
                        </button>
                      ))}
                    </div>
                  )}

                  {rep.blockedMembers.length > 0 && (
                    <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-2.5 text-[11px] text-rose-700 dark:text-rose-300 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                        Blocked in {rep.gameName}:
                      </div>
                      <ul className="space-y-0.5 pl-5 list-disc">
                        {rep.blockedMembers.map(b => (
                          <li key={b.slot}>
                            <strong>{b.species.name}</strong> — {b.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rep.bossSpecialties.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setExpandedRegion(isExpanded ? null : rep.region)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-500"
                      >
                        <span>
                          League Type Matchups ({rep.strongCount} Strong · {rep.toughCount} Tough)
                        </span>
                        <span>{isExpanded ? 'Hide' : 'Show'}</span>
                      </button>

                      {isExpanded && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800 pt-1">
                          {rep.bossSpecialties.map((b, i) => (
                            <div key={i} className="py-2 flex items-start justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 dark:text-slate-100">
                                  {b.name} <span className="font-normal text-slate-400">· {b.role}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {b.advantages[0] || b.threats[0] || 'Neutral matchup'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {b.type !== 'Mixed' && <TypeBadge type={b.type} />}
                                <span
                                  className={`font-semibold text-[11px] ${
                                    b.rating === 'Strong'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : b.rating === 'Tough'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {b.rating}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- SUB-TAB 4: PVP CHAMPIONS COMPATIBILITY ---------------- */}
      {subTab === 'pvp' && (
        <div className="space-y-4">
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Champions Status
              </div>
              <div
                className={`text-xl font-bold ${
                  analysis.pvp.status === 'Ready'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : analysis.pvp.status === 'Needs Adjustments'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {analysis.pvp.status}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {analysis.pvp.legalMembers.length}/{analysis.teamSize} Pokémon legal in Champions
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Singles (Bring 6, Pick 3)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {analysis.pvp.singlesScore}/100
              </div>
              <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                {analysis.pvp.singlesNotes.map((n, i) => (
                  <li key={i}>• {n}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 space-y-2">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Doubles (Bring 6, Pick 4)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                {analysis.pvp.doublesScore}/100
              </div>
              <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                {analysis.pvp.doublesNotes.map((n, i) => (
                  <li key={i}>• {n}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Legality & Clause Warnings */}
          {(analysis.pvp.blockedMembers.length > 0 ||
            analysis.pvp.duplicateItems.length > 0 ||
            analysis.pvp.statPointIssues.length > 0) && (
            <section className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-2 text-xs text-rose-700 dark:text-rose-200">
              <h3 className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Pokémon Champions Rule Issues
              </h3>
              {analysis.pvp.blockedMembers.map(b => (
                <div key={b.slot}>
                  • Slot {b.slot} ({b.species.name}): {b.reason}
                </div>
              ))}
              {analysis.pvp.duplicateItems.map(d => (
                <div key={d.itemName}>
                  • Item Clause: {d.itemName} appears {d.count} times (duplicates blocked).
                </div>
              ))}
              {analysis.pvp.statPointIssues.map((iss, i) => (
                <div key={i}>
                  • Slot {iss.slot} ({iss.speciesName}): {iss.message}
                </div>
              ))}
            </section>
          )}

          {/* Level 50 Speed Tiers */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Level 50 Speed Tiers
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calculated using Pokémon Champions rules (Lv.50, fixed 31-equivalent IVs, 0–32 SP per stat, Nature, and Choice Scarf).
              </p>
            </div>
            <div className="space-y-2.5">
              {analysis.pvp.speedTiers.map(tier => {
                const maxSpe = Math.max(150, analysis.pvp.speedTiers[0]?.speedLv50 || 150);
                return (
                  <div key={tier.slot} className="flex items-center gap-3 text-xs">
                    <PokemonSprite
                      pokeapiId={tier.species.pokeapiId}
                      name={tier.species.name}
                      className="w-9 h-9"
                    />
                    <div className="w-32 sm:w-40 min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {tier.species.name}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Base {tier.baseSpeed}
                        {tier.speedBoosted ? ' · Scarf' : ''}
                      </div>
                    </div>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.min(100, Math.round((tier.speedLv50 / maxSpe) * 100))}%` }}
                      />
                    </div>
                    <div className="w-12 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {tier.speedLv50}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 text-xs text-slate-500 dark:text-slate-400">
            Usage statistics (<code className="font-mono">meta.json</code>), active regulation dates (<code className="font-mono">regulations.json</code>), and top meta threat matchups will be added in Stage 5.
          </div>
        </div>
      )}
    </div>
  );
}
