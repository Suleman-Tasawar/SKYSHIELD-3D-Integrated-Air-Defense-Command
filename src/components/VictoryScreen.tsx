import React, { useState } from 'react';
import { Award, Eye, EyeOff, Home, RotateCcw, ShieldCheck } from 'lucide-react';
import { HudSnapshot } from '../game/sim/types';

interface VictoryScreenProps {
  stats: HudSnapshot;
  onRestart: () => void;
  onMainMenu: () => void;
}

export const VictoryScreen: React.FC<VictoryScreenProps> = ({
  stats,
  onRestart,
  onMainMenu,
}) => {
  const [watchingFlyover, setWatchingFlyover] = useState(false);

  if (watchingFlyover) {
    return (
      <div className="absolute top-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-slate-950/80 border border-emerald-400/60 px-5 py-2.5 rounded-full backdrop-blur-md shadow-xl">
        <Award className="w-4 h-4 text-amber-300 animate-pulse" />
        <span className="font-mono text-xs text-emerald-300 font-bold tracking-wider">
          VICTORY FLYOVER IN PROGRESS
        </span>
        <button
          onClick={() => setWatchingFlyover(false)}
          className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-bold text-xs flex items-center gap-1"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>SHOW SUMMARY</span>
        </button>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4 z-30">
      <div className="bg-gradient-to-b from-emerald-950/92 via-slate-900/95 to-slate-950/95 rounded-2xl p-8 border-2 border-emerald-400/70 max-w-lg w-full shadow-2xl">
        <div className="text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 font-mono text-xs tracking-widest">
            <ShieldCheck className="w-4 h-4" />
            CAMPAIGN VICTORY · {stats.difficulty.toUpperCase()} MODE
          </div>

          <div className="space-y-1">
            <h2 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-emerald-300 to-sky-300 font-mono">
              SKYLINE SECURED
            </h2>
            <p className="text-emerald-200/80 font-mono text-xs">
              All {stats.maxWaves} enemy air waves repelled — friendly CAP jets executing victory flyover!
            </p>
          </div>

          <div className="bg-black/45 rounded-xl p-4 border border-emerald-400/35 font-mono text-xs space-y-2 text-slate-200">
            <div className="flex justify-between">
              <span className="text-slate-400">Final Score (incl. Integrity Bonus):</span>
              <span className="text-amber-300 font-bold">{stats.score.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">City Core Integrity:</span>
              <span className="text-emerald-300 font-bold">{stats.health}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Total Air Threats Destroyed:</span>
              <span>{stats.enemiesDestroyed}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">SAM Intercept Accuracy:</span>
              <span>{stats.accuracy}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Friendly CAP Jet Kills:</span>
              <span className="text-sky-300">{stats.jetKills}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Rooftop Sniper Eliminations:</span>
              <span className="text-emerald-300">{stats.sniperKills}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={() => setWatchingFlyover(true)}
              className="w-full bg-sky-600/80 hover:bg-sky-500 text-white px-6 py-2.5 rounded-lg font-mono text-xs font-bold transition-all border border-sky-400/60 flex items-center justify-center gap-2"
            >
              <EyeOff className="w-4 h-4" />
              <span>WATCH 3D VICTORY FLYOVER & FIREWORKS</span>
            </button>

            <button
              onClick={onRestart}
              className="w-full bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white px-6 py-3 rounded-lg font-mono font-bold transition-all border border-emerald-300 flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>PLAY AGAIN</span>
            </button>

            <button
              onClick={onMainMenu}
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2.5 rounded-lg font-mono text-xs transition-all border border-slate-600 flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />
              <span>MAIN MENU</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
