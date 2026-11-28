import React from 'react';
import { Home, RotateCcw } from 'lucide-react';

interface GameOverScreenProps {
  stats: {
    score: number;
    wave: number;
    enemiesDestroyed: number;
    accuracy: number;
  };
  onRestart: () => void;
  onMainMenu: () => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({
  stats,
  onRestart,
  onMainMenu,
}) => {
  return (
    <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-30">
      <div className="bg-gradient-to-b from-red-950/90 to-slate-950 rounded-xl p-8 border border-red-500/70 max-w-md w-full shadow-2xl">
        <div className="text-center space-y-6">
          <div className="space-y-1.5">
            <h2 className="text-4xl font-bold text-red-400 font-mono">
              CITY CORE LOST
            </h2>
            <div className="text-red-300/80 font-mono text-sm">
              Air Defense Perimeter Breached
            </div>
          </div>

          <div className="bg-black/50 rounded-lg p-4 border border-red-400/40 font-mono text-sm space-y-2 text-red-200">
            <div className="flex justify-between">
              <span className="text-slate-400">Final Score:</span>
              <span>{stats.score.toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Waves Reached:</span>
              <span>{stats.wave}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Threats Destroyed:</span>
              <span>{stats.enemiesDestroyed}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">SAM Accuracy:</span>
              <span>{stats.accuracy}%</span>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={onRestart}
              className="w-full bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white px-6 py-3 rounded-lg font-mono font-bold transition-all border border-emerald-400 flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              <span>REDEPLOY BATTERIES</span>
            </button>

            <button
              onClick={onMainMenu}
              className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-3 rounded-lg font-mono transition-all border border-slate-600 flex items-center justify-center gap-2"
            >
              <Home className="w-5 h-5" />
              <span>MAIN MENU</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
