# DUSK FIELD — production notes

**Format:** 1920×1080, 16:9, 24 fps fixed timeline. The film is 527 timeline frames (21.96 s) across 13 cuts.

**Style:**
- Minimalist 2D, organic ink line, flat colour, one hard-edged shadow tone per material.
- Static paper grain.
- Non-graphic violence: no blood, no injuries, no text on screen.

## Premise

At dusk, two fighters meet on an empty dirt field. The field has a broken concrete wall and a line of power poles.

- **Ren** wins through economy.
- **Kaga** fights through momentum and enjoys the fight more than the result.

The fight ends in mutual respect. Kaga lies on his back laughing, and Ren lowers his guard and nods.

## Characters (locked models: `src/characters.py`, sheets in `production/`)

| | Ren | Kaga |
|---|---|---|
| Build | 1.84 m, long-limbed, narrow | 1.74 m, broad, heavy limbs |
| Design | Navy long coat (#2F3649), off-white scarf, spiky black hair, grey-blue eyes | Sleeveless rust jacket (#B8562F), off-white forearm wraps and sash, topknot, amber eyes |
| Silhouette | Tall vertical, scarf trailing | Wide triangle, topknot |
| Movement language | Small exact steps, upright guard. Short anticipation, fast release. Open-palm strikes. Settles quickly. Never wastes motion. | Wide heavy stance, big wind-ups held on threes. Momentum carries through. Skids instead of stopping. Grins when hit. |
| Secondary motion | Scarf (8-link verlet chain, its own layer on twos) and coat tail (tied to the body drawing) | Sash (4-link chain) |

## Fight structure

| Phase | Cuts | Beat |
|---|---|---|
| 1 Establishment | C01 | Geography, distance and both movement personalities in one locked wide |
| 2 Initial exchange | C02–C03 | Kaga's charge, read in a foot. Hook, duck, palm counter. |
| 3 Escalation | C04–C06 | Ren's combination; Kaga absorbs it. Stomp cracks the field, hammer-fist craters it. Ren is pushed toward the wall. |
| 4 Reversal | C07–C08 | Ren's high kick is caught (11-frame hold) and he is thrown into the wall. This is the lowest point. |
| 5 Climax | C09–C12 | Silence in the ECU, then a 7-frame mirrored hold. Ren springs off the wall. Cross-counter on ones with three impact frames. Kaga flies. |
| 6 Aftermath | C13 | Same framing as C01; the damage stays. Ren lowers his arm, Kaga laughs and lies back. Cut to black. |

Intensity is deliberately uneven. The film has three holds of stillness:

- the catch (C07)
- the ECU (C09)
- the mirrored coil (C10)

The only sustained on-ones passage is the C10 launch into C11.

## Shot list (E-konte summary; full boards in `delivery/storyboard.pdf`)

| Cut | Frames | Len | Shot | Camera | Action | Purpose |
|---|---|---|---|---|---|---|
| C01 | 1–64 | 64 | Wide establishing, eye level | Locked wide, imperceptible push-in | Ren breathes. Kaga rolls his neck, uncrosses his arms and drops into a wide stance. Ren answers with one small step into guard. | Place, distance, two movement personalities |
| C02 | 65–87 | 23 | Ground-level close-up of Kaga's rear foot | Locked, 0.3 m above ground | Heel lifts, weight compresses, the foot grinds and explodes out of frame (smear) | Whole charge read in a foot; cut on action |
| C03 | 88–135 | 48 | Medium-wide side tracking | Tracks Kaga's arrival, eases back to frame both | Wide hook; Ren ducks under the smear, uncoils, heel-of-palm to the ribs. Kaga skids back, grins. | First action → reaction → counter |
| C04 | 136–179 | 44 | Medium, slightly low | Static, then push-in with 2° roll toward the kick | Two slide-steps; strikes to the guard, then the body; push-kick into crossed forearms. Kaga slides, smiles. | Ren's initiative; Kaga's toughness reframes the fight |
| C05 | 180–219 | 40 | Wide-medium, low | Slow push-in during knee lift, locked at stomp; shake | Knee lift on threes, hold, stomp on ones. Crack, ring, dust. The shock pops Ren off the ground. | Escalation by scale; first permanent damage |
| C06 | 220–259 | 40 | Ground-level low angle | Locked, 0.25 m high; shake | Crouch, leap, double hammer-fist. Ren hops back toward the wall. Crater, debris. | Kaga's power peaks; sets up the wall |
| C07 | 260–285 | 26 | Medium close side | Push-in to the kick, hold on the catch, pan with the throw | High kick caught. 11 frames of stillness. Grin. Haul and throw. | Reversal: the opening was bait |
| C08 | 286–333 | 48 | Wide, wall left | Locked wide; shake on the return frame | Back-first into the wall (environmental impact frame). Cracks and chips. Slides down to sitting. Kaga walks in (3 steps). | Lowest point; the wall damage persists |
| C09 | 334–369 | 36 | ECU on Ren's face | Locked; flat concrete behind | Eyes closed. A breath. Eyes open and harden; the head lifts. | The decision is made in the face |
| C10 | 370–387 | 18 | Wide, low | Locked; background collapses to directional lines on the launch | Crouch, foot to the wall; Kaga winds back. 7 frames of total stillness. Both launch on the same frame. | Symmetry, commitment; the wall becomes a weapon |
| C11 | 388–403 | 16 | Medium, low, dutch 4° | Locked with roll; strongest shake | On ones: approach, double smear, contact. Impact frames: negative space, red accent, rough ink. Kaga folds and leaves frame right. | The single strongest moment |
| C12 | 404–443 | 40 | Wide tracking | Tracks right with Kaga, eases to a stop | Flight, back-first landing, bounce, back skid, props up on his hands, laughs | The momentum transfer reads all the way through |
| C13 | 444–527 | 84 | Wide, C01 framing | Locked bookend; last 12 frames black | Ren lowers his arm and draws his foot in. Kaga laughs and lies back, arm over his eyes. Dust settles; damage remains. | Release and clear outcome: respect, not cruelty |

Screen direction is held throughout: Ren on the left facing right, Kaga on the right facing left. The axis is never crossed. The geography established in C01 and C08 (the wall at screen-left, about 6 m from centre) is what makes the C10 wall-spring readable.

## Exposure plan

The film has 236 drawings across both character layers. Timing is mixed deliberately:

| Exposure | Drawings | Used for |
|---|---|---|
| Ones | 57 | Accelerations, contacts, smears, the C10–C11 climax |
| Twos | 81 | Controlled movement, walks, recoveries |
| Threes | 33 | Heavy wind-ups (Kaga's knee lift), slow settles |
| Holds (4+ frames) | 65 | Stances, the catch, the ECU, the mirrored coil, the aftermath |

Of those drawings:

- 138 are keys or breakdowns.
- The rest are inbetweens computed from them (see README).
- 13 are smears: swept silhouettes, contour echoes and brush hairs, always exposed on ones.

Impact frames sit on their own layer: 4 designs over 6 timeline frames. Each replaces the whole composite on its frame:

- C08: `wall` — environmental fracture, 2 frames
- C11 f3: `negative` — black ground, white silhouettes
- C11 f4–5: `accent` — charcoal with a few small red shard accents
- C11 f6: `ink` — paper ground, black brush masses and scratch burst

Other layers keep their own exposure:

- **Scarf:** on twos as its own layer. The coat and sash belong to the body drawing.
- **Effects:** usually on ones for the first frames of a burst, then on twos.
  - These are dust, sparks, rings, debris, speed lines, focus lines and wind.
  - Each follows birth → expansion → drift → breakup → dissipation.
- **Camera:** shakes are stepped and decay within 4 frames. They are used only on the C05 stomp, the C06 crater, the C08 wall hit, C11 and the C12 landing.

Detail level follows motion:

- **A** clean drawings at rest
- **B** simplified action drawings
- **C** abstract smear and impact drawings

Ground damage accumulates across cuts and stays to the last frame: the C05 crack, the C06 crater and the C08 wall fracture.

## Sound (`delivery/sound_design.wav`, muxed into the final)

All sound is synthesized procedurally and placed on exact timeline frames per cut.

Layers:
- wind ambience
- steps and skids
- cloth
- whooshes sized to the move
- contacts graded light, mid and heavy
- stomp, smash, wall crash, debris
- breath and grunt textures
- one laugh texture
- a heartbeat in C09
- sparse music: a low drone from C03, taiko-like pulses through C05–C07, a swell into C10, a resolving chord in C13

The ambience ducks to near-silence before the C11 contact, and C09 is almost silent.
