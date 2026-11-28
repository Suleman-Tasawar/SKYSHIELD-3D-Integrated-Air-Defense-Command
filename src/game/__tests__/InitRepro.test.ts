import { describe, expect, it } from 'vitest';
import { CameraSystem } from '../CameraSystem';

describe('StrictMode dispose-during-init repro', () => {
  it('reproduces undefined cam.position when disposed before async init completes', async () => {
    const fakeCanvas = {
      addEventListener: () => {},
      removeEventListener: () => {},
      style: {},
      ownerDocument: {
        addEventListener: () => {},
        removeEventListener: () => {},
        pointerLockElement: null,
      },
      getRootNode: () => ({ addEventListener: () => {}, removeEventListener: () => {} }),
      setPointerCapture: () => {},
      releasePointerCapture: () => {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    };

    (globalThis as unknown as { window: unknown }).window = {
      innerWidth: 1280,
      innerHeight: 720,
      devicePixelRatio: 1,
    };

    const camSys = new CameraSystem(fakeCanvas as unknown as HTMLCanvasElement);
    // Simulate React StrictMode cleanup calling dispose() while init() awaits
    camSys.dispose();

    // Resuming init() calls setOperatorPosition -> crashes on cam.position!
    expect(() => camSys.setOperatorPosition({ x: 0, y: 0, z: 86 })).not.toThrow();
  });
});
