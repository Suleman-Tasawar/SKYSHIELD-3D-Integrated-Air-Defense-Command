import React from 'react';
import {
  Car,
  Cloud,
  CloudLightning,
  CloudRain,
  Moon,
  Play,
  Radar,
  Shield,
  Sun,
  Sunrise,
  Sunset,
  Users,
} from 'lucide-react';
import { TimeOfDayPreset, WeatherPreset } from '../game/sim/types';

interface StartScreenProps {
  timeOfDay: TimeOfDayPreset;
  weather: WeatherPreset;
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

export const StartScreen: React.FC<StartScreenProps> = ({
  timeOfDay,
  weather,
  onSelectTimeOfDay,
  onSelectWeather,
  onStart,
}) => {
  return (
    <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="text-center space-y-6 max-w-3xl w-full bg-slate-950/90 border border-emerald-500/40 rounded-2xl p-8 shadow-2xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-mono text-xs tracking-widest">
            <Shield className="w-3.5 h-3.5" />
            INTEGRATED AIR DEFENSE COMMAND
          </div>
          <h1 className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-emerald-300 to-sky-400 font-mono tracking-tight">
            SKYSHIELD 3D
          </h1>
          <p className="text-slate-300 font-mono text-sm">
            Expanded City Defense · Tactical Jeep · Full-Screen SAM Radar Computer
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 text-left font-mono text-xs">
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-sky-400 font-bold">
              <Car className="w-4 h-4" />
              DRIVE TO SAM SITES
            </div>
            <p className="text-slate-400 leading-relaxed">
              Hop in the Tactical Jeep [F] and drive down highways to distant SAM sites. Swap seats with the site operator [E].
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-400 font-bold">
              <Radar className="w-4 h-4" />
              SAM RADAR COMPUTER
            </div>
            <p className="text-slate-400 leading-relaxed">
              Use the computer PPI Radar to search echoes, run IFF Identify [I], Lock target [L], and Fire SAM [Space].
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <Users className="w-4 h-4" />
              CITY & ARMY PERIMETER
            </div>
            <p className="text-slate-400 leading-relaxed">
              Protect Hospitals, Schools, and the City Core while Friendly Army squads battle advancing enemy soldiers.
            </p>
          </div>
        </div>

        {/* Time & Weather Pre-Mission Selection */}
        <div className="grid sm:grid-cols-2 gap-4 text-left font-mono text-xs bg-slate-900/75 border border-slate-800 rounded-xl p-4">
          <div className="space-y-2">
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

          <div className="space-y-2">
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
            className="inline-flex items-center gap-3 bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-white px-9 py-4 rounded-xl font-mono text-lg font-bold transition-all duration-200 hover:scale-105 border border-emerald-300/60 shadow-xl"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>DEPLOY AIR DEFENSE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
