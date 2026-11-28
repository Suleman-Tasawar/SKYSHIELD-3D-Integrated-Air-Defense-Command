import React, { useState } from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Radar,
  ScanSearch,
  ShieldAlert,
  Zap,
} from 'lucide-react';
import { BatterySummary, HudSnapshot } from '../game/sim/types';

interface SamComputerScreenProps {
  snapshot: HudSnapshot;
  mannedBattery: BatterySummary;
  isPaused: boolean;
  onSelectContact: (id: string | null) => void;
  onIdentify: () => void;
  onLockSelected: () => void;
  onDropLock: () => void;
  onFireSam: () => void;
  onExitConsole: () => void;
}

const THREAT_SHORT: Record<string, string> = {
  fighter: 'FTR',
  bomber: 'BMB',
  stealth: 'STL',
  drone: 'DRN',
  cruise_missile: 'MSL',
};

const THREAT_FULL: Record<string, string> = {
  fighter: 'STRIKE FIGHTER',
  bomber: 'HEAVY BOMBER',
  stealth: 'STEALTH WING',
  drone: 'ATTACK DRONE',
  cruise_missile: 'CRUISE MISSILE',
};

export const SamComputerScreen: React.FC<SamComputerScreenProps> = ({
  snapshot,
  mannedBattery,
  isPaused,
  onSelectContact,
  onIdentify,
  onLockSelected,
  onDropLock,
  onFireSam,
  onExitConsole,
}) => {
  const [showOpticsPip, setShowOpticsPip] = useState(true);

  const selected = snapshot.selectedContact;
  const locked = snapshot.lockedThreat;
  const isLocked = snapshot.lockState === 'locked';
  const isAcquiring = snapshot.lockState === 'acquiring';

  return (
    <div className="absolute inset-0 pointer-events-auto flex flex-col justify-between p-4 bg-slate-950/88 backdrop-blur-[2px] text-emerald-300 font-mono">
      {/* Top Bezel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/95 border border-emerald-500/50 rounded-xl px-4 py-2.5 shadow-lg">
        <div className="flex items-center gap-3">
          <Radar className="w-5 h-5 text-emerald-400 animate-pulse" />
          <div>
            <div className="text-xs font-bold tracking-widest text-emerald-300">
              SAM-{mannedBattery.name} FIRE-CONTROL COMPUTER // AN/MPQ-65 TERMINAL
            </div>
            <div className="text-[11px] text-slate-400">
              AZM {String(mannedBattery.turretYawDeg).padStart(3, '0')}° · ELV{' '}
              {mannedBattery.turretPitchDeg}° · RESERVE SAM: {snapshot.reserveMissiles} · CITY HP:{' '}
              <span className={snapshot.health < 40 ? 'text-red-400 font-bold' : 'text-emerald-300'}>
                {snapshot.health}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowOpticsPip((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs text-sky-300 flex items-center gap-1.5"
          >
            {showOpticsPip ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showOpticsPip ? 'HIDE 3D OPTICS' : 'SHOW 3D OPTICS'}</span>
          </button>

          <button
            onClick={onExitConsole}
            className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>STAND UP & SWAP SEAT [E]</span>
          </button>
        </div>
      </div>

      {/* Main Computer Grid */}
      <div className="flex-1 grid lg:grid-cols-12 gap-4 my-3 min-h-0">
        {/* Left: Giant PPI Search & Track Radar Scope */}
        <div className="lg:col-span-5 bg-slate-900/95 border-2 border-emerald-500/60 rounded-xl p-4 flex flex-col items-center justify-between shadow-2xl">
          <div className="w-full flex justify-between items-center text-xs text-emerald-400">
            <span>PPI SEARCH & TRACK SCOPE</span>
            <span>RANGE: {snapshot.radarRange}m</span>
          </div>

          <div className="relative w-72 h-72 sm:w-88 sm:h-88 md:w-96 md:h-96 rounded-full bg-emerald-950/60 border-2 border-emerald-500/70 overflow-hidden shadow-[inset_0_0_50px_rgba(16,185,129,0.2)] my-2">
            {/* Concentric Range Rings */}
            <div className="absolute inset-[12.5%] border border-emerald-500/25 rounded-full" />
            <div className="absolute inset-[25%] border border-emerald-500/30 rounded-full" />
            <div className="absolute inset-[37.5%] border border-emerald-500/25 rounded-full" />
            <div className="absolute top-1/2 left-0 right-0 h-px bg-emerald-500/30" />
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-emerald-500/30" />

            {/* Compass Ticks */}
            <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] text-emerald-300/80">000° N</span>
            <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] text-emerald-300/80">180° S</span>
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-emerald-300/80">090° E</span>
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-emerald-300/80">270° W</span>

            {/* Center SAM Site marker */}
            <div className="absolute top-1/2 left-1/2 w-2.5 h-2.5 bg-emerald-400 rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_8px_#34d399]" />

            {/* Rotating Sweep Beam */}
            <div
              className="absolute top-1/2 left-1/2 h-0.5 bg-gradient-to-r from-emerald-400 to-transparent origin-left animate-spin"
              style={{ width: '50%', animationDuration: '3.2s' }}
            />

            {/* Radar Contacts */}
            {snapshot.radarContacts.map((c) => {
              const label = c.isIdentified && c.type ? THREAT_SHORT[c.type] : 'UNK';
              const blipColor = c.isLocked
                ? 'bg-red-500 border-red-200 text-red-200'
                : c.isAcquiring
                  ? 'bg-amber-400 border-amber-100 text-amber-100 animate-pulse'
                  : c.isSelected
                    ? 'bg-sky-400 border-white text-sky-200'
                    : c.isIdentified
                      ? 'bg-emerald-400 border-emerald-100 text-emerald-200'
                      : 'bg-amber-300/80 border-amber-200 text-amber-200';

              return (
                <button
                  key={c.id}
                  onClick={() => onSelectContact(c.id)}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group"
                  style={{
                    left: `${50 + c.x * 46}%`,
                    top: `${50 - c.y * 46}%`,
                  }}
                >
                  <div
                    className={`w-3.5 h-3.5 rounded-sm border transition-transform group-hover:scale-125 ${
                      c.isSelected || c.isLocked ? 'ring-2 ring-white scale-125' : ''
                    } ${blipColor}`}
                  />
                  <span className="absolute left-4 -top-1 text-[9px] whitespace-nowrap bg-slate-950/80 px-1 rounded">
                    {c.trackCode}·{label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="w-full flex justify-between text-[11px] text-slate-400">
            <span>CLICK ANY ECHO TO SELECT</span>
            <span>TRACKS: {snapshot.radarContacts.length}</span>
          </div>
        </div>

        {/* Center: Track Table + 4-Step Fire-Control Sequence */}
        <div className="lg:col-span-4 bg-slate-900/95 border border-emerald-500/40 rounded-xl p-4 flex flex-col justify-between gap-3 shadow-xl min-h-0">
          {/* Detected Tracks Table */}
          <div className="flex-1 min-h-[140px] flex flex-col">
            <div className="text-xs font-bold text-emerald-400 mb-2 flex justify-between">
              <span>RADAR TRACK DIRECTORY</span>
              <span className="text-slate-400">IFF / CLASS</span>
            </div>
            <div className="flex-1 overflow-y-auto border border-slate-800 rounded-lg bg-slate-950/70 divide-y divide-slate-800/70">
              {snapshot.radarContacts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  SCANNING AIRSPACE... NO ACTIVE RADAR ECHOES
                </div>
              ) : (
                snapshot.radarContacts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onSelectContact(c.id)}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors ${
                      c.isSelected
                        ? 'bg-emerald-950/80 text-white'
                        : 'hover:bg-slate-800/70 text-slate-300'
                    }`}
                  >
                    <div>
                      <span className="font-bold text-emerald-300">{c.trackCode}</span>{' '}
                      <span className={c.isIdentified ? 'text-sky-300' : 'text-amber-300'}>
                        {c.isIdentified && c.type ? THREAT_FULL[c.type] : 'UNIDENTIFIED'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {c.distance}m · {String(c.bearingDeg).padStart(3, '0')}°
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* 4-Step Fire Control Workflow */}
          <div className="bg-slate-950/85 border border-slate-800 rounded-lg p-3.5 space-y-3">
            <div className="text-[11px] font-bold text-sky-300 tracking-wider">
              FIRE-CONTROL SEQUENCE
            </div>

            {selected ? (
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">SELECTED:</span>
                  <span className="font-bold text-white">
                    {selected.trackCode} ·{' '}
                    {selected.isIdentified && selected.type
                      ? THREAT_FULL[selected.type]
                      : 'UNIDENTIFIED ECHO'}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>BRG {String(selected.bearingDeg).padStart(3, '0')}° · RNG {selected.distance}m</span>
                  <span>ALT {selected.altitude}m · SPD {selected.speed}m/s</span>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                1. Click an echo on the PPI Radar Scope or Track Directory.
              </div>
            )}

            {/* Step 2: Identify */}
            {snapshot.identifyState === 'identifying' && (
              <div className="space-y-1">
                <div className="text-[10px] text-amber-300">
                  IFF / DOPPLER SIGNATURE ANALYSIS... {Math.round(snapshot.identifyProgress * 100)}%
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(snapshot.identifyProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Step 3: Lock Acquisition */}
            {isAcquiring && (
              <div className="space-y-1">
                <div className="text-[10px] text-orange-300">
                  RADAR TRACK ACQUISITION... {Math.round(snapshot.lockProgress * 100)}%
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden">
                  <div
                    className="h-full bg-orange-400"
                    style={{ width: `${Math.round(snapshot.lockProgress * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {isLocked && locked && (
              <div className="bg-red-950/60 border border-red-500/60 rounded p-2 text-[11px] text-red-200 flex justify-between items-center">
                <span className="font-bold">● SOLID LOCK: {locked.trackCode}</span>
                <span>
                  CLS {locked.closingSpeed}m/s · {locked.inEnvelope ? 'IN ENVELOPE' : 'OUT OF RNG'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onIdentify}
                disabled={!selected || selected.isIdentified || isPaused}
                className="py-2 rounded-lg bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>{selected?.isIdentified ? 'IDENTIFIED' : 'IDENTIFY [I]'}</span>
              </button>

              <button
                onClick={onLockSelected}
                disabled={!selected || isLocked || isPaused}
                className="py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isLocked ? 'LOCKED' : isAcquiring ? 'LOCKING...' : 'LOCK [L]'}</span>
              </button>
            </div>

            {/* Tube Status Row */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {mannedBattery.tubes.map((t, idx) => (
                <div
                  key={idx}
                  className={`rounded px-2 py-1 text-center border text-[10px] ${
                    t === 'ready'
                      ? 'bg-emerald-950/80 border-emerald-400/70 text-emerald-300'
                      : t === 'reloading'
                        ? 'bg-amber-950/60 border-amber-400/60 text-amber-300 animate-pulse'
                        : 'bg-slate-900 border-slate-700 text-slate-500'
                  }`}
                >
                  T{idx + 1}: {t === 'ready' ? 'ARM' : t === 'reloading' ? 'LOAD' : 'EMP'}
                </div>
              ))}
            </div>

            {/* Step 4: Fire */}
            <div className="flex gap-2">
              <button
                onClick={onFireSam}
                disabled={!locked || mannedBattery.readyTubes === 0 || isPaused}
                className="flex-1 py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {isAcquiring ? 'QUEUE FIRE [SPACE]' : 'FIRE INTERCEPTOR [SPACE]'}
                </span>
              </button>
              <button
                onClick={onDropLock}
                disabled={!locked}
                className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs"
              >
                DROP [R]
              </button>
            </div>
          </div>
        </div>

        {/* Right: Optional 3D Optical / Missile Feed Cutout + System Status */}
        <div className="lg:col-span-3 flex flex-col gap-3">
          {showOpticsPip ? (
            <div className="flex-1 min-h-[200px] rounded-xl border-2 border-emerald-500/60 relative overflow-hidden bg-transparent shadow-inner">
              {/* Transparent cutout lets the live Three.js launcher camera shine straight through! */}
              <div className="absolute top-2 left-2 bg-slate-950/80 px-2 py-0.5 rounded text-[10px] text-emerald-300 flex items-center gap-1">
                <Crosshair className="w-3 h-3" />
                OPTICAL LAUNCHER FEED
              </div>
              <div className="absolute bottom-2 right-2 bg-slate-950/80 px-2 py-0.5 rounded text-[10px] text-slate-300">
                DRAG TO PAN OPTICS
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-[200px] rounded-xl border border-slate-800 bg-slate-950/90 flex items-center justify-center text-xs text-slate-500">
              OPTICAL FEED STANDBY
            </div>
          )}

          <div className="bg-slate-900/95 border border-slate-700 rounded-xl p-3 text-[11px] space-y-1.5 text-slate-300">
            <div className="font-bold text-amber-300 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              PERIMETER STATUS
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Ground Army:</span>
              <span>
                {snapshot.groundBattle.friendlyCount} vs{' '}
                <span className="text-rose-400">{snapshot.groundBattle.hostileCount}</span>
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Kills / Acc:</span>
              <span>{snapshot.enemiesDestroyed} · {snapshot.accuracy}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Wave Progress:</span>
              <span>{snapshot.activeThreatsCount} active</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bezel Hint */}
      <div className="text-center text-[11px] text-slate-400">
        WORKFLOW: CLICK ECHO ON PPI RADAR → IDENTIFY [I] → LOCK [L] → FIRE INTERCEPTOR [SPACE] · EXIT CONSOLE [E]
      </div>
    </div>
  );
};
