# Air Defense Command

Air Defense Command is a tactical 3D airspace defense domain in which a playable **SAM Operator** drives between distant **SAM Batteries**, swaps seats with **Site Operators**, operates a computer **PPI Radar** console to search, identify, lock, and destroy airborne **Threats**, while **Friendly Garrisons** defend the expanded city's **Hospitals**, **Schools**, and **City Core** from **Hostile Ground Squads**.

## Language

### Theater & Defended Assets

**Theater**:
The expanded airspace, valley terrain, highway network, mountain ring, and defense perimeter surrounding the **City Core**.
_Avoid_: Map, scene, world

**City Core**:
The defended urban center containing skyscrapers, **Hospitals**, and **Schools** whose integrity determines mission survival.
_Avoid_: Base, origin

**Hospital**:
A multi-wing medical landmark with a rooftop helipad inside the city perimeter.
_Avoid_: Clinic, medbay

**School**:
An educational campus with classroom wings and a sports field inside the city perimeter.
_Avoid_: Academy, campus

### Operator, Vehicles & Ground Forces

**SAM Operator**:
The playable commander who moves on foot or drives a **Tactical Vehicle** along city highways to reach and operate **SAM Batteries**.
_Avoid_: Player, avatar

**Site Operator**:
An NPC specialist stationed at each **SAM Battery** who yields the console to the **SAM Operator** and walks to another **SAM Battery**.
_Avoid_: Bot, NPC, helper

**Tactical Vehicle**:
A driveable military 4x4 vehicle used to travel rapidly along highways between the **City Core** and distant **SAM Batteries**.
_Avoid_: Car, truck, prop

**Friendly Garrison**:
Automated allied army infantry squads defending the city perimeter against **Hostile Ground Squads**.
_Avoid_: Guards, allies

**Hostile Ground Squad**:
Enemy infantry formations advancing across the valley toward the **City Core**.
_Avoid_: Ground mobs, raiders

### Threats & Weather

**Threat**:
An incoming hostile airborne craft or munition approaching the **City Core** from long range, comprising Strike Fighters, Heavy Bombers, Stealth Wings, Attack Drones, and Cruise Missiles.
_Avoid_: Enemy, plane, mob

**Countermeasure**:
A flare burst deployed by a Strike Fighter **Threat** to spoof an incoming **Interceptor**.
_Avoid_: Decoy, chaff, dodge

**Time of Day**:
The atmospheric lighting phase of the **Theater** (`Morning`, `Day`, `Golden Hour`, or `Night`).
_Avoid_: Skybox, theme

**Weather Condition**:
The environmental visibility and precipitation state (`Clear`, `Fog`, `Rain`, or `Storm`).
_Avoid_: Climate, particle mode

### SAM Fire-Control Computer

**SAM Battery**:
A distant heavy ground-based missile complex with a mobile launcher, **Launch Tubes**, and a **Fire-Control Radar** trailer.
_Avoid_: Platform, launcher

**PPI Radar**:
The circular Plan Position Indicator display on the SAM computer screen used to search, **IFF Identify**, and **Lock** airborne **Threats**.
_Avoid_: Minimap, scanner

**IFF Identification**:
The radar signature analysis step that classifies an unidentified **Radar Contact** (`UNK`) into a specific **Threat** type.
_Avoid_: Scan, inspect

**Fire-Control Radar**:
The dedicated tracking radar dish at a **SAM Battery** that slews toward a **Threat** during acquisition and maintains a **Lock**.
_Avoid_: Dish, scanner

**Launch Tube**:
An individual missile canister on a **SAM Battery** that tracks its own ready, reloading, or empty state.
_Avoid_: Slot, magazine

**Interceptor**:
A long-range supersonic surface-to-air missile launched from a **SAM Battery** toward a **Lock**.
_Avoid_: Rocket, shot, projectile

**Lock**:
A confirmed target track achieved after **Fire-Control Radar** acquisition, producing a **Firing Solution** for **Interceptors**.
_Avoid_: Selection, highlight

**Firing Solution**:
The range, bearing, altitude, closing rate, and envelope validity computed for a **Lock**.
_Avoid_: Aim info, stats

### Progression & Economy

**Wave**:
A discrete assault of long-range airborne **Threats** and **Hostile Ground Squads** followed by a **Resupply Phase**.
_Avoid_: Level, round, stage

**Defense Credits**:
Tactical funds awarded for destroying **Threats**, spent during a **Resupply Phase** on **City Core** repairs and upgrades.
_Avoid_: Gold, points, money

**Resupply Phase**:
The tactical intermission after clearing a **Wave** during which the **SAM Operator** restores **City Core** integrity, reloads **Launch Tubes**, and upgrades **SAM Battery**, **CIWS**, or radar performance.
_Avoid_: Shop, menu
