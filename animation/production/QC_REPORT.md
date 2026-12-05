# DUSK FIELD — QC report

## Delivery spec (ffprobe, `production/qc_probe.json`)

| Check | Target | Result |
|---|---|---|
| Resolution | 1920×1080 | 1920×1080 ✔ |
| Frame rate | 24 fps | 24/1 ✔ |
| Frames | 527 (timeline length) | 527 ✔ |
| Duration | 21.958 s | 21.958 s video, 21.958 s audio ✔ |
| Audio | Stereo, synced | AAC, muxed from `sound_design.wav` (48 kHz) ✔ |

The animatic (`delivery/animatic_pencil_test.mp4`) has the same timeline: 527 frames at 24 fps with the same audio. A ≈2–3-minute run of `produce.py all` reproduces both files from the source.

## X-sheet integrity (`production/xsheets/`)

- **Every frame resolves:** all 527 timeline frames map to an exposed drawing ID, or a hold of one, on every character layer. They are listed in `xsheet_all_frames.csv` with cut, drawing per layer, impact, effects, background mode and camera.
- **Cut lengths:** assembly fails if any track runs past its cut's length. No track does in this build.
- **No line boil on holds:** drawing IDs are unique and sequential (`C11_REN_004`). Rendering is seeded by ID, so a held drawing is pixel-identical across its exposure.
- **No interpolation:** nothing is interpolated between timeline frames. A frame changes only where the X-sheet exposes a new drawing, effect frame or camera position.

## Static motion QC (`production/xsheets/qc_static.json`)

This QC was automated over every pair of consecutive drawings. Its checks were:

- planted-foot drift (sliding)
- unreachable planted feet (floating, which IK would hide)
- hip jumps across cuts (teleporting)

The pass ends with **0 unresolved issues and 27 notes**. Every note was reviewed and is intentional:

- **24 planted-foot moves:** skids and slide-steps, each motivated by an impact or a deliberate footwork step and backed by dust or skid audio:
  - Kaga's skids in C03, C04 and C12
  - Ren's slide-steps in C03 and C04
  - the stance settles in C01
- **3 hip jumps across cuts:** each is a cut on action while the body is moving fast. Continuity holds in screen direction and pose; only the in-flight position advances.
  - C02→C03 Kaga 0.35 m (mid-dash)
  - C06→C07 Ren 0.35 m (landing hop into the kick)
  - C07→C08 Ren 0.50 m (mid-throw)

Unreachable planted feet no longer occur. The skeleton lowers the hip until any planted foot is reachable, so planted feet never float.

## Photosensitivity and flashing (`production/qc_flash.json`)

The check measures full-frame mean relative luminance per frame and counts general flashes in every 24-frame window. A transition is a frame-to-frame change of at least 0.10 with the darker state below 0.80; a flash is a pair of opposing transitions. This is a simplified version of WCAG 2.3.1: it uses the full-frame mean, not the 341×256 px area rule. Because of that, small local flashes are not measured separately.

| Check | Limit | Result |
|---|---|---|
| General flashes per second (max) | ≤ 3 | **1** (the C11 impact run, frames 390–394) ✔ |
| Flash transitions, whole film | — | 7 |
| Saturated red area (max) | < 25% of screen | 0.00005% ✔ |

The impact frames are spread out on purpose; there is no repetitive strobing:

- C11 impacts: negative (f3), accent (f4–5), ink (f6), with no repeat.
- C08 impact: a single wall frame.

The red accent in C11 is a few small shards, not a full-screen red flash.

## Visual review

Every cut was reviewed through these outputs:

- per-cut contact sheets (`src/review.py`)
- the storyboard
- key, smear and impact stills
- the two final contact sheets (`production/final_contact_sheet_01/02.png`)

The defects found in review and fixed are listed below.

**Characters and drawing**
- **Hair reading as a mask over the face.** Hair was redrawn as a skull cap from the forehead to the nape.
- **Near-arm draw order and airborne foot orientation.** Both were fixed.
- **C08–C10 walk stride produced a backward foot.** The stride logic was fixed; C10 now starts from the walk's end pose.
- **C03 hook clipped Ren's head.** The follow-through was raised.
- **C05 stomp contact read as kneeling.** The hip was raised.

**Secondary motion and effects**
- **Scarf too stiff, standing upward.** It now has more gravity and a thinner ribbon.
- **Dust masses too large, read as boulders, hid Kaga.** Puffs are now smaller and more numerous, split into layers behind and in front of the characters.
- **Ground cracks ran as long horizontal streaks.** They were shortened and spread in depth.

**Staging and continuity**
- **C12 flight read as stumbling.** The trajectory is now higher and more horizontal.
- **C12 had Ren missing while in frame.** A held Ren layer was added.
- **C02 foot lingered at the frame edge, and C02→C03 had a 1.2 m jump.** C02 was retimed to 23 frames and the hips were matched.

**Framing**
- **C05 and C10 too small, C09 not close enough.** The camera was reframed.
- **C01/C13 too wide.** The framing was tightened.
- **C13 cut off Kaga's head at the right edge.** The camera was re-centred.

## Known limitations (not defects of the build, limits of the method)

The full list is in `README.md` under "Not implemented or approximated". In short:

- The frames are drawn procedurally from authored poses, not by hand.
- Inbetweens are computed.
- Turnaround views are approximated from a profile rig.
- Faces and hands are minimal.
- The audio is synthesized.
