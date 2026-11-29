import React from 'react';
import {
  AlertTriangle,
  Camera,
  Car,
  Cloud,
  CloudLightning,
  CloudRain,
  Crosshair,
  Eye,
  Heart,
  Moon,
  Navigation,
  Pause,
  Plane,
  Play,
  Radar,
  Shield,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { UiOverlayState } from '../game/GameManager';
import {
  CameraViewId,
  TimeOfDayPreset,
  WeatherPreset,
} from '../game/sim/types';
import { CITY_LANDMARKS, SNIPER_NEST_SITES } from '../game/sim/terrain';
import { SamComputerScreen } from './SamComputerScreen';

interface GameUIProps {
  ui: UiOverlayState;
  onPauseToggle: () => void;
  onViewChange: (view: CameraViewId) => void;
  onSelectContact: (id: string | null) => void;
  onIdentifySelected: () => void;
  onLockSelected: () => void;
  onDropLock: () => void;
  onLaunchSam: () => void;
  onManBattery: () => void;
  onRelocateBattery: (batteryId: string, padId?: string) => void;
  onToggleVehicle: () => void;
  onSetTimeOfDay: (t: TimeOfDayPreset) => void;
  onSetWeather: (w: WeatherPreset) => void;
  onToggleAutoCycle: () => void;
  onToggleMute: () => void;
}

const VIEWS: {
  id: CameraViewId;
  label: string;
  key: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'operator', label: 'Operator', key: '1', icon: User },
  { id: 'observation', label: 'City View', key: '2', icon: Eye },
  { id: 'turret', label: 'CIWS', key: '3', icon: Crosshair },
  { id: 'control', label: 'Strategic', key: '4', icon: Radar },
  { id: 'missile', label: 'Missile', key: '5', icon: Target },
  { id: 'tactical', label: 'Tactical', key: '6', icon: Camera },
];

const TIMES: { id: TimeOfDayPreset; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'morning', label: 'Morn', icon: Sunrise },
  { id: 'daylight', label: 'Day', icon: Sun },
  { id: 'golden-hour', label: 'Dusk', icon: Sunset },
  { id: 'night', label: 'Night', icon: Moon },
];

const WEATHERS: { id: WeatherPreset; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'clear', label: 'Clear', icon: Sun },
  { id: 'fog', label: 'Fog', icon: Cloud },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'storm', label: 'Storm', icon: CloudLightning },
];

const MAP_WORLD_SCALE = 1280;

export const GameUI: React.FC<GameUIProps> = ({
  ui,
  onPauseToggle,
  onViewChange,
  onSelectContact,
  onIdentifySelected,
  onLockSelected,
  onDropLock,
  onLaunchSam,
  onManBattery,
  onRelocateBattery,
  onToggleVehicle,
  onSetTimeOfDay,
  onSetWeather,
  onToggleAutoCycle,
  onToggleMute,
}) => {
  const {
    snapshot,
    currentView,
    timeOfDay,
    weather,
    autoCycleTime,
    muted,
    bannerText,
  } = ui;
  const isPaused = snapshot.phase === 'paused';
  const mannedBattery =
    snapshot.batteries.find((b) => b.isMannedByPlayer) ?? null;

  // When seated at a SAM site in Operator view, show the hardware Fire-Control Console
  if (mannedBattery && currentView === 'operator') {
    return (
      <div className="absolute inset-0 pointer-events-none select-none">
        <SamComputerScreen
          snapshot={snapshot}
          mannedBattery={mannedBattery}
          isPaused={isPaused}
          onSelectContact={onSelectContact}
          onIdentify={onIdentifySelected}
          onLockSelected={onLockSelected}
          onDropLock={onDropLock}
          onFireSam={onLaunchSam}
          onRelocateBattery={onRelocateBattery}
          onExitConsole={onManBattery}
        />

        {isPaused && (
          <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center backdrop-blur-sm pointer-events-auto z-20">
            <div className="bg-slate-900 rounded-xl p-8 border border-amber-500/70 text-center space-y-4">
              <div className="text-3xl font-bold text-amber-400 font-mono">
                OPERATIONS PAUSED
              </div>
              <button
                onClick={onPauseToggle}
                className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold rounded-lg"
              >
                RESUME MISSION
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const healthColor =
    snapshot.health > 60
      ? 'from-emerald-500 to-green-400'
      : snapshot.health > 30
        ? 'from-amber-500 to-yellow-400'
        : 'from-red-600 to-orange-500';

  return (
    <div className="absolute inset-0 pointer-events-none select-none">
      {/* Top Left City & Combined Arms Status */}
      <div className="absolute top-4 left-4 pointer-events-auto space-y-2">
        <div className="bg-slate-950/85 rounded-lg p-3.5 border border-emerald-500/50 backdrop-blur-md shadow-lg">
          <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-1.5">
            <span>DIFFICULTY: <strong className="text-amber-300">{snapshot.difficulty.toUpperCase()}</strong></span>
            <span className="text-emerald-300 font-bold">WAVE {snapshot.wave}/{snapshot.maxWaves}</span>
          </div>

          <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-emerald-300 font-mono text-xs">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>SCORE: {snapshot.score.toLocaleString()}</span>
            </div>
            <div className="flex items-center gap-2">
              <Plane className="w-4 h-4 text-sky-400" />
              <span>CAP JETS: {snapshot.friendlyJetsCount}</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300" />
              <span>RESERVE: {snapshot.reserveMissiles}</span>
            </div>
            <div className="flex items-center gap-2 text-amber-300">
              <Shield className="w-4 h-4" />
              <span>CREDITS: ${snapshot.credits}</span>
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-800">
            <div className="flex justify-between items-center text-[11px] font-mono mb-1">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                CITY CORE INTEGRITY
              </span>
              <span className="text-white font-bold">{snapshot.health}%</span>
            </div>
            <div className="w-60 h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full bg-gradient-to-r ${healthColor} transition-all duration-300`}
                style={{ width: `${snapshot.health}%` }}
              />
            </div>
          </div>
        </div>

        {/* Outer Battlefront & Snipers Status */}
        <div className="bg-slate-950/85 rounded-lg p-2.5 border border-slate-700/80 backdrop-blur-md font-mono text-[11px] space-y-1">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-slate-300">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              FRONT: {snapshot.groundBattle.friendlyCount} vs{' '}
              <span className="text-rose-400">{snapshot.groundBattle.hostileCount}</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                snapshot.groundBattle.status === 'CONTESTED'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {snapshot.groundBattle.status}
            </span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>SNIPERS: {snapshot.snipersCount} ({snapshot.sniperKills} kills)</span>
            <span>SAM AUTO: {snapshot.batteries.filter((b) => b.npcEngaging).length} ENGAGING</span>
          </div>
        </div>

        {/* Early Warning Alert */}
        {snapshot.activeThreatsCount > 0 && (
          <div className="bg-amber-950/85 border border-amber-500/60 rounded-lg p-2 font-mono text-[11px] text-amber-200 flex items-center gap-2 animate-pulse">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {snapshot.activeThreatsCount} AIR THREAT{snapshot.activeThreatsCount > 1 ? 'S' : ''} INBOUND
            </span>
          </div>
        )}
      </div>

      {/* Top Center Camera View Bar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-2">
        <div className="bg-slate-950/85 rounded-lg p-1.5 border border-sky-500/40 backdrop-blur-md flex gap-1">
          {VIEWS.map((view) => {
            const Icon = view.icon;
            const active = currentView === view.id;
            return (
              <button
                key={view.id}
                onClick={() => onViewChange(view.id)}
                className={`px-2.5 py-1.5 rounded text-xs font-mono transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-sky-300 hover:bg-sky-900/50'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{view.label}</span>
                <span className="text-[10px] opacity-60">[{view.key}]</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={onToggleMute}
          className="bg-slate-950/85 rounded-lg p-2.5 border border-slate-600 text-slate-300 hover:text-white backdrop-blur-md"
        >
          {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>

        <button
          onClick={onPauseToggle}
          className="bg-slate-950/85 rounded-lg p-2.5 border border-amber-500/60 text-amber-400 hover:bg-amber-950/40 backdrop-blur-md"
        >
          {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
        </button>
      </div>

      {/* Top Right: Live Time of Day & Weather Controls */}
      <div className="absolute top-4 right-4 pointer-events-auto bg-slate-950/85 rounded-xl p-2.5 border border-slate-700/80 backdrop-blur-md space-y-2 font-mono text-[10px]">
        <div className="flex items-center justify-between gap-2 text-slate-400">
          <span>ENVIRONMENT</span>
          <button
            onClick={onToggleAutoCycle}
            className={`px-1.5 py-0.5 rounded ${
              autoCycleTime ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
            }`}
          >
            CYCLE {autoCycleTime ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {TIMES.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => onSetTimeOfDay(t.id)}
                className={`px-2 py-1 rounded flex flex-col items-center gap-0.5 ${
                  timeOfDay === t.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {WEATHERS.map((w) => {
            const Icon = w.icon;
            return (
              <button
                key={w.id}
                onClick={() => onSetWeather(w.id)}
                className={`px-2 py-1 rounded flex flex-col items-center gap-0.5 ${
                  weather === w.id
                    ? 'bg-sky-500 text-slate-950 font-bold'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{w.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center Action Prompts */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-auto">
        {bannerText && (
          <div className="bg-slate-950/90 border border-amber-400/70 px-5 py-2 rounded-full text-amber-300 font-mono text-xs tracking-widest shadow-lg">
            {bannerText}
          </div>
        )}

        {snapshot.operator.nearestBatteryName && (
          <div className="flex items-center gap-2">
            <button
              onClick={onManBattery}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-5 py-2 rounded-full font-mono text-xs shadow-xl animate-bounce"
            >
              PRESS [E] TO SWAP SEAT & OPERATE SAM-{snapshot.operator.nearestBatteryName}
            </button>
            <button
              onClick={() =>
                snapshot.operator.nearestBatteryId &&
                onRelocateBattery(snapshot.operator.nearestBatteryId)
              }
              className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-4 py-2 rounded-full font-mono text-xs shadow-xl flex items-center gap-1"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>RELOCATE [G]</span>
            </button>
          </div>
        )}

        {!snapshot.operator.nearestBatteryName &&
          snapshot.operator.nearVehicle &&
          !snapshot.operator.inVehicle && (
            <button
              onClick={onToggleVehicle}
              className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold px-4 py-1.5 rounded-full font-mono text-xs shadow-lg flex items-center gap-1.5"
            >
              <Car className="w-3.5 h-3.5" />
              <span>PRESS [F] TO DRIVE TACTICAL JEEP</span>
            </button>
          )}
      </div>

      {/* Bottom Left: 10x City & SAM Relocation Tactical Map */}
      <div className="absolute bottom-4 left-4 pointer-events-auto flex items-end gap-2.5">
        <div className="bg-slate-950/90 rounded-xl p-3 border border-sky-500/40 backdrop-blur-md shadow-xl">
          <div className="text-[10px] font-mono text-sky-300 mb-1.5 flex justify-between">
            <span>THEATER HIGHWAY MAP</span>
            <span>{snapshot.operator.inVehicle ? `${snapshot.vehicle.speedKmh} KM/H` : 'ON FOOT'}</span>
          </div>
          <div className="relative w-48 h-48 rounded-lg bg-slate-900 border border-slate-700 overflow-hidden">
            {/* Expanded 10x City Urban Footprint Circle (~715m of 1280m) */}
            <div
              className="absolute top-1/2 left-1/2 border border-slate-500/50 bg-slate-800/50 rounded-full -translate-x-1/2 -translate-y-1/2"
              style={{ width: '52%', height: '52%' }}
            />
            {/* Outer Battlefront Ring (~920m) */}
            <div
              className="absolute top-1/2 left-1/2 border border-dashed border-rose-500/35 rounded-full -translate-x-1/2 -translate-y-1/2"
              style={{ width: '70%', height: '70%' }}
            />

            {/* Prepared SAM Relocation Pads */}
            {snapshot.relocationPads.map((p) => {
              const lx = 50 + (p.x / MAP_WORLD_SCALE) * 45;
              const ly = 50 + (p.z / MAP_WORLD_SCALE) * 45;
              return (
                <div
                  key={p.id}
                  title={p.name}
                  className="absolute w-2 h-2 border border-amber-400/50 rounded-full -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${lx}%`, top: `${ly}%` }}
                />
              );
            })}

            {/* Rooftop Sniper Nests */}
            {SNIPER_NEST_SITES.map((s) => (
              <div
                key={s.id}
                title={s.name}
                className="absolute w-1.5 h-1.5 bg-emerald-400/75 rounded-full -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${50 + (s.x / MAP_WORLD_SCALE) * 45}%`,
                  top: `${50 + (s.z / MAP_WORLD_SCALE) * 45}%`,
                }}
              />
            ))}

            {/* Hospitals (+) & Schools (S) */}
            {CITY_LANDMARKS.map((lm) => {
              const lx = 50 + (lm.x / MAP_WORLD_SCALE) * 45;
              const ly = 50 + (lm.z / MAP_WORLD_SCALE) * 45;
              return (
                <div
                  key={lm.id}
                  title={lm.name}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 text-[7px] font-mono font-bold px-0.5 rounded ${
                    lm.kind === 'hospital'
                      ? 'bg-red-600/80 text-white'
                      : 'bg-amber-600/80 text-white'
                  }`}
                  style={{ left: `${lx}%`, top: `${ly}%` }}
                >
                  {lm.kind === 'hospital' ? '+' : 'S'}
                </div>
              );
            })}

            {/* SAM Batteries (clickable to relocate!) */}
            {snapshot.batteries.map((b) => {
              const lx = 50 + (b.position.x / MAP_WORLD_SCALE) * 45;
              const ly = 50 + (b.position.z / MAP_WORLD_SCALE) * 45;
              return (
                <button
                  key={b.id}
                  onClick={() => onRelocateBattery(b.id)}
                  title={`Click to Relocate SAM-${b.name}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center hover:scale-125 transition-transform"
                  style={{ left: `${lx}%`, top: `${ly}%` }}
                >
                  <div
                    className={`w-3 h-3 rounded-sm border ${
                      b.relocating
                        ? 'bg-amber-400 border-white animate-pulse'
                        : b.npcEngaging
                          ? 'bg-red-500 border-amber-200'
                          : b.readyTubes > 0
                            ? 'bg-emerald-500 border-emerald-200'
                            : 'bg-amber-500 border-amber-200'
                    }`}
                  />
                  <span className="text-[8px] font-mono text-emerald-300 whitespace-nowrap">
                    {b.name[0]}{b.relocating ? '→' : `(${b.readyTubes})`}
                  </span>
                </button>
              );
            })}

            {/* Tactical Jeep marker */}
            <div
              className="absolute w-2.5 h-2.5 bg-amber-400 border border-slate-950 rounded-sm -translate-x-1/2 -translate-y-1/2"
              title="Tactical Jeep"
              style={{
                left: `${50 + (snapshot.vehicle.position.x / MAP_WORLD_SCALE) * 45}%`,
                top: `${50 + (snapshot.vehicle.position.z / MAP_WORLD_SCALE) * 45}%`,
              }}
            />

            {/* Player dot */}
            <div
              className="absolute w-3 h-3 bg-sky-400 border-2 border-white rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_8px_#38bdf8]"
              style={{
                left: `${50 + (snapshot.operator.position.x / MAP_WORLD_SCALE) * 45}%`,
                top: `${50 + (snapshot.operator.position.z / MAP_WORLD_SCALE) * 45}%`,
              }}
            />
          </div>
          <div className="text-[9px] font-mono text-slate-400 mt-1 text-center">
            CLICK SAM ICON ON MAP TO RELOCATE
          </div>
        </div>

        {snapshot.operator.inVehicle && (
          <button
            onClick={onToggleVehicle}
            className="px-4 py-2.5 rounded-lg bg-slate-900/90 border border-sky-400/60 text-sky-300 font-mono text-xs flex items-center gap-2 hover:bg-slate-800"
          >
            <Car className="w-4 h-4" />
            <span>EXIT JEEP [F]</span>
          </button>
        )}
      </div>

      {/* Bottom Right Controls */}
      <div className="absolute bottom-4 right-4 pointer-events-auto">
        <div className="bg-slate-950/85 rounded-lg p-3 border border-slate-700/80 backdrop-blur-md text-slate-400 font-mono text-[11px] space-y-1">
          {snapshot.operator.inVehicle ? (
            <>
              <div>• WASD + Shift: Drive / Boost Tactical Jeep</div>
              <div>• Follow Yellow Highways to Distant SAM Pads</div>
              <div>• F: Exit Jeep · E: Swap SAM Seat · G: Relocate SAM</div>
            </>
          ) : (
            <>
              <div>• WASD + Shift: Walk / Sprint · F: Enter/Exit Jeep</div>
              <div>• E (at SAM Site): Swap Operator & Open Fire-Control</div>
              <div>• G (or Click SAM on Map): Shoot-and-Scoot Relocate</div>
            </>
          )}
        </div>
      </div>

      {isPaused && (
        <div className="absolute inset-0 bg-slate-950/65 flex items-center justify-center backdrop-blur-sm pointer-events-auto">
          <div className="bg-slate-900/95 rounded-xl p-8 border border-amber-500/70 text-center space-y-4">
            <div className="text-3xl font-bold text-amber-400 font-mono">
              OPERATIONS PAUSED
            </div>
            <button
              onClick={onPauseToggle}
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold rounded-lg transition-colors"
            >
              RESUME MISSION
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
