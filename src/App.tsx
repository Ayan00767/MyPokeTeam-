import { useEffect, useState } from 'react';
import { BarChart3, Database, Layers, Moon, Sun } from 'lucide-react';
import { loadDatabase, type LoadedDatabase } from './data/dataStore';
import { GAME_MAP } from './data/games';
import { getLegalAbilitiesForGame } from './data/legality';
import { DEFAULT_IVS, ZERO_SPREAD } from './data/stats';
import type { PokemonSpecies } from './types/pokemon';
import { Stage1DataWorkbench } from './components/Stage1DataWorkbench';
import { TeamBuilder, useSavedTeams } from './components/TeamBuilder';
import { TeamReview } from './components/TeamReview';

type ActiveTab = 'data' | 'builder' | 'review';

export default function App() {
  const [dark, setDark] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('builder');
  const [db, setDb] = useState<LoadedDatabase | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { teams, activeTeamId, updateTeams } = useSavedTeams();
  const activeTeam = teams.find(t => t.id === activeTeamId) || teams[0];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  useEffect(() => {
    loadDatabase()
      .then(setDb)
      .catch(err => setError(err instanceof Error ? err.message : 'Failed to load database'));
  }, []);

  const handleSwapMember = (slotIndex: number, newSpecies: PokemonSpecies) => {
    const game = GAME_MAP[activeTeam.gameId];
    const legalAbils = getLegalAbilitiesForGame(newSpecies, activeTeam.gameId);
    const nextSlots = [...activeTeam.slots];
    nextSlots[slotIndex] = {
      slot: slotIndex + 1,
      speciesId: newSpecies.id,
      level: game.usesChampionsSP ? 50 : game.defaultLevel,
      shiny: false,
      ability: legalAbils[0] || '',
      nature: 'hardy',
      item: newSpecies.requiredItem || '',
      moves: [],
      ivs: { ...DEFAULT_IVS },
      evs: { ...ZERO_SPREAD },
      sp: { ...ZERO_SPREAD },
      teraType: newSpecies.types[0],
    };
    const nextTeams = teams.map(t =>
      t.id === activeTeam.id
        ? { ...t, slots: nextSlots, updatedAt: new Date().toISOString() }
        : t
    );
    updateTeams(nextTeams, activeTeam.id);
    setActiveTab('builder');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Top Bar: 3-zone contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <a
            href="#top"
            className="text-lg font-extrabold tracking-tight text-rose-600 dark:text-rose-500 whitespace-nowrap shrink-0"
          >
            MyPokeTeam!
          </a>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('data')}
              className={`min-h-[40px] px-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'data'
                  ? 'text-slate-900 dark:text-white font-semibold underline underline-offset-8 decoration-rose-500 decoration-2'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              1. Data &amp; Legality
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('builder')}
              className={`min-h-[40px] px-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'builder'
                  ? 'text-slate-900 dark:text-white font-semibold underline underline-offset-8 decoration-rose-500 decoration-2'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              2. Team Builder
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('review')}
              className={`min-h-[40px] px-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'review'
                  ? 'text-slate-900 dark:text-white font-semibold underline underline-offset-8 decoration-rose-500 decoration-2'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              3. Review
            </button>
            <span className="text-slate-400 dark:text-slate-600 whitespace-nowrap shrink-0">
              4. PvE Mode
            </span>
            <span className="text-slate-400 dark:text-slate-600 whitespace-nowrap shrink-0">
              5. PvP Champions
            </span>
          </nav>

          <button
            type="button"
            onClick={() => setDark(d => !d)}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span className="hidden sm:inline">{dark ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        {/* Mobile Compact Stage Switcher */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800/70 px-3 py-1.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'builder'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Builder
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'review'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Review
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('data')}
            className={`flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'data'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Data
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {error && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-600 dark:text-rose-300">
            {error}
          </div>
        )}

        {!db && !error && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-8 text-center text-sm text-slate-500">
            Loading verified Pokédex, moves, abilities, items, and game legality datasets...
          </div>
        )}

        {db && activeTab === 'data' && <Stage1DataWorkbench db={db} />}
        {db && activeTab === 'builder' && (
          <TeamBuilder
            db={db}
            teams={teams}
            activeTeamId={activeTeamId}
            onUpdateTeams={updateTeams}
            onOpenReview={() => setActiveTab('review')}
          />
        )}
        {db && activeTab === 'review' && (
          <TeamReview
            db={db}
            teamName={activeTeam.name}
            gameId={activeTeam.gameId}
            slots={activeTeam.slots}
            onBackToBuilder={() => setActiveTab('builder')}
            onSwapMember={handleSwapMember}
          />
        )}
      </main>

      {/* Required Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Unofficial fan project, not affiliated with Nintendo or The Pokémon Company.
      </footer>
    </div>
  );
}
