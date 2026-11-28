import { describe, expect, it } from 'vitest';
import { DefenseCommandSim } from '../DefenseCommandSim';
import {
  computeLeadPoint,
  steerVelocityToward,
  sweptSegmentDistance,
  vecLength,
} from '../guidance';
import {
  CIWS_SITES,
  SAM_BATTERY_SITES,
  getRiverCenterX,
  getTerrainHeight,
} from '../terrain';

function makeSeededRng(seed = 12345): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('guidance math', () => {
  it('preserves missile speed without mutating inputs when steering', () => {
    const velocity = { x: 0, y: 0, z: 450 };
    const snapshot = { ...velocity };
    const steered = steerVelocityToward(
      velocity,
      { x: 0, y: 10, z: 0 },
      { x: 300, y: 140, z: 900 },
      { x: -30, y: 0, z: -60 },
      450,
      4.8,
      0.016
    );

    expect(velocity).toEqual(snapshot);
    expect(vecLength(steered)).toBeCloseTo(450, 4);
  });

  it('detects swept segment proximity for fast missiles', () => {
    const dist = sweptSegmentDistance(
      { x: 0, y: 50, z: -20 },
      { x: 0, y: 50, z: 20 },
      { x: 0, y: 50, z: 10 },
      { x: 0, y: 50, z: -10 }
    );
    expect(dist).toBeCloseTo(0, 5);
  });

  it('computes lead point ahead of moving target', () => {
    const lead = computeLeadPoint(
      { x: 0, y: 0, z: 0 },
      450,
      { x: 0, y: 0, z: 450 },
      { x: 50, y: 0, z: 0 }
    );
    expect(lead.x).toBeCloseTo(50, 2);
  });
});

describe('terrain heightfield', () => {
  it('keeps city core and distant battery pads level and carves riverbed below 0', () => {
    expect(getTerrainHeight(0, 0)).toBe(0);
    for (const site of [...SAM_BATTERY_SITES, ...CIWS_SITES]) {
      expect(getTerrainHeight(site.x, site.z)).toBe(0);
    }
    const rx = getRiverCenterX(0);
    expect(getTerrainHeight(rx, 0)).toBeLessThan(-3);
  });
});

describe('DefenseCommandSim', () => {
  it('spawns distant threats, friendly garrisons, and 3 NPC site operators', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(42) });
    sim.startMission();

    for (let i = 0; i < 140; i++) {
      sim.step(0.05);
    }

    const threats = sim.getThreats();
    expect(threats.length).toBeGreaterThan(0);
    const dist = Math.hypot(threats[0].position.x, threats[0].position.z);
    expect(dist).toBeGreaterThan(800);

    const snap = sim.getSnapshot();
    expect(snap.groundBattle.friendlyCount).toBe(14);
    expect(sim.getNpcOperators().length).toBe(3);
    expect(sim.getNpcOperators().every((n) => n.state === 'seated')).toBe(true);
  });

  it('allows entering and driving Tactical Jeep to distant SAM-ALPHA and swapping seats with NPC', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(17) });
    sim.startMission();

    // Enter vehicle near HQ
    const enterEv = sim.toggleVehicle();
    expect(enterEv?.type).toBe('vehicle_toggled');
    expect(sim.getOperatorState().inVehicle).toBe(true);

    // Drive straight south down highway toward SAM-ALPHA (0, 510) and stop on pad
    sim.setOperatorInput(1, 0, true, 0);
    for (let i = 0; i < 160 && sim.getVehicleState().position.z < 495; i++) {
      sim.step(0.05);
    }
    sim.setOperatorInput(0, 0, false, 0);

    expect(sim.getVehicleState().position.z).toBeGreaterThan(480);
    expect(sim.getOperatorState().nearestBatteryId).toBe('sam-alpha');

    // Swap seats with NPC at SAM-ALPHA
    const manEv = sim.toggleManNearestBattery();
    expect(manEv?.type).toBe('operator_manned_battery');
    expect(sim.getOperatorState().mannedBatteryId).toBe('sam-alpha');
    expect(sim.getOperatorState().inVehicle).toBe(false);

    // NPC that was at SAM-ALPHA is now walking to another site
    const walkingNpc = sim.getNpcOperators().find((n) => n.state === 'walking');
    expect(walkingNpc).toBeDefined();
    expect(walkingNpc?.targetBatteryId).not.toBe('sam-alpha');
  });

  it('requires seated computer workflow: select -> IFF identify -> lock -> fire', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(7) });
    sim.startMission();

    // Drive to SAM-ALPHA, stop on pad, and take seat
    sim.toggleVehicle();
    sim.setOperatorInput(1, 0, true, 0);
    for (let i = 0; i < 160 && sim.getVehicleState().position.z < 495; i++) {
      sim.step(0.05);
    }
    sim.setOperatorInput(0, 0, false, 0);
    sim.toggleManNearestBattery();

    // Wait for first threat to enter radar range
    let targetId: string | null = null;
    for (let i = 0; i < 200; i++) {
      sim.step(0.05);
      const contacts = sim.getSnapshot().radarContacts;
      if (contacts.length > 0) {
        targetId = contacts[0].id;
        break;
      }
    }
    expect(targetId).not.toBeNull();

    // Initially unidentified
    sim.selectRadarContact(targetId);
    expect(sim.getSnapshot().selectedContact?.isIdentified).toBe(false);
    expect(sim.getSnapshot().selectedContact?.type).toBeNull();

    // Identify via IFF
    sim.identifySelectedContact();
    for (let i = 0; i < 30; i++) {
      sim.step(0.05);
    }
    expect(sim.getSnapshot().selectedContact?.isIdentified).toBe(true);
    expect(sim.getSnapshot().selectedContact?.type).not.toBeNull();

    // Lock and fire
    sim.lockSelectedContact();
    expect(sim.getLockState()).toBe('acquiring');
    for (let i = 0; i < 40; i++) {
      sim.step(0.05);
    }
    expect(sim.getLockState()).toBe('locked');

    const launchEv = sim.launchInterceptor();
    expect(launchEv?.type).toBe('interceptor_launched');
    expect(sim.getSnapshot().missilesFired).toBe(1);
  });

  it('spawns larger hostile soldier waves that engage friendly garrisons', () => {
    const sim = new DefenseCommandSim({ rng: makeSeededRng(55) });
    sim.startMission();

    let groundCombatSeen = false;
    for (let i = 0; i < 650; i++) {
      const evs = sim.step(0.05);
      if (evs.some((e) => e.type === 'ground_shot')) {
        groundCombatSeen = true;
        break;
      }
    }
    expect(groundCombatSeen).toBe(true);
  });
});
