import React, { useState } from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Navigation,
  Power,
  Radar,
  ScanSearch,
  ShieldAlert,
  Truck,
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
  onRelocateBattery: (batteryId: string, padId?: string) => void;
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
  onRelocateBattery,
  onExitConsole,
}) => {
  const [showOpticsPip, setShowOpticsPip] = useState(true);
  const [masterArm, setMasterArm] = useState(true);
  const [safetyCoverOpen, setSafetyCoverOpen] = useState(true);
  const [radarGain, setRadarGain] = useState<'NORM' | 'HIGH' | 'ECCM'>('ECCM');
  const [selectedPadId, setSelectedPadId] = useState<string>('');

  const selected = snapshot.selectedContact;
  const locked = snapshot.lockedThreat;
  const isLocked = snapshot.lockState === 'locked';
  const isAcquiring = snapshot.lockState === 'acquiring';
  const isRelocating = mannedBattery.relocating;

  const freePads = snapshot.relocationPads.filter(
    (p) => !p.occupiedByBatteryId && p.id !== mannedBattery.padId
  );

  const handleFirePress = () => {
    if (!masterArm) {
      setMasterArm(true);
      setSafetyCoverOpen(true);
    }
    onFireSam();
  };

  return (
    <div className="absolute inset-0 pointer-events-auto flex flex-col justify-between p-3 sm:p-4 bg-[#0b1015]/92 backdrop-blur-[3px] text-emerald-300 font-mono">
      {/* Hardware Console Top Bezel with Rivets */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 bg-gradient-to-b from-stone-800 to-stone-900 border-2 border-stone-600 rounded-xl px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_25px_rgba(0,0,0,0.75)]">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-stone-950 border border-emerald-500/60 flex items-center justify-center shadow-inner">
            <Radar className="w-5 h-5 text-emerald-400 animate-spin" style={{ animationDuration: '4s' }} />
          </div>
          <div>
            <div className="text-xs font-bold tracking-widest text-amber-200 flex items-center gap-2">
              <span>AN/MPQ-65 FIRE-CONTROL CONSOLE // SAM-{mannedBattery.name}</span>
              <span className="px-1.5 py-0.5 text-[9px] rounded bg-emerald-950 border border-emerald-500/60 text-emerald-300">
                {isRelocating ? 'TEL IN TRANSIT' : 'OUTRIGGERS LOCKED'}
              </span>
            </div>
            <div className="text-[11px] text-stone-300 flex flex-wrap gap-x-3">
              <span>AZM {String(mannedBattery.turretYawDeg).padStart(3, '0')}°</span>
              <span>ELV {String(mannedBattery.turretPitchDeg).padStart(2, '0')}°</span>
              <span>RESERVE: {snapshot.reserveMissiles}</span>
              <span>
                SITE CREW:{' '}
                <span className="text-sky-300">
                  {mannedBattery.npcState === 'waiting'
                    ? 'WAITING BY CONSOLE'
                    : 'AUTONOMOUS'}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Physical Annunciator Lamp Bank */}
        <div className="hidden xl:flex items-center gap-1.5 bg-stone-950/90 border border-stone-700 rounded-lg px-2.5 py-1.5">
          {[
            { label: 'PWR', on: true, color: 'bg-emerald-400 shadow-[0_0_8px_#34d399]' },
            { label: 'ARM', on: masterArm, color: 'bg-red-500 shadow-[0_0_8px_#ef4444]' },
            {
              label: 'IFF',
              on: Boolean(selected?.isIdentified),
              color: 'bg-sky-400 shadow-[0_0_8px_#38bdf8]',
            },
            {
              label: 'TRK',
              on: isLocked || isAcquiring,
              color: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
            },
            {
              label: 'RDY',
              on: mannedBattery.readyTubes > 0 && !isRelocating,
              color: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
            },
          ].map((lamp) => (
            <div key={lamp.label} className="flex flex-col items-center gap-0.5 px-1.5">
              <div
                className={`w-2.5 h-2.5 rounded-full border border-stone-600 ${
                  lamp.on ? lamp.color : 'bg-stone-800'
                }`}
              />
              <span className="text-[8px] text-stone-400 tracking-wider">{lamp.label}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowOpticsPip((v) => !v)}
            className="px-3 py-1.5 rounded bg-stone-950 hover:bg-stone-800 border border-stone-600 text-xs text-sky-300 flex items-center gap-1.5 shadow-inner"
          >
            {showOpticsPip ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showOpticsPip ? 'HIDE OPTICS' : 'OPTICS'}</span>
          </button>

          <button
            onClick={onExitConsole}
            className="px-3.5 py-1.5 rounded bg-gradient-to-b from-amber-500 to-amber-700 hover:from-amber-400 hover:to-amber-600 border border-amber-300 text-stone-950 font-bold text-xs flex items-center gap-1.5 shadow-md active:translate-y-px"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>HAND OVER SEAT [E]</span>
          </button>
        </div>
      </div>

      {/* Main Console Hardware Bays */}
      <div className="flex-1 grid lg:grid-cols-12 gap-3 my-2.5 min-h-0">
        {/* Left Bay: Phosphor CRT PPI Radar Scope + Rotary Controls */}
        <div className="lg:col-span-5 bg-gradient-to-b from-stone-800/95 to-stone-900/95 border-2 border-stone-600 rounded-xl p-3.5 flex flex-col items-center justify-between shadow-2xl">
          <div className="w-full flex justify-between items-center text-[11px] text-stone-300 bg-stone-950/80 px-3 py-1.5 rounded border border-stone-700">
            <span className="text-emerald-400 font-bold">CRT PPI SEARCH & TRACK</span>
            <span>RNG: {snapshot.radarRange}m · MODE: {radarGain}</span>
          </div>

          {/* Recessed CRT Scope Bezel */}
          <div className="relative p-2 rounded-full bg-stone-950 border-4 border-stone-700 shadow-[inset_0_0_24px_rgba(0,0,0,0.95)] my-1">
            <div className="relative w-64 h-64 sm:w-80 sm:h-80 md:w-88 md:h-88 rounded-full bg-[#041b12] border-2 border-emerald-500/60 overflow-hidden shadow-[inset_0_0_60px_rgba(16,185,129,0.28)]">
              {/* CRT Scanline Texture */}
              <div
                className="absolute inset-0 pointer-events-none opacity-20"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(0deg, rgba(0,0,0,0.4) 0px, rgba(0,0,0,0.4) 1px, transparent 1px, transparent 3px)',
                }}
              />

              {/* Concentric Range Rings */}
              <div className="absolute inset-[12.5%] border border-emerald-500/25 rounded-full" />
              <div className="absolute inset-[25%] border border-emerald-500/35 rounded-full" />
              <div className="absolute inset-[37.5%] border border-emerald-500/25 rounded-full" />
              <div className="absolute top-1/2 left-0 right-0 h-px bg-emerald-500/30" />
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-emerald-500/30" />

              {/* Compass Ticks */}
              <span className="absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] text-emerald-300/80">000°</span>
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] text-emerald-300/80">180°</span>
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-emerald-300/80">090°</span>
              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-emerald-300/80">270°</span>

              {/* Center City / Defense Grid */}
              <div className="absolute top-1/2 left-1/2 w-2.5 h-2.5 bg-emerald-400 rounded-full -translate-x-1/2 -translate-y-1/2 shadow-[0_0_10px_#34d399]" />

              {/* Rotating Phosphor Sweep Wedge */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none animate-spin"
                style={{
                  animationDuration: '3.2s',
                  background:
                    'conic-gradient(from 0deg, rgba(16,185,129,0.28) 0deg, rgba(16,185,129,0.04) 42deg, transparent 60deg)',
                }}
              />

              {/* Friendly CAP Fighter Jets (Cyan Chevrons) */}
              {snapshot.friendlyAirContacts.map((f) => (
                <div
                  key={f.id}
                  title={`${f.callsign} · ALT ${f.altitude}m`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${50 + f.x * 46}%`,
                    top: `${50 - f.y * 46}%`,
                  }}
                >
                  <div className="w-2.5 h-2.5 rotate-45 border-2 border-sky-400 bg-sky-400/30" />
                  <span className="absolute left-3.5 -top-1 text-[8px] text-sky-300 whitespace-nowrap">
                    {f.callsign}
                  </span>
                </div>
              ))}

              {/* Threat Radar Contacts */}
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
                    <span className="absolute left-4 -top-1 text-[9px] whitespace-nowrap bg-slate-950/85 px-1 rounded">
                      {c.trackCode}·{label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hardware Rotary Gain Selector & Azimuth/Elev Telemetry Bar */}
          <div className="w-full flex items-center justify-between gap-2 bg-stone-950/90 border border-stone-700 rounded-lg px-3 py-1.5 text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="text-stone-400">GAIN:</span>
              {(['NORM', 'HIGH', 'ECCM'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setRadarGain(g)}
                  className={`px-2 py-0.5 rounded border ${
                    radarGain === g
                      ? 'bg-emerald-600 border-emerald-300 text-white font-bold'
                      : 'bg-stone-800 border-stone-600 text-stone-400'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <span className="text-emerald-300">
              HOSTILES: {snapshot.radarContacts.length} · CAP: {snapshot.friendlyAirContacts.length}
            </span>
          </div>
        </div>

        {/* Center Bay: Fire-Control Hardware Panel & Interlock Switches */}
        <div className="lg:col-span-4 bg-gradient-to-b from-stone-800/95 to-stone-900/95 border-2 border-stone-600 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 shadow-2xl min-h-0">
          {/* Track Directory MFD */}
          <div className="flex-1 min-h-[110px] flex flex-col bg-stone-950 border border-stone-700 rounded-lg p-2">
            <div className="text-[10px] font-bold text-emerald-400 mb-1.5 flex justify-between border-b border-stone-800 pb-1">
              <span>TRACK CORRELATION DIRECTORY</span>
              <span className="text-stone-400">RNG / BRG</span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-stone-800/80">
              {snapshot.radarContacts.length === 0 ? (
                <div className="p-3 text-center text-[11px] text-stone-500">
                  SCANNING SECTOR... NO HOSTILE ECHOES
                </div>
              ) : (
                snapshot.radarContacts.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onSelectContact(c.id)}
                    className={`w-full text-left px-2.5 py-1.5 text-xs flex items-center justify-between transition-colors ${
                      c.isSelected
                        ? 'bg-emerald-950/90 text-white border-l-2 border-emerald-400'
                        : 'hover:bg-stone-900 text-stone-300'
                    }`}
                  >
                    <div>
                      <span className="font-bold text-emerald-300">{c.trackCode}</span>{' '}
                      <span className={c.isIdentified ? 'text-sky-300' : 'text-amber-300'}>
                        {c.isIdentified && c.type ? THREAT_FULL[c.type] : 'UNKNOWN ECHO'}
                      </span>
                    </div>
                    <div className="text-[10px] text-stone-400">
                      {c.distance}m · {String(c.bearingDeg).padStart(3, '0')}°
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Physical Engagement Hardware Controls */}
          <div className="bg-stone-950 border-2 border-stone-700 rounded-lg p-3 space-y-2.5 shadow-inner">
            <div className="flex items-center justify-between text-[10px] border-b border-stone-800 pb-1.5">
              <span className="text-amber-300 font-bold tracking-wider">
                ENGAGEMENT INTERLOCK PANEL
              </span>
              {/* Guarded Master Arm Switch */}
              <button
                onClick={() => {
                  const next = !masterArm;
                  setMasterArm(next);
                  setSafetyCoverOpen(next);
                }}
                className={`px-2 py-0.5 rounded border text-[10px] font-bold flex items-center gap-1 ${
                  masterArm
                    ? 'bg-red-700 border-red-400 text-white shadow-[0_0_8px_rgba(239,68,68,0.6)]'
                    : 'bg-stone-800 border-stone-600 text-stone-400'
                }`}
              >
                <Power className="w-3 h-3" />
                <span>MASTER ARM: {masterArm ? 'ARMED' : 'SAFE'}</span>
              </button>
            </div>

            {/* Target Telemetry & Doppler Bar */}
            {selected ? (
              <div className="bg-[#051a12] border border-emerald-500/40 rounded p-2 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-emerald-400">{selected.trackCode}</span>
                  <span className="font-bold text-white">
                    {selected.isIdentified && selected.type
                      ? THREAT_FULL[selected.type]
                      : 'AWAITING IFF'}
                  </span>
                </div>
                <div className="flex justify-between text-[10px] text-emerald-300/80">
                  <span>BRG {String(selected.bearingDeg).padStart(3, '0')}° · RNG {selected.distance}m</span>
                  <span>ALT {selected.altitude}m · {selected.speed}m/s</span>
                </div>
              </div>
            ) : (
              <div className="bg-stone-900/70 border border-stone-800 rounded p-2 text-[11px] text-stone-400 text-center">
                SELECT CONTACT ON PPI SCOPE TO ENGAGE
              </div>
            )}

            {(snapshot.identifyState === 'identifying' || isAcquiring) && (
              <div className="space-y-1 bg-stone-900 p-2 rounded border border-amber-500/40">
                <div className="text-[10px] text-amber-300 flex justify-between">
                  <span>
                    {snapshot.identifyState === 'identifying'
                      ? 'DOPPLER IFF ANALYSIS'
                      : 'FIRE-CONTROL RADAR LOCK'}
                  </span>
                  <span>
                    {Math.round(
                      (snapshot.identifyState === 'identifying'
                        ? snapshot.identifyProgress
                        : snapshot.lockProgress) * 100
                    )}
                    %
                  </span>
                </div>
                <div className="w-full h-2 bg-stone-950 rounded overflow-hidden border border-stone-700">
                  <div
                    className={`h-full transition-all ${
                      snapshot.identifyState === 'identifying'
                        ? 'bg-sky-400'
                        : 'bg-amber-400'
                    }`}
                    style={{
                      width: `${Math.round(
                        (snapshot.identifyState === 'identifying'
                          ? snapshot.identifyProgress
                          : snapshot.lockProgress) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {isLocked && locked && (
              <div className="bg-red-950/75 border border-red-500/70 rounded px-2.5 py-1.5 text-[11px] text-red-200 flex justify-between items-center">
                <span className="font-bold">● SOLID FCR LOCK: {locked.trackCode}</span>
                <span>
                  CLS {locked.closingSpeed}m/s · {locked.inEnvelope ? 'IN RNG' : 'FAR'}
                </span>
              </div>
            )}

            {/* Tactile Beveled Pushbuttons: IFF + LOCK */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onIdentify}
                disabled={!selected || selected.isIdentified || isPaused || isRelocating}
                className="py-2 rounded bg-gradient-to-b from-sky-600 to-sky-800 hover:from-sky-500 hover:to-sky-700 disabled:from-stone-800 disabled:to-stone-900 disabled:text-stone-500 border border-sky-400/50 disabled:border-stone-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md active:translate-y-px"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>{selected?.isIdentified ? 'IFF VERIFIED' : 'IFF SCAN [I]'}</span>
              </button>

              <button
                onClick={onLockSelected}
                disabled={!selected || isLocked || isPaused || isRelocating}
                className="py-2 rounded bg-gradient-to-b from-amber-500 to-amber-700 hover:from-amber-400 hover:to-amber-600 disabled:from-stone-800 disabled:to-stone-900 disabled:text-stone-500 border border-amber-300/60 disabled:border-stone-700 text-stone-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-md active:translate-y-px"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isLocked ? 'FCR LOCKED' : isAcquiring ? 'LOCKING...' : 'FCR LOCK [L]'}</span>
              </button>
            </div>

            {/* 4-Canister Bay Status Indicators */}
            <div className="grid grid-cols-4 gap-1.5">
              {mannedBattery.tubes.map((t, idx) => (
                <div
                  key={idx}
                  className={`rounded px-1.5 py-1.5 text-center border text-[10px] shadow-inner ${
                    t === 'ready'
                      ? 'bg-emerald-950/90 border-emerald-400/70 text-emerald-300'
                      : t === 'reloading'
                        ? 'bg-amber-950/70 border-amber-400/70 text-amber-300 animate-pulse'
                        : 'bg-stone-900 border-stone-700 text-stone-500'
                  }`}
                >
                  <div className="font-bold">CAN-{idx + 1}</div>
                  <div className="text-[9px]">
                    {t === 'ready' ? 'ARMED' : t === 'reloading' ? 'LOAD' : 'EMPTY'}
                  </div>
                </div>
              ))}
            </div>

            {/* Guarded Red Mechanical Fire Switch + Drop Lock */}
            <div className="flex gap-2 items-stretch">
              <button
                onClick={() => setSafetyCoverOpen((v) => !v)}
                title="Toggle Safety Cover"
                className="px-2 py-2 rounded bg-stone-800 hover:bg-stone-700 border border-stone-600 text-[9px] text-amber-300 flex flex-col items-center justify-center"
              >
                <span>GUARD</span>
                <span className="font-bold">{safetyCoverOpen ? 'OPEN' : 'SHUT'}</span>
              </button>

              <button
                onClick={handleFirePress}
                disabled={
                  !locked ||
                  mannedBattery.readyTubes === 0 ||
                  isPaused ||
                  isRelocating ||
                  !safetyCoverOpen
                }
                className="flex-1 py-2.5 rounded bg-gradient-to-b from-red-500 via-red-600 to-red-800 hover:from-red-400 hover:to-red-700 disabled:from-stone-800 disabled:to-stone-900 disabled:text-stone-500 border-2 border-red-300/70 disabled:border-stone-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(220,38,38,0.45)] active:translate-y-0.5"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {isRelocating
                    ? 'TEL RELOCATING...'
                    : isAcquiring
                      ? 'QUEUE LAUNCH [SPACE]'
                      : 'LAUNCH INTERCEPTOR [SPACE]'}
                </span>
              </button>

              <button
                onClick={onDropLock}
                disabled={!locked}
                className="px-3 py-2 rounded bg-stone-800 hover:bg-stone-700 disabled:opacity-40 border border-stone-600 text-stone-200 text-xs font-bold"
              >
                DROP [R]
              </button>
            </div>
          </div>
        </div>

        {/* Right Bay: Live 3D Optics Cutout + TEL Relocation Controls */}
        <div className="lg:col-span-3 flex flex-col gap-2.5 min-h-0">
          {showOpticsPip ? (
            <div className="flex-1 min-h-[175px] rounded-xl border-2 border-stone-600 relative overflow-hidden bg-transparent shadow-inner">
              <div className="absolute top-2 left-2 bg-stone-950/85 border border-emerald-500/40 px-2 py-0.5 rounded text-[10px] text-emerald-300 flex items-center gap-1">
                <Crosshair className="w-3 h-3" />
                EO/IR OPTICAL SIGHT
              </div>
              <div className="absolute bottom-2 right-2 bg-stone-950/85 px-2 py-0.5 rounded text-[9px] text-stone-300">
                DRAG TO SLEW OPTICS
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-[175px] rounded-xl border-2 border-stone-700 bg-stone-950 flex items-center justify-center text-xs text-stone-500">
              OPTICAL FEED STANDBY
            </div>
          )}

          {/* Shoot-and-Scoot TEL Relocation Panel */}
          <div className="bg-gradient-to-b from-stone-800/95 to-stone-900/95 border-2 border-stone-600 rounded-xl p-3 text-[11px] space-y-2 shadow-xl">
            <div className="font-bold text-amber-300 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5" />
                TEL MOBILITY / RELOCATE
              </span>
              <span className="text-[9px] text-stone-400">{mannedBattery.padId.toUpperCase()}</span>
            </div>

            <div className="flex gap-1.5">
              <select
                value={selectedPadId}
                onChange={(e) => setSelectedPadId(e.target.value)}
                disabled={isRelocating}
                className="flex-1 bg-stone-950 border border-stone-600 rounded px-2 py-1 text-[10px] text-stone-200"
              >
                <option value="">Next Available Pad</option>
                {freePads.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <button
                onClick={() => onRelocateBattery(mannedBattery.id, selectedPadId || undefined)}
                disabled={isRelocating || isPaused || freePads.length === 0}
                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 disabled:bg-stone-800 disabled:text-stone-500 text-stone-950 font-bold text-[10px] flex items-center gap-1"
              >
                <Navigation className="w-3 h-3" />
                <span>{isRelocating ? 'MOVING' : 'MOVE [G]'}</span>
              </button>
            </div>
          </div>

          {/* Perimeter Defense Status */}
          <div className="bg-stone-900/95 border border-stone-700 rounded-xl p-3 text-[11px] space-y-1 text-stone-300">
            <div className="font-bold text-sky-300 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" />
              INTEGRATED DEFENSE STATUS
            </div>
            <div className="flex justify-between">
              <span className="text-stone-400">CAP Fighter Jets:</span>
              <span className="text-sky-300">{snapshot.friendlyJetsCount} Airborne ({snapshot.jetKills} kills)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-400">Rooftop Snipers:</span>
              <span className="text-emerald-300">{snapshot.snipersCount} Active ({snapshot.sniperKills} kills)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-400">Outer Army Front:</span>
              <span>
                {snapshot.groundBattle.friendlyCount} vs{' '}
                <span className="text-rose-400">{snapshot.groundBattle.hostileCount}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Bezel Hint */}
      <div className="text-center text-[10px] text-stone-400 tracking-wide">
        ENGAGEMENT: SELECT BLIP → IFF SCAN [I] → FCR LOCK [L] → LAUNCH [SPACE] · RELOCATE TEL [G] · HAND OVER SEAT [E]
      </div>
    </div>
  );
};
