# SKYSHIELD 3D — Integrated Air Defense Command

A tactical 3D air-defense simulation built with **React**, **TypeScript**, **Three.js**, **Tailwind CSS**, and **Vite**. Patrol an expanded city with hospitals, schools, and highway-linked military installations, drive a tactical 4×4 jeep out to distant SAM complexes, swap seats with NPC site operators, and operate a full-screen PPI fire-control radar computer to identify, lock, and intercept incoming aerial threats while allied ground forces hold the perimeter.

---

## Core Gameplay & Features

### 1. Tactical Mobility & NPC Site Operator Rotation
- **Expanded Urban Theater**: Defend a sprawling city center featuring multi-wing **Hospitals** (helipads and red-cross emblems), **Schools** (academic wings, courtyards, and sports pitches), residential districts, a winding river with bridges, and paved highways leading out to distant **SAM Complexes** (`500m+` from City Core).
- **Driveable Tactical Jeep**: Hop into the military 4×4 parked outside HQ (`F`) to drive down highways to any SAM site (`WASD` + `Shift` boost), complete with third-person chase camera, wheel rotation, and automatic headlights in Night, Fog, Rain, or Storm conditions.
- **NPC Operator Seat-Swapping**: Each SAM complex is manned by an animated **Site Operator**. Approaching a site and pressing `E` swaps seats with him—you take the fire-control computer while he stands up and walks to reinforce another SAM site.

### 2. SAM Fire-Control Computer (`Search → Identify → Lock → Fire`)
Sitting at a SAM complex opens a dedicated **AN/MPQ-65 Fire-Control Computer** terminal (with an optional corner 3D optical feed):
1. **Search**: Scan incoming radar echoes on the circular **PPI Radar Scope** and **Radar Track Directory**.
2. **IFF Identify (`I`)**: Run Doppler / IFF signature analysis to classify unidentified (`UNK`) echoes into **Strike Fighters**, **Heavy Bombers**, **Stealth Wings**, **Attack Drones**, or **Cruise Missiles**.
3. **Acquire & Lock (`L`)**: Slew the site's **Fire-Control Radar** dish onto the target (`ACQUIRING` → `SOLID LOCK`) and inspect Bearing, Range, Altitude, Closing Rate, and Engagement Envelope.
4. **Launch Interceptor (`Space`)**: Fire supersonic SAM interceptors from the battery's 4 individual **Launch Tubes** (`T1`–`T4`). Watch out for Strike Fighter flare countermeasures and Heavy Bombers air-launching low-altitude Cruise Missiles.

### 3. Automated Army & CIWS Perimeter Support
- **Ground Combat**: **Friendly Garrisons** automatically deploy around the city perimeter to intercept advancing waves of **Hostile Ground Squads**.
- **CIWS Close-In Defense**: Automated Phalanx-style rotary autocannons defend the inner airspace against close-range drones and terrain-hugging cruise missiles.
- **Between-Wave Resupply**: Spend earned **Defense Credits** after each wave to resupply reserve SAMs, repair City Core integrity, and upgrade loader speed, radar range, and CIWS cooling/accuracy.

### 4. Dynamic Time of Day & Weather
Switch presets before deployment or live during gameplay:
- **Time of Day**: `Morning`, `Day`, `Golden Hour`, `Night`, plus an optional **Dynamic Cycle**.
- **Weather**: `Clear`, `Fog`, `Rain` (3D particle streaks), and `Storm` (heavy rain, reduced visibility, and lightning flashes).

---

## Controls

### On Foot / Driving
| Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Walk / Steer & Throttle Tactical Jeep |
| `Shift` | Sprint / Jeep Boost |
| `F` | Enter / Exit Tactical Jeep |
| `E` | Swap Seat with SAM Site Operator (open SAM Computer) |
| Mouse Drag / Scroll | Orbit & Zoom Camera |
| `1`–`6` or `Tab` / `V` | Switch Camera Views (`Operator`, `City View`, `CIWS`, `Strategic`, `Missile`, `Tactical`) |

### At SAM Fire-Control Computer
| Input | Action |
| --- | --- |
| Click Blip / Track Row | Select Radar Contact |
| `I` | Run IFF Identification |
| `L` | Acquire & Lock Selected Target |
| `Space` | Fire SAM Interceptor (or Queue Fire during Acquisition) |
| `R` | Drop Radar Lock |
| `E` | Stand Up & Exit SAM Console |

---

## Project Architecture

The codebase separates deterministic simulation and math from Three.js rendering and React UI:

```text
src/
├── components/              # React HUD, SAM Computer Screen, Start/Shop/GameOver overlays
├── game/
│   ├── sim/                 # Pure simulation & math seam (Three.js-free)
│   │   ├── DefenseCommandSim.ts
│   │   ├── guidance.ts
│   │   ├── terrain.ts
│   │   ├── types.ts
│   │   └── __tests__/
│   ├── render/              # Procedural 3D factories & environment builder
│   │   ├── AircraftMeshFactory.ts
│   │   ├── EnvironmentBuilder.ts
│   │   ├── GroundForcesFactory.ts
│   │   ├── MissileMeshFactory.ts
│   │   └── VehicleMeshFactory.ts
│   ├── AudioSystem.ts       # Web Audio procedural sound synthesis
│   ├── CameraSystem.ts      # Multi-view camera rig + OrbitControls + vehicle chase
│   ├── EffectsSystem.ts     # Explosions, shockwaves, contrails, flares, tracers
│   ├── GameManager.ts       # Engine orchestrator syncing simulation & visuals
│   └── InputHandler.ts      # Keyboard/camera input bindings
└── App.tsx
```

See [GLOSSARY.md](./GLOSSARY.md) for the canonical domain vocabulary.

---

## Getting Started

### Prerequisites
- **Node.js** 18+ (tested on Node v22)
- **npm**

### Install & Run
```bash
npm install
npm run dev
```
Open `http://localhost:5173` in a WebGL-enabled browser.

### Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run typecheck` | Run TypeScript project check (`tsc -b --noEmit`) |
| `npm test` | Run Vitest unit & regression tests |
| `npm run lint` | Run ESLint across `src/` |
