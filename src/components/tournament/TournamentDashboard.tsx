import React, { useState } from 'react';
import {
  Gavel,
  Award,
  Users,
  Swords,
  Download,
  Upload,
  Plus,
  Play,
  Clock,
  Sparkles,
  ChevronRight,
  ShieldAlert,
  Database,
  Check,
} from 'lucide-react';
import { Tournament, DebateFormat } from '../../types/tournament';
import { sampleWSDCTournament } from '../../data/sampleTournaments';
import { DiamondBrandEmblem, ShinyDiamondIcon } from '../brand/DiamondMark';

interface TournamentDashboardProps {
  tournament: Tournament;
  onUpdateTournament: (updated: Tournament) => void;
  onNavigate: (view: 'pairings' | 'standings' | 'teams' | 'spar' | 'guide') => void;
  onStartPrepTimer: (minutes: number, motionText: string) => void;
}

export const TournamentDashboard: React.FC<TournamentDashboardProps> = ({
  tournament,
  onUpdateTournament,
  onNavigate,
  onStartPrepTimer,
}) => {
  const [showNewTournamentModal, setShowNewTournamentModal] = useState(false);
  const [newTournName, setNewTournName] = useState('');
  const [newTournFormat, setNewTournFormat] = useState<DebateFormat>('WSDC');
  const [newTournRounds, setNewTournRounds] = useState(5);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [cloudSyncMsg, setCloudSyncMsg] = useState('');

  const completedRounds = tournament.rounds.filter(r => r.isCompleted).length;
  const currentMotion = tournament.motions.find(m => m.roundNumber === tournament.currentRound);

  const handleSyncToCloud = async () => {
    setIsCloudSyncing(true);
    setCloudSyncMsg('');
    try {
      const res = await fetch('/api/tournaments/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tournament,
          ownerUid: 'debate-director',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCloudSyncMsg('Tournament synchronized to Cloud SQL (PostgreSQL)!');
      } else {
        setCloudSyncMsg('Failed to sync to database');
      }
    } catch (e) {
      setCloudSyncMsg('Error syncing to database');
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tournament, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `${tournament.name.replace(/\s+/g, '_')}_data.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.name && parsed.teams && parsed.rounds) {
          onUpdateTournament(parsed);
          alert('Tournament loaded successfully!');
        } else {
          alert('Invalid tournament JSON format.');
        }
      } catch (err) {
        alert('Could not parse tournament JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const handleCreateTournament = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTournName.trim()) return;

    const blank: Tournament = {
      id: `tourn-${Date.now()}`,
      name: newTournName,
      format: newTournFormat,
      currentRound: 1,
      totalRounds: newTournRounds,
      prepTimeMinutes: 15,
      teams: [],
      adjudicators: [],
      motions: [
        {
          id: 'm-1',
          roundNumber: 1,
          motionText: 'This House would establish mandatory universal basic income.',
          category: 'Economics',
          isReleased: true,
        },
      ],
      rounds: [
        {
          id: 'round-1',
          number: 1,
          name: 'Round 1: Preliminary',
          isCompleted: false,
          isSilent: false,
          pairings: [],
        },
      ],
    };

    onUpdateTournament(blank);
    setShowNewTournamentModal(false);
    setNewTournName('');
  };

  return (
    <div className="space-y-6">
      {/* Top Welcome / Tournament Overview Card */}
      <div className="bg-gradient-to-br from-[#161922] via-[#111318] to-[#19120e] border border-zinc-700/80 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <DiamondBrandEmblem className="w-20 h-20 sm:w-24 sm:h-24" />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400">
              <span className="font-semibold text-orange-400">
                {tournament.format} Debate Format
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-zinc-300">
                Round {tournament.currentRound} of {tournament.totalRounds}
              </span>
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight text-silver-chrome">
              {tournament.name}
            </h2>
            <p className="text-xs text-zinc-400 max-w-2xl leading-relaxed">
              100% free client-side debate tabulator. Generates Swiss-system power pairings, tracks speaker points, and produces WSDC / BP championship tabs with zero server cost.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 lg:max-w-md lg:justify-end">
          <button
            onClick={() => onNavigate('pairings')}
            className="px-4 py-2 text-xs font-bold text-white bg-gradient-to-r from-orange-600 to-orange-500 hover:from-orange-500 hover:to-orange-400 border border-zinc-200/20 rounded-lg flex items-center gap-1.5 transition-colors shadow-[0_0_20px_-8px_rgba(249,115,22,0.8)] whitespace-nowrap"
          >
            <Gavel className="w-3.5 h-3.5" />
            Manage Round {tournament.currentRound}
          </button>

          <button
            onClick={handleExportJSON}
            className="px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-600/70 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap"
            title="Download tournament file for backup or sharing"
          >
            <Download className="w-3.5 h-3.5 text-zinc-300" />
            Export (.json)
          </button>

          <label className="px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-600/70 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-zinc-300" />
            Import
            <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
          </label>

          <button
            onClick={() => onUpdateTournament(sampleWSDCTournament)}
            className="px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800/60 border border-zinc-700/60 rounded-lg transition-colors whitespace-nowrap"
            title="Reset to pre-loaded sample tournament"
          >
            Load Sample WSDC
          </button>

          <button
            onClick={handleSyncToCloud}
            disabled={isCloudSyncing}
            className="px-3 py-2 text-xs font-medium text-zinc-100 bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-500/50 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap"
            title="Persist tournament state to Cloud SQL PostgreSQL database"
          >
            <Database className="w-3.5 h-3.5 text-orange-400" />
            {isCloudSyncing ? 'Syncing...' : 'Sync to Cloud SQL'}
          </button>

          <button
            onClick={() => setShowNewTournamentModal(true)}
            className="px-3 py-2 text-xs font-medium text-zinc-200 bg-zinc-800/90 hover:bg-zinc-700 border border-zinc-600/70 rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-orange-400" />
            New Tournament
          </button>
        </div>
      </div>

      {cloudSyncMsg && (
        <div className="bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs px-4 py-2.5 rounded-lg flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{cloudSyncMsg}</span>
          </div>
          <button
            onClick={() => setCloudSyncMsg('')}
            className="text-zinc-300 hover:text-white text-xs underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Teams */}
        <div
          onClick={() => onNavigate('teams')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-4 hover:border-zinc-500/70 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">Registered Teams</span>
            <Users className="w-4 h-4 text-zinc-400 group-hover:text-orange-400 transition-colors" />
          </div>
          <span className="text-2xl font-mono font-bold text-silver-chrome tabular-nums">
            {tournament.teams.length}
          </span>
          <span className="text-[11px] text-zinc-400 block mt-1">
            {tournament.teams.reduce((acc, t) => acc + t.speakers.length, 0)} Debaters
          </span>
        </div>

        {/* Adjudicators */}
        <div
          onClick={() => onNavigate('teams')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-4 hover:border-zinc-500/70 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">Adjudicator Pool</span>
            <ShieldAlert className="w-4 h-4 text-zinc-400 group-hover:text-orange-400 transition-colors" />
          </div>
          <span className="text-2xl font-mono font-bold text-silver-chrome tabular-nums">
            {tournament.adjudicators.length}
          </span>
          <span className="text-[11px] text-zinc-400 block mt-1">
            {tournament.adjudicators.filter(a => a.isChair).length} Chair Accredited
          </span>
        </div>

        {/* Rounds Completed */}
        <div
          onClick={() => onNavigate('pairings')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-4 hover:border-zinc-500/70 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs font-semibold">Rounds Completed</span>
            <Clock className="w-4 h-4 text-zinc-400 group-hover:text-orange-400 transition-colors" />
          </div>
          <span className="text-2xl font-mono font-bold text-silver-chrome tabular-nums">
            {completedRounds} / {tournament.totalRounds}
          </span>
          <span className="text-[11px] text-emerald-400 block mt-1 font-mono">
            {tournament.rounds[tournament.currentRound - 1]?.isCompleted
              ? 'Round Completed'
              : 'Round in Progress'}
          </span>
        </div>

        {/* Spar Zone Gateway */}
        <div
          onClick={() => onNavigate('spar')}
          className="bg-gradient-to-br from-orange-950/60 via-[#151314] to-zinc-900 border border-orange-500/45 rounded-xl p-4 hover:border-orange-400 transition-colors cursor-pointer group"
        >
          <div className="flex items-center justify-between text-orange-300 mb-2">
            <span className="text-xs font-bold">AI Spar Zone</span>
            <ShinyDiamondIcon size={18} withGlint={false} />
          </div>
          <span className="text-sm font-bold text-white block">
            Practice &amp; Spar
          </span>
          <span className="text-[11px] text-orange-300/90 block mt-1">
            AI Opponent &amp; Judge →
          </span>
        </div>
      </div>

      {/* Current Round Motion & Quick Pairings View */}
      {currentMotion && (
        <div className="bg-[#111318] border border-zinc-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-mono uppercase tracking-wider text-orange-400 font-semibold">
              Current Round Motion · Round {tournament.currentRound} ({currentMotion.category})
            </span>
            <button
              onClick={() => onStartPrepTimer(tournament.prepTimeMinutes, currentMotion.motionText)}
              className="text-xs text-zinc-200 hover:text-orange-300 flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-orange-400" />
              Launch {tournament.prepTimeMinutes}m Prep Countdown
            </button>
          </div>
          <h3 className="text-lg font-bold text-white">"{currentMotion.motionText}"</h3>
          {currentMotion.infoSlide && (
            <p className="text-xs text-zinc-400 bg-zinc-950/70 p-3 rounded-lg border border-zinc-800">
              {currentMotion.infoSlide}
            </p>
          )}
        </div>
      )}

      {/* Quick Launch Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => onNavigate('pairings')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-5 hover:border-orange-500/40 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-lg bg-orange-950/70 border border-orange-500/40 text-orange-400 flex items-center justify-center mb-3">
              <Gavel className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Swiss Round Pairings</h4>
            <p className="text-xs text-zinc-400 mt-1">
              View chambers, assigned chairs, power-matched matchups, and submit official adjudicator ballots.
            </p>
          </div>
          <span className="text-xs text-orange-400 font-semibold flex items-center gap-1 mt-4">
            Open Pairings <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>

        <div
          onClick={() => onNavigate('standings')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-5 hover:border-zinc-500/60 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-lg bg-zinc-800 border border-zinc-500/40 text-zinc-200 flex items-center justify-center mb-3">
              <Award className="w-4 h-4" />
            </div>
            <h4 className="text-sm font-bold text-white">Championship Standings</h4>
            <p className="text-xs text-zinc-400 mt-1">
              Examine live team ranks, speaker averages, novice tabs, and motion balance win rates.
            </p>
          </div>
          <span className="text-xs text-zinc-200 font-semibold flex items-center gap-1 mt-4">
            View Tabs <ChevronRight className="w-3.5 h-3.5 text-orange-400" />
          </span>
        </div>

        <div
          onClick={() => onNavigate('guide')}
          className="bg-[#111318] border border-zinc-800 rounded-xl p-5 hover:border-orange-500/40 transition-colors cursor-pointer flex flex-col justify-between"
        >
          <div>
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-zinc-800 to-orange-950/70 border border-zinc-400/40 flex items-center justify-center mb-3">
              <ShinyDiamondIcon size={18} withGlint={false} />
            </div>
            <h4 className="text-sm font-bold text-white">Free Azure Hosting Guide</h4>
            <p className="text-xs text-zinc-400 mt-1">
              Step-by-step instructions for hosting your own free instance on Microsoft Azure Static Web Apps.
            </p>
          </div>
          <span className="text-xs text-orange-300 font-semibold flex items-center gap-1 mt-4">
            Read Guide <ChevronRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>

      {/* NEW TOURNAMENT MODAL */}
      {showNewTournamentModal && (
        <div className="fixed inset-0 z-50 bg-[#090a0d]/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#111318] border border-zinc-700/80 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-silver-chrome mb-4">Create New Debate Tournament</h3>
            <form onSubmit={handleCreateTournament} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tournament Name</label>
                <input
                  type="text"
                  required
                  value={newTournName}
                  onChange={e => setNewTournName(e.target.value)}
                  placeholder="e.g. National Schools Debate Championship 2026"
                  className="w-full bg-[#090a0d] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Debate Format</label>
                <select
                  value={newTournFormat}
                  onChange={e => setNewTournFormat(e.target.value as DebateFormat)}
                  className="w-full bg-[#090a0d] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500"
                >
                  <option value="WSDC">World Schools Debating Championship (WSDC - 3v3)</option>
                  <option value="BP">British Parliamentary (BP - 4 teams)</option>
                  <option value="AP">Asian Parliamentary (AP - 3v3)</option>
                  <option value="SPAR_1V1">1v1 Impromptu Spar</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Total Preliminary Rounds</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={newTournRounds}
                  onChange={e => setNewTournRounds(parseInt(e.target.value, 10) || 5)}
                  className="w-full bg-[#090a0d] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowNewTournamentModal(false)}
                  className="px-3 py-1.5 text-xs text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-bold text-white bg-orange-600 hover:bg-orange-500 rounded-lg transition-colors"
                >
                  Create Tournament
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
