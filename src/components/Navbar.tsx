import React from 'react';
import { Gavel, Award, Users, Swords, BookOpen, Cloud } from 'lucide-react';
import { ShinyDiamondIcon } from './brand/DiamondMark';

interface NavbarProps {
  currentView: 'dashboard' | 'pairings' | 'standings' | 'teams' | 'spar' | 'guide' | 'ballot-mobile';
  onSelectView: (view: 'dashboard' | 'pairings' | 'standings' | 'teams' | 'spar' | 'guide' | 'ballot-mobile') => void;
  tournamentName: string;
}

export const Navbar: React.FC<NavbarProps> = ({ currentView, onSelectView }) => {
  return (
    <header className="border-b border-zinc-800/90 bg-[#0d0f14]/95 backdrop-blur sticky top-0 z-50">
      <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-orange-500 to-transparent opacity-80" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark with Shiny Diamond */}
        <button
          onClick={() => onSelectView('dashboard')}
          className="flex items-center gap-2.5 text-left group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-lg pr-1"
        >
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-zinc-700/80 via-zinc-900 to-orange-950/70 border border-zinc-400/40 flex items-center justify-center shadow-[0_0_16px_-4px_rgba(249,115,22,0.5)] group-hover:border-orange-400/70 transition-colors">
            <ShinyDiamondIcon size={24} />
          </div>
          <div>
            <span className="text-lg font-extrabold tracking-tight block leading-none whitespace-nowrap">
              <span className="text-silver-chrome">Tabby</span>
              <span className="text-orange-500">Spar</span>
            </span>
          </div>
        </button>

        {/* Zone 2: Navigation Links (single-line, whitespace-nowrap) */}
        <nav className="hidden lg:flex items-center gap-1">
          <button
            onClick={() => onSelectView('dashboard')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'dashboard'
                ? 'bg-zinc-800/90 text-white border border-zinc-500/50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Tournament Tab
          </button>

          <button
            onClick={() => onSelectView('pairings')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'pairings'
                ? 'bg-zinc-800/90 text-white border border-zinc-500/50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            Rounds & Pairings
          </button>

          <button
            onClick={() => onSelectView('standings')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'standings'
                ? 'bg-zinc-800/90 text-white border border-zinc-500/50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Standings & Tabs
          </button>

          <button
            onClick={() => onSelectView('teams')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'teams'
                ? 'bg-zinc-800/90 text-white border border-zinc-500/50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Teams & Judges
          </button>

          <button
            onClick={() => onSelectView('ballot-mobile')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'ballot-mobile'
                ? 'bg-zinc-800 text-zinc-100 border border-zinc-400/60'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/50'
            }`}
            title="Adjudicator mobile ballot portal with PIN check-in"
          >
            <Cloud className="w-3.5 h-3.5 text-zinc-300" />
            Live Ballot
          </button>

          <button
            onClick={() => onSelectView('spar')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'spar'
                ? 'bg-orange-500/20 text-orange-300 border border-orange-500/60'
                : 'text-orange-400 hover:text-orange-300 hover:bg-orange-950/40'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Spar Zone
          </button>

          <button
            onClick={() => onSelectView('guide')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
              currentView === 'guide'
                ? 'bg-zinc-800/90 text-white border border-zinc-500/50'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/50'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            Azure Guide
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onSelectView('spar')}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-600 to-orange-500 hover:from-orange-500 hover:to-orange-400 border border-zinc-200/25 rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-[0_0_20px_-6px_rgba(249,115,22,0.75)]"
          >
            <Swords className="w-3.5 h-3.5" />
            Start Spar
          </button>
        </div>
      </div>

      {/* Mobile nav subbar */}
      <div className="lg:hidden flex items-center gap-1 px-4 py-2 bg-[#0d0f14] border-t border-zinc-800 overflow-x-auto">
        <button
          onClick={() => onSelectView('dashboard')}
          className={`px-2.5 py-1 text-xs rounded whitespace-nowrap shrink-0 ${currentView === 'dashboard' ? 'bg-zinc-800 text-white border border-zinc-600/60' : 'text-zinc-400'}`}
        >
          Tab
        </button>
        <button
          onClick={() => onSelectView('pairings')}
          className={`px-2.5 py-1 text-xs rounded whitespace-nowrap shrink-0 ${currentView === 'pairings' ? 'bg-zinc-800 text-white border border-zinc-600/60' : 'text-zinc-400'}`}
        >
          Pairings
        </button>
        <button
          onClick={() => onSelectView('standings')}
          className={`px-2.5 py-1 text-xs rounded whitespace-nowrap shrink-0 ${currentView === 'standings' ? 'bg-zinc-800 text-white border border-zinc-600/60' : 'text-zinc-400'}`}
        >
          Standings
        </button>
        <button
          onClick={() => onSelectView('spar')}
          className={`px-2.5 py-1 text-xs font-semibold rounded whitespace-nowrap shrink-0 ${currentView === 'spar' ? 'bg-orange-500 text-white' : 'text-orange-400'}`}
        >
          Spar Zone
        </button>
        <button
          onClick={() => onSelectView('guide')}
          className={`px-2.5 py-1 text-xs rounded whitespace-nowrap shrink-0 ${currentView === 'guide' ? 'bg-zinc-800 text-white border border-zinc-600/60' : 'text-zinc-400'}`}
        >
          Azure Guide
        </button>
      </div>
    </header>
  );
};
