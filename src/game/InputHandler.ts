import { CameraSystem } from './CameraSystem';
import { CameraViewId } from './sim/types';

export interface InputCallbacks {
  onIdentifySelected: () => void;
  onLockSelected: () => void;
  onDropLock: () => void;
  onLaunchSam: () => void;
  onManBattery: () => void;
  onToggleVehicle: () => void;
  onRelocateBattery?: () => void;
  onOperatorInput: (
    forward: number,
    right: number,
    sprint: boolean,
    cameraYaw: number
  ) => void;
  onCycleView: () => void;
  onSelectView: (view: CameraViewId) => void;
}

export class InputHandler {
  private cameraSystem: CameraSystem;
  private callbacks: InputCallbacks;
  private enabled = false;
  private heldKeys = new Set<string>();

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;

  constructor(
    _canvas: HTMLCanvasElement,
    cameraSystem: CameraSystem,
    callbacks: InputCallbacks
  ) {
    this.cameraSystem = cameraSystem;
    this.callbacks = callbacks;

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
    this.heldKeys.clear();
    this.callbacks.onOperatorInput(0, 0, false, 0);
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.code === 'Tab' || e.code === 'KeyV') {
      e.preventDefault();
      this.callbacks.onCycleView();
      return;
    }

    if (!this.enabled) return;
    this.heldKeys.add(e.code);

    switch (e.code) {
      case 'Space':
        e.preventDefault();
        this.callbacks.onLaunchSam();
        break;
      case 'KeyE':
        this.callbacks.onManBattery();
        break;
      case 'KeyF':
        this.callbacks.onToggleVehicle();
        break;
      case 'KeyG':
        this.callbacks.onRelocateBattery?.();
        break;
      case 'KeyI':
        this.callbacks.onIdentifySelected();
        break;
      case 'KeyL':
        this.callbacks.onLockSelected();
        break;
      case 'KeyR':
        this.callbacks.onDropLock();
        break;
      case 'Digit1':
        this.callbacks.onSelectView('operator');
        break;
      case 'Digit2':
        this.callbacks.onSelectView('observation');
        break;
      case 'Digit3':
        this.callbacks.onSelectView('turret');
        break;
      case 'Digit4':
        this.callbacks.onSelectView('control');
        break;
      case 'Digit5':
        this.callbacks.onSelectView('missile');
        break;
      case 'Digit6':
        this.callbacks.onSelectView('tactical');
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.heldKeys.delete(e.code);
  }

  updateContinuousInput() {
    if (!this.enabled) return;

    const forward =
      (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') ? 1 : 0) -
      (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') ? 1 : 0);
    const right =
      (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') ? 1 : 0) -
      (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') ? 1 : 0);
    const sprint =
      this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');

    this.callbacks.onOperatorInput(
      forward,
      right,
      sprint,
      this.cameraSystem.getOperatorCameraYaw()
    );
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
  }
}
