import React from 'react';
import { ArrowRight, Heart, Radar, RefreshCw, Shield, Zap } from 'lucide-react';
import { HudSnapshot, UpgradeId } from '../game/sim/types';

interface WaveShopModalProps {
  snapshot: HudSnapshot;
  getCost: (id: UpgradeId) => number;
  canBuy: (id: UpgradeId) => boolean;
  onBuy: (id: UpgradeId) => void;
  onNextWave: () => void;
}

export const WaveShopModal: React.FC<WaveShopModalProps> = ({
  snapshot,
  getCost,
  canBuy,
  onBuy,
  onNextWave,
}) => {
  const items: {
    id: UpgradeId;
    title: string;
    subtitle: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }[] = [
    {
      id: 'reload_missiles',
      title: 'Resupply +12 SAMs',
      subtitle: `Reserve: ${snapshot.reserveMissiles} · Ready: ${snapshot.readyMissiles}`,
      icon: Zap,
    },
    {
      id: 'repair_city',
      title: 'Repair City Core (+30%)',
      subtitle: `Current Integrity: ${snapshot.health}%`,
      icon: Heart,
    },
    {
      id: 'reload_speed',
      title: 'Fast Auto-Loaders',
      subtitle: 'Reduces SAM launch tube reload cycle',
      icon: RefreshCw,
      badge: `LVL ${snapshot.upgrades.reloadSpeedLevel}/3`,
    },
    {
      id: 'radar_range',
      title: 'Phased-Array Radar Boost',
      subtitle: `Range: ${snapshot.radarRange}m · Better Stealth tracking`,
      icon: Radar,
      badge: `LVL ${snapshot.upgrades.radarRangeLevel}/3`,
    },
    {
      id: 'ciws_power',
      title: 'CIWS Cooling & Range',
      subtitle: 'Faster cooling, longer flak perimeter, higher accuracy',
      icon: Shield,
      badge: `LVL ${snapshot.upgrades.ciwsPowerLevel}/3`,
    },
  ];

  return (
    <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 z-20">
      <div className="bg-slate-900 border border-emerald-500/60 rounded-xl max-w-2xl w-full p-6 shadow-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <div className="text-xs font-mono text-emerald-400 tracking-widest">
              WAVE {snapshot.wave} CLEARED
            </div>
            <h2 className="text-2xl font-bold font-mono text-white">
              TACTICAL RESUPPLY & UPGRADES
            </h2>
          </div>
          <div className="bg-amber-500/15 border border-amber-400/50 rounded-lg px-4 py-2 font-mono text-amber-300 text-lg font-bold">
            CREDITS: ${snapshot.credits}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {items.map((item) => {
            const Icon = item.icon;
            const cost = getCost(item.id);
            const affordable = canBuy(item.id);
            const maxed =
              (item.id === 'reload_speed' && snapshot.upgrades.reloadSpeedLevel >= 3) ||
              (item.id === 'radar_range' && snapshot.upgrades.radarRangeLevel >= 3) ||
              (item.id === 'ciws_power' && snapshot.upgrades.ciwsPowerLevel >= 3) ||
              (item.id === 'repair_city' && snapshot.health >= snapshot.maxHealth);

            return (
              <button
                key={item.id}
                onClick={() => onBuy(item.id)}
                disabled={!affordable}
                className={`text-left p-3.5 rounded-lg border transition-all font-mono ${
                  affordable
                    ? 'bg-slate-800/80 border-emerald-500/40 hover:border-emerald-400 hover:bg-slate-800'
                    : 'bg-slate-900/60 border-slate-800 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.title}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">
                      {item.badge}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{item.subtitle}</div>
                <div className="mt-2 text-xs font-bold text-amber-300">
                  {maxed ? 'MAXED / FULL' : `COST: $${cost}`}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <button
            onClick={onNextWave}
            className="flex items-center gap-2 px-6 py-3 rounded-lg bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white font-mono font-bold tracking-wider shadow-lg transition-transform hover:scale-[1.02]"
          >
            <span>LAUNCH WAVE {snapshot.wave + 1}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
