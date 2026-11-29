import { useEffect, useRef, useState } from 'react';
import { GameManager, UiOverlayState } from './game/GameManager';
import { GameUI } from './components/GameUI';
import { LoadingScreen } from './components/LoadingScreen';
import { StartScreen } from './components/StartScreen';
import { GameOverScreen } from './components/GameOverScreen';
import { VictoryScreen } from './components/VictoryScreen';
import { WaveShopModal } from './components/WaveShopModal';
import {
  CameraViewId,
  DifficultyLevel,
  TimeOfDayPreset,
  UpgradeId,
  WeatherPreset,
} from './game/sim/types';

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const managerRef = useRef<GameManager | null>(null);
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [ui, setUi] = useState<UiOverlayState | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const manager = new GameManager(canvas, {
      onUiUpdate: (state) => {
        if (!cancelled) setUi(state);
      },
    });
    managerRef.current = manager;

    manager
      .init()
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to initialize 3D theater:', err);
          setInitError(err instanceof Error ? err.message : 'Initialization failed');
        }
      });

    return () => {
      cancelled = true;
      manager.dispose();
      managerRef.current = null;
    };
  }, []);

  const phase = ui?.snapshot.phase ?? 'idle';

  const handlePauseToggle = () => {
    const mgr = managerRef.current;
    if (!mgr) return;
    if (phase === 'playing') {
      mgr.pauseGame();
    } else if (phase === 'paused') {
      mgr.resumeGame();
    }
  };

  return (
    <div className="relative w-full h-screen bg-slate-950 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

      {!ready && !initError && <LoadingScreen />}

      {initError && (
        <div className="absolute inset-0 bg-slate-950 flex items-center justify-center p-6">
          <div className="bg-red-950/80 border border-red-500 rounded-xl p-6 max-w-md text-center font-mono text-red-200 space-y-2">
            <div className="text-lg font-bold">3D ENGINE ERROR</div>
            <div className="text-xs text-red-300">{initError}</div>
          </div>
        </div>
      )}

      {ready && ui && phase === 'idle' && (
        <StartScreen
          difficulty={ui.snapshot.difficulty}
          timeOfDay={ui.timeOfDay}
          weather={ui.weather}
          onSelectDifficulty={(d: DifficultyLevel) => managerRef.current?.setDifficulty(d)}
          onSelectTimeOfDay={(t: TimeOfDayPreset) => managerRef.current?.setTimeOfDay(t)}
          onSelectWeather={(w: WeatherPreset) => managerRef.current?.setWeather(w)}
          onStart={() => managerRef.current?.startMission()}
        />
      )}

      {ready && ui && (phase === 'playing' || phase === 'paused' || phase === 'resupply') && (
        <GameUI
          ui={ui}
          onPauseToggle={handlePauseToggle}
          onViewChange={(view: CameraViewId) => managerRef.current?.switchView(view)}
          onSelectContact={(id) => managerRef.current?.selectRadarContact(id)}
          onIdentifySelected={() => managerRef.current?.identifySelectedContact()}
          onLockSelected={() => managerRef.current?.lockSelectedContact()}
          onDropLock={() => managerRef.current?.lockThreat(null)}
          onLaunchSam={() => managerRef.current?.launchSam()}
          onManBattery={() => managerRef.current?.manNearestBattery()}
          onRelocateBattery={(batId, padId) =>
            managerRef.current?.relocateBattery(batId, padId)
          }
          onToggleVehicle={() => managerRef.current?.toggleVehicle()}
          onSetTimeOfDay={(t: TimeOfDayPreset) => managerRef.current?.setTimeOfDay(t)}
          onSetWeather={(w: WeatherPreset) => managerRef.current?.setWeather(w)}
          onToggleAutoCycle={() => managerRef.current?.toggleAutoCycleTime()}
          onToggleMute={() => managerRef.current?.toggleMute()}
        />
      )}

      {ready && ui && phase === 'resupply' && (
        <WaveShopModal
          snapshot={ui.snapshot}
          getCost={(id: UpgradeId) => managerRef.current?.getUpgradeCost(id) ?? 0}
          canBuy={(id: UpgradeId) => managerRef.current?.canBuyUpgrade(id) ?? false}
          onBuy={(id: UpgradeId) => managerRef.current?.buyUpgrade(id)}
          onNextWave={() => managerRef.current?.startNextWave()}
        />
      )}

      {ready && ui && phase === 'victory' && (
        <VictoryScreen
          stats={ui.snapshot}
          onRestart={() => managerRef.current?.resetGame()}
          onMainMenu={() => managerRef.current?.returnToMainMenu()}
        />
      )}

      {ready && ui && phase === 'gameOver' && (
        <GameOverScreen
          stats={ui.snapshot}
          onRestart={() => managerRef.current?.resetGame()}
          onMainMenu={() => managerRef.current?.returnToMainMenu()}
        />
      )}
    </div>
  );
}

export default App;
