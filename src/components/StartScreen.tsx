import React from 'react';
import {
  Car,
  Cloud,
  CloudLightning,
  CloudRain,
  Moon,
  Plane,
  Play,
  Radar,
  Shield,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  DifficultyLevel,
  TimeOfDayPreset,
  WeatherPreset,
} from '../game/sim/types';

interface StartScreenProps {
  difficulty: DifficultyLevel;
  timeOfDay: TimeOfDayPreset;
  weather: WeatherPreset;
  onSelectDifficulty: (d: DifficultyLevel) => void;
  onSelectTimeOfDay: (t: TimeOfDayPreset) => void;
  onSelectWeather: (w: WeatherPreset) => void;
  onStart: () => void;
}

const TIME_OPTIONS: { id: TimeOfDayPreset; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'morning', label: 'Morning', icon: Sunrise },
  { id: 'daylight', label: 'Day', icon: Sun },
  { id: 'golden-hour', label: 'Golden Hour', icon: Sunset },
  { id: 'night', label: 'Night', icon: Moon },
];

const WEATHER_OPTIONS: { id: WeatherPreset; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'clear', label: 'Clear', icon: Sun },
  { id: 'fog', label: 'Fog', icon: Cloud },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'storm', label: 'Storm', icon: CloudLightning },
];

const DIFFICULTY_OPTIONS: DifficultyLevel[] = ['easy', 'medium', 'hard'];

export const StartScreen: React.FC<StartScreenProps> = ({
  difficulty,
  timeOfDay,
  weather,
  onSelectDifficulty,
  onSelectTimeOfDay,
  onSelectWeather,
  onStart,
}) => {
  const diffCfg = DIFFICULTY_CONFIGS[difficulty];

  return (
    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="text-center space-y-5 max-w-3xl w-full bg-slate-950/92 border border-emerald-500/45 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-xs tracking-widest">
            <Shield className="w-3.5 h-3.5" />
            INTEGRATED AIR DEFENSE COMMAND
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-emerald-300 to-sky-400 font-mono tracking-tight">
            SKYSHIELD 3D
          </h1>
          <p className="text-slate-300 font-mono text-xs sm:text-sm">
            10x Metropolis Defense · CAP Fighter Jets · Rooftop Snipers · Mobile SAM Relocation
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-left font-mono text-xs">
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-2 text-sky-400 font-bold">
              <Car className="w-4 h-4" />
              JEEP & SAM RELOCATION
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Drive the Tactical Jeep [F] to SAM pads, swap seats with waiting site operators [E], or relocate TEL launchers [G].
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Radar className="w-4 h-4" />
              FIRE-CONTROL CONSOLE
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Autonomous SAM crews lock & engage threats while you inspect contacts, run IFF [I], FCR Lock [L], and Fire [Space].
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3 space-y-1">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <Plane className="w-4 h-4" />
              COMBINED ARMS DEFENSE
            </div>
            <p className="text-slate-400 leading-relaxed text-[11px]">
              Friendly CAP fighter jets intercept raiders while rooftop snipers & outer infantry hold the perimeter outside the city.
            </p>
          </div>
        </div>

        {/* Difficulty Selector */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-3.5 text-left font-mono space-y-2">
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-400">MISSION DIFFICULTY</span>
            <span className="text-emerald-300">{diffCfg.description}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {DIFFICULTY_OPTIONS.map((d) => {
              const cfg = DIFFICULTY_CONFIGS[d];
              const active = difficulty === d;
              const activeColors =
                d === 'easy'
                  ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                  : d === 'medium'
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-red-600 border-red-400 text-white';
              return (
                <button
                  key={d}
                  onClick={() => onSelectDifficulty(d)}
                  className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                    active
                      ? activeColors
                      : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {cfg.label} ({cfg.maxWaves} WAVES)
                </button>
              );
            })}
          </div>
        </div>

        {/* Time & Weather Pre-Mission Selection */}
        <div className="grid sm:grid-cols-2 gap-3 text-left font-mono text-xs bg-slate-900/75 border border-slate-800 rounded-xl p-3.5">
          <div className="space-y-1.5">
            <div className="text-slate-400 text-[11px]">TIME OF DAY</div>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_OPTIONS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelectTimeOfDay(t.id)}
                    className={`py-2 px-1 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                      timeOfDay === t.id
                        ? 'bg-amber-500 border-amber-300 text-slate-950 font-bold'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-slate-400 text-[11px]">WEATHER CONDITION</div>
            <div className="grid grid-cols-4 gap-1.5">
              {WEATHER_OPTIONS.map((w) => {
                const Icon = w.icon;
                return (
                  <button
                    key={w.id}
                    onClick={() => onSelectWeather(w.id)}
                    className={`py-2 px-1 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                      weather === w.id
                        ? 'bg-sky-500 border-sky-300 text-slate-950 font-bold'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{w.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <button
            onClick={onStart}
            className="inline-flex items-center gap-3 bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white px-9 py-3.5 rounded-xl font-mono text-base sm:text-lg font-bold transition-all duration-200 hover:scale-105 border border-emerald-300/60 shadow-xl"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>DEPLOY AIR DEFENSE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
