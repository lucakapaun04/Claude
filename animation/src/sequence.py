"""The fight: "DUSK FIELD" — Ren (precise, economical open-hand style) vs Kaga (heavy, wide, aggressive).

Choreography as a physical conversation. Stage: a dry field at dusk with a broken concrete wall
(landmark, left) and utility poles (background). Screen direction is locked for the whole sequence:
Ren on the left facing right, Kaga on the right facing left.

Every drawing is authored here, with its exposure (n = frames held on the 24 fps timeline).
"""
from __future__ import annotations

import numpy as np

from characters import ANKLE as A
from characters import KAGA, REN, Pose, skeleton
from core import Cam
from timeline import Cut, Sequence


# ----------------------------------------------------------------------------------------------
# Approved model poses
# ----------------------------------------------------------------------------------------------
def ren_rest(x):
    return Pose(hip=(x, 0.95), ff=(x + 0.12, A), fb=(x - 0.1, A), hf=(0.05, -0.55), hb=(0.0, -0.55), facing=1,
                lean=1, tw=0.15, gf="open", gb="open", expr="calm", look=0.35)


def ren_stance(x, **kw):
    p = Pose(hip=(x, 0.86), ff=(x + 0.35, A), fb=(x - 0.3, A), hf=(0.42, -0.1), hb=(0.22, -0.18), facing=1,
             lean=6, tw=0.35, gf="open", gb="open", look=0.35, expr="focus")
    return p.at(**kw)


def kaga_rest(x, **kw):
    p = Pose(hip=(x, 0.87), ff=(x - 0.15, A), fb=(x + 0.12, A), hf=(0.2, -0.27), hb=(0.27, -0.2), facing=-1,
             lean=2, tw=0.45, look=0.35, expr="neutral", front=("hf", "hb"))
    return p.at(**kw)


def kaga_stance(x, **kw):
    p = Pose(hip=(x, 0.76), ff=(x - 0.42, A), fb=(x + 0.38, A), hf=(0.32, 0.02), hb=(0.24, -0.04), facing=-1,
             lean=12, bend=0.2, tw=0.5, look=0.35, expr="grin")
    return p.at(**kw)


def aim(m, p: Pose, side, world, extra=(0.0, 0.0)):
    """Set a hand target so the hand lands on a world point (contact accuracy)."""
    sk = skeleton(m, p)
    s = sk["s_" + side]
    d = np.array(world, float) + np.array(extra) - s
    return p.at(**{"h" + side: (p.facing * float(d[0]), float(d[1]))})


def hand_world(m, p: Pose, side="f"):
    return tuple(float(x) for x in skeleton(m, p)["w_" + side])


def heavy_walk(T, start: Pose, steps, stride, base_y=0.86):
    """Kaga's heavy walk, drawings on twos: contact -> down -> passing per step."""
    p = start
    x = p.hip[0]
    front, back = ("ff", "fb")
    for s in range(steps):
        fx = getattr(p, front)[0]
        bx = getattr(p, back)[0]
        new_bx = fx - stride  # facing left: forward is -x
        # passing: back foot swings by the support foot, body rides up
        mid = p.at(hip=(fx + 0.04, base_y + 0.025), **{back: ((bx + fx) / 2 - 0.05, A + 0.12)},
                   lean=5, tw=0.45 if s % 2 == 0 else 0.3)
        T.add(mid, 2, "ib")
        contact = p.at(hip=((fx + new_bx) / 2, base_y - 0.03), **{back: (new_bx, A)}, lean=7)
        T.add(contact.at(key=True), 2, "key")
        down = contact.at(hip=(contact.hip[0] - 0.03, base_y - 0.05), lean=8)
        T.add(down, 2, "bd")
        p = down
        front, back = back, front
    return p


def build() -> Sequence:
    cuts = []

    # ==========================================================================================
    # C01 — ESTABLISHMENT. Wide, eye level. Geography: wall (left), Ren, open ground, Kaga.
    # ==========================================================================================
    c = Cut("C01", 64, shot="Wide establishing shot, eye level", phase="1 Establishment",
            camera="Locked-off wide; imperceptible push-in over 64f (ppm 170 -> 180)",
            action="Ren breathes, still. Kaga rolls his neck, uncrosses his arms and drops heavily into a wide stance. "
                   "Ren answers with a small, exact step into his guard.",
            purpose="Introduce the place, the distance between them and two opposite movement personalities.",
            audio="Wind ambience, distant wire hum. Knuckle crack f26, Ren cloth f34, Kaga heavy plant f46.",
            storyboard_frames=[0, 24, 44, 63])
    c.cam(0, Cam(cx=-1.85, cy=1.45, ppm=170, eye=1.5))
    c.cam(63, Cam(cx=-1.7, cy=1.42, ppm=180, eye=1.5))
    c.add_fx("wind", 0, 64, step=2, x=6.0, n=3)
    R = c.track("REN")
    r0 = ren_rest(-2.2)
    r_in = r0.at(hip=(-2.2, 0.955), sq=1.012, head=-2)
    R.key(r0, 6)
    R.tween(r0, r_in, 1, n=6, end_n=8)
    R.tween(r_in, r0, 1, n=6, end_n=8)
    r_ant = r0.at(hip=(-2.22, 0.91), head=5, expr="focus", look=0.3)
    R.bd(r_ant, 4, "anticipation: chin drops")
    r_bd = Pose(hip=(-2.16, 0.875), ff=(-1.98, A + 0.03), fb=(-2.42, A), hf=(0.25, -0.3), hb=(0.12, -0.36),
                facing=1, lean=4, tw=0.3, gf="open", gb="open", look=0.35, expr="focus")
    R.bd(r_bd, 2, "lead foot slides out")
    rs = ren_stance(-2.2)
    R.tween(r_bd, rs.at(hip=(-2.2, 0.845), hf=(0.45, -0.12)), 1, n=2, end_n=2)
    R.key(rs, 2)
    R.hold_to(64)
    K = c.track("KAGA")
    k0 = kaga_rest(2.3)
    K.key(k0, 10)
    K.add(k0.at(sq=1.012, hip=(2.3, 0.875)), 10, "ib")
    K.key(k0.at(head=-14, look=0.25), 3, "neck roll")
    K.add(k0.at(head=-4, look=0.3), 3, "ib")
    K.key(k0.at(head=12, look=0.4, expr="grin"), 4)
    k_ant = k0.at(hip=(2.3, 0.89), sq=1.02, lean=-4, head=-5, expr="grin")
    K.bd(k_ant, 4, "inhale before the drop")
    k_bd = Pose(hip=(2.25, 0.82), ff=(1.95, A + 0.04), fb=(2.55, A), hf=(0.2, -0.15), hb=(0.25, -0.12), facing=-1,
                lean=8, bend=0.1, tw=0.5, look=0.35, expr="grin")
    K.bd(k_bd, 2, "step out")
    ks = kaga_stance(2.2)
    K.add(ks.at(hip=(2.2, 0.72), bend=0.3, lean=15, key=True), 2, "bd")  # overshoot: weight sinks past the pose
    K.tween(ks.at(hip=(2.2, 0.72), bend=0.3, lean=15), ks, 1, n=2, end_n=2)
    K.hold_to(64)
    c.snd(0, "ambience")
    c.snd(26, "crack_knuckle")
    c.snd(34, "cloth", vol=0.5)
    c.snd(38, "step_light")
    c.snd(42, "cloth", vol=0.7)
    c.snd(44, "step_heavy")
    cuts.append(c)

    # ==========================================================================================
    # C02 — Ground-level close-up of Kaga's rear foot: the anticipation of the first charge.
    # ==========================================================================================
    c = Cut("C02", 23, shot="Ground-level close-up (rear foot and legs)", phase="2 Initial exchange",
            camera="Locked; camera 0.3 m above the ground", storyboard_frames=[0, 12, 20, 21, 22],
            action="Heel lifts, weight compresses, the foot grinds into the dirt and explodes out of frame left.",
            purpose="Tension: the whole charge is read in a foot. Cut on the action.",
            audio="Ambience drops. Gravel grind f4/f12. Burst + ground kick f20.")
    c.cam(0, Cam(cx=2.45, cy=0.42, ppm=560, eye=0.3))
    K = c.track("KAGA")
    K.key(ks, 2)
    kh1 = ks.at(fb=(2.58, A + 0.03), toe_b=18)
    K.add(kh1, 2, "ib")
    kh2 = ks.at(fb=(2.6, A + 0.05), toe_b=30, hip=(2.18, 0.75))
    K.key(kh2, 2)
    kc1 = kh2.at(hip=(2.15, 0.71), lean=18, bend=0.3)
    K.add(kc1, 2, "ib")
    kc2 = kh2.at(hip=(2.12, 0.68), lean=22, bend=0.35, hf=(0.25, -0.05), tw=0.25, expr="shout")
    K.key(kc2, 4, "maximum compression")
    kc3 = kc2.at(fb=(2.6, A + 0.05), toe_b=36, hip=(2.11, 0.675))
    K.add(kc3, 8, "bd", "grind, held")
    k_push = Pose(hip=(1.85, 0.74), lean=34, ff=(1.5, 0.2), fb=(2.6, A + 0.03), toe_b=55, tw=0.6, hf=(-0.2, -0.1),
                  hb=(0.3, -0.25), facing=-1, expr="shout", style="action", look=0.3)
    K.key(k_push, 1, "release")
    k_gone = k_push.at(hip=(0.9, 0.72), lean=38, ff=(0.55, 0.25), fb=(1.55, 0.22), toe_b=0)
    K.smear(k_gone, k_push, "body", 1, echo=[0.35, 0.7], hairs=7)
    K.add(k_gone.at(hip=(0.6, 0.72), ff=(0.2, 0.25), fb=(1.2, 0.28), smear=None), 1, "ib", "leaves frame")
    c.add_fx("dust", 10, 16, step=3, x=2.65, y=0.03, vx=0.4, vy=0.2, size=0.22, n=3, spread=0.2)
    c.add_fx("dust", 20, 22, step=2, ones_until=4, x=2.6, y=0.03, vx=0.9, vy=0.6, size=0.45, n=6, spread=0.6)
    c.add_fx("debris", 20, 12, step=1, x=2.62, y=0.05, vx=1.6, vy=1.6, spread=0.8, n=7, size=0.02)
    c.dmg(20, "crack", x=2.62, size=0.25, n=4)
    c.snd(0, "ambience", vol=0.5)
    c.snd(4, "grind")
    c.snd(12, "grind", vol=0.8)
    c.snd(20, "burst")
    cuts.append(c)

    # ==========================================================================================
    # C03 — First exchange. Kaga's dash + hook; Ren slips under and counters with a palm to the ribs.
    # ==========================================================================================
    c = Cut("C03", 48, shot="Medium-wide side tracking shot", phase="2 Initial exchange",
            camera="Tracks Kaga's arrival (cx 0.0 -> -1.05), eases back to frame both",
            storyboard_frames=[0, 3, 4, 6, 10, 20, 40],
            action="Kaga arrives at full speed with a wide hook. Ren drops under it (smear passes over his head), "
                   "uncoils and plants a heel-of-palm into Kaga's ribs. Kaga skids back, grins.",
            purpose="Establish personalities: brute momentum vs economy. First reaction-and-counter.",
            audio="Dash whoosh f0, heavy plant f1, hook whoosh f3, palm hit f6, skid f7-13.")
    c.cam(0, Cam(cx=0.0, cy=1.0, ppm=270, eye=1.1))
    c.cam(6, Cam(cx=-1.05, cy=1.0, ppm=270, eye=1.1), "out")
    c.cam(30, Cam(cx=-0.65, cy=1.0, ppm=262, eye=1.1))
    K = c.track("KAGA")
    kd0 = Pose(hip=(0.25, 0.72), lean=38, bend=0.1, ff=(-0.25, 0.25), fb=(1.0, 0.3), hf=(-0.3, -0.05), hb=(0.25, -0.2),
               tw=-0.3, facing=-1, expr="shout", style="action", look=0.3)
    K.key(kd0, 1, "dash")
    kd1 = kd0.at(hip=(-0.15, 0.72), lean=34, ff=(-0.85, A), fb=(0.55, 0.18), hf=(-0.38, 0.12), tw=-0.6)
    K.key(kd1, 1, "plant, hook cocked")
    kd2 = kd1.at(hip=(-0.45, 0.74), fb=(0.25, A + 0.03), toe_b=35, hf=(-0.05, 0.25), tw=0.1, lean=28)
    K.bd(kd2, 1, "acceleration")
    khook = kd2.at(hf=(0.55, 0.26), tw=0.9, lean=26, hip=(-0.55, 0.74), front=("hf",))
    K.smear(khook, kd2, "hf", 1, echo=[0.35, 0.65], hairs=6)
    kft = khook.at(hf=(0.5, 0.34), tw=1.0, lean=30, hip=(-0.6, 0.73), expr="grit", smear=None)
    K.key(kft, 2, "follow-through, overextended")
    kc = kft.at(expr="pain", bend=0.45, hip=(-0.57, 0.75))
    K.key(kc, 1, "palm lands")
    kr1 = Pose(hip=(-0.25, 0.78), lean=8, bend=0.7, ff=(-0.7, A), fb=(0.4, A), hf=(0.15, -0.25), hb=(0.2, -0.2),
               tw=0.6, facing=-1, expr="pain", style="action", look=0.35)
    K.key(kr1, 1, "reaction (skid starts)")
    K.add(kr1.at(hip=(0.15, 0.78), ff=(-0.35, A), fb=(0.75, A), lean=6, bend=0.6), 2, "ib", "skid")
    K.add(kr1.at(hip=(0.45, 0.77), ff=(-0.02, A), fb=(1.02, A), lean=8, bend=0.55, style="clean"), 2, "ib", "skid")
    K.add(kr1.at(hip=(0.6, 0.76), ff=(0.15, A), fb=(1.15, A), lean=10, bend=0.45, style="clean"), 2, "ib", "skid")
    ksettle = kaga_stance(0.62, hip=(0.62, 0.7), lean=18, bend=0.4, expr="grit")
    ksettle = ksettle.at(ff=(0.18, A), fb=(1.15, A))
    K.key(ksettle, 4, "settle low")
    kst = kaga_stance(0.62, ff=(0.18, A), fb=(1.15, A))
    K.tween(ksettle, kst, 2, n=3, end_n=4)
    K.add(kst.at(head=-8, expr="grin"), 3, "bd", "grin")
    K.hold_to(48)
    R = c.track("REN")
    R.key(rs.at(expr="fierce"), 1)
    ra = rs.at(hip=(-2.27, 0.81), lean=2, hf=(0.38, -0.12), expr="fierce")
    R.bd(ra, 2, "anticipation")
    rduck = Pose(hip=(-2.1, 0.58), lean=42, bend=0.25, head=8, ff=(-1.85, A), fb=(-2.5, A), hf=(0.22, -0.22),
                 hb=(0.12, -0.3), tw=-0.1, facing=1, expr="fierce", gf="palm", gb="open", look=0.3, style="action")
    R.key(rduck, 1, "duck")
    rcoil = rduck.at(hip=(-2.0, 0.54), lean=44, bend=0.3, hf=(-0.08, -0.36), tw=-0.5)
    R.key(rcoil, 1, "coil under the hook")
    runc = rcoil.at(hip=(-1.75, 0.66), lean=26, ff=(-1.3, A), hf=(0.38, -0.1), tw=0.35, bend=0.1)
    R.smear(runc, rcoil, "hf", 1, hairs=4, note="lunge step")
    rhit = runc.at(hip=(-1.6, 0.7), lean=20, ff=(-1.3, A), fb=(-2.4, A + 0.02), toe_b=25, tw=1.0, smear=None)
    rhit = aim(REN, rhit, "f", (kc.hip[0] - 0.25, kc.hip[1] + 0.3))
    R.key(rhit, 2, "contact")
    contact = hand_world(REN, rhit)
    rft = rhit.at(lean=24, hip=(-1.58, 0.69), hf=(rhit.hf[0] + 0.04, rhit.hf[1]), style="clean")
    R.key(rft, 2, "follow-through")
    rrec = ren_stance(-1.75, expr="fierce")
    R.tween(rft, rrec, 1, n=2, end_n=2)
    R.add(rrec.at(hip=(-1.75, 0.85)), 6, "bd", "settle")
    R.key(rrec, 2)
    R.hold_to(48)
    c.add_fx("spark", 6, 4, step=1, x=contact[0], y=contact[1], dx=1, dy=0, size=0.35, n=7)
    c.add_fx("ring", 6, 6, step=1, x=contact[0], y=contact[1], r=0.45, w=4)
    for i, f in enumerate((7, 9, 11)):
        c.add_fx("dust", f, 14, step=2, x=-0.6 + i * 0.38, y=0.03, vx=0.7, vy=0.3, size=0.3, n=3, spread=0.3)
    c.add_fx("dust", 1, 14, step=2, x=-0.85, y=0.03, vx=-0.4, vy=0.3, size=0.3, n=3)
    c.snd(0, "whoosh", vol=0.8)
    c.snd(1, "step_heavy")
    c.snd(3, "whoosh_big")
    c.snd(5, "whoosh", vol=0.5, pitch=1.4)
    c.snd(6, "hit_mid")
    c.snd(7, "skid", dur=7)
    c.snd(14, "step_heavy", vol=0.6)
    c.snd(16, "cloth", vol=0.5)
    c.snd(40, "huff")
    cuts.append(c)

    # ==========================================================================================
    # C04 — Ren's flurry: palm, palm, push-kick. Kaga blocks all three and slides.
    # ==========================================================================================
    c = Cut("C04", 44, shot="Medium shot, slightly low", phase="3 Escalation",
            camera="Static, push-in from f14 (ppm 300 -> 320) with a 2 deg roll toward the kick",
            storyboard_frames=[0, 4, 7, 12, 18, 20, 22, 40],
            action="Ren closes the distance in two slide-steps, strikes the guard, the body, then chambers and drives "
                   "a push-kick into Kaga's crossed forearms. Kaga slides but absorbs everything — and smiles.",
            purpose="Ren takes initiative; escalation of speed and camera. Kaga's toughness reframes the fight.",
            audio="Steps f2/f4, slaps f7/f12, kick whoosh f20, heavy block f21, skid.")
    c.cam(0, Cam(cx=-0.55, cy=1.05, ppm=300, eye=0.9))
    c.cam(14, Cam(cx=-0.55, cy=1.05, ppm=300, eye=0.9))
    c.cam(21, Cam(cx=-0.45, cy=1.05, ppm=320, eye=0.9, rot=-2), "out")
    c.cam(43, Cam(cx=-0.4, cy=1.05, ppm=322, eye=0.9, rot=-2))
    c.shake(21, 5, 3)
    K = c.track("KAGA")
    kg = kst.at(hf=(0.3, 0.14), hb=(0.26, 0.1), expr="grin", head=-4)
    R = c.track("REN")
    r = rrec
    R.key(r, 2)
    rs1 = r.at(hip=(-1.35, 0.82), ff=(-0.95, A), fb=(-1.95, A + 0.02), toe_b=20, lean=10)
    R.key(rs1, 2, "slide-step")
    rs2 = rs1.at(hip=(-0.75, 0.84), ff=(-0.4, A), fb=(-1.15, A), toe_b=0)
    R.key(rs2, 2, "gather step")
    kg_hand = hand_world(KAGA, kg)
    rj1 = aim(REN, rs2.at(hip=(-0.62, 0.84), lean=14, tw=0.9, gf="palm"), "f", (kg_hand[0] - 0.08, kg_hand[1]))
    R.key(rj1, 1, "palm 1")
    R.add(rj1.at(lean=15), 2, "hold", "contact")
    rret = rs2.at(hip=(-0.68, 0.84), hf=(0.3, -0.1), tw=0.4)
    R.add(rret, 1, "ib")
    rch2 = rret.at(tw=-0.3, hb=(0.05, -0.22), hf=(0.32, -0.05))
    R.bd(rch2, 1, "chamber rear hand")
    kblk = kg.at(hf=(0.22, -0.16), hb=(0.24, 0.1))
    rj2 = aim(REN, rch2.at(tw=-0.9, lean=16, hip=(-0.6, 0.83), gb="palm"), "b",
              (hand_world(KAGA, kblk)[0] - 0.08, hand_world(KAGA, kblk)[1] + 0.02))
    R.key(rj2, 1, "palm 2")
    R.add(rj2.at(lean=17), 2, "hold", "contact")
    rret2 = rch2.at(tw=0.3, hb=(0.2, -0.18), lean=8)
    R.tween(rj2, rret2, 1, n=1, end_n=1)
    kx = kg.at(hf=(0.3, -0.04), hb=(0.33, 0.04), front=("hf", "hb"), expr="grit")
    rch = rret2.at(hip=(-0.8, 0.86), lean=-8, ff=(-0.45, 0.6), hf=(0.25, 0.0), hb=(0.2, -0.1), front=("ff", "hf"),
                   gf="open", gb="open")
    R.key(rch, 2, "knee chamber")
    rch_b = rch.at(hip=(-0.85, 0.87), ff=(-0.55, 0.7), lean=-14)
    R.bd(rch_b, 2, "deeper chamber")
    kick_tgt = (hand_world(KAGA, kx.moved(0.0))[0] + 0.02, hand_world(KAGA, kx)[1] - 0.05)
    rk = rch_b.at(ff=kick_tgt, lean=-20, hip=(-0.8, 0.86), style="action")
    R.smear(rk, rch_b, "ff", 1, echo=[0.4], hairs=6)
    R.key(rk.at(style="clean", smear=None), 3, "contact")
    R.add(rch.at(ff=(-0.6, 0.55), lean=-6), 2, "ib", "recoil")
    rland = ren_stance(-0.85, expr="fierce")
    R.add(rland.at(hip=(-0.85, 0.83)), 2, "bd", "foot down")
    R.key(rland, 6)
    R.add(rland.at(hip=(-0.85, 0.865), sq=1.01), 8, "ib", "breath")
    R.hold_to(44)
    K.key(kg, 7)
    K.add(kg.at(hf=(0.25, 0.17), hip=(0.65, 0.76)), 3, "bd", "block jolt")
    K.add(kg, 2, "ib")
    K.key(kblk, 1, "elbow drops to block")
    K.add(kblk.at(hip=(0.66, 0.765), hf=(0.2, -0.14)), 2, "bd", "jolt")
    K.add(interp_safe(kblk, kx, 0.5), 2, "ib")
    K.key(kx, 4, "cross guard")
    K.key(kx.moved(0.13).at(lean=8, style="action"), 1, "kick lands: slide")
    K.add(kx.moved(0.25).at(lean=7), 1, "ib", "skid")
    K.add(kx.moved(0.33).at(lean=9), 2, "ib", "skid")
    K.add(kx.moved(0.37).at(lean=11), 3, "ib", "skid")
    kopen = kaga_stance(0.99, hf=(0.28, -0.05), expr="grin")
    K.tween(kx.moved(0.37), kopen, 2, n=3, end_n=3)
    K.hold_to(44)
    c.add_fx("spark", 7, 3, step=1, x=kg_hand[0] - 0.05, y=kg_hand[1], size=0.22, n=5)
    kb_hand = hand_world(KAGA, kblk)
    c.add_fx("spark", 12, 3, step=1, x=kb_hand[0] - 0.05, y=kb_hand[1], size=0.22, n=5)
    c.add_fx("spark", 21, 4, step=1, x=kick_tgt[0], y=kick_tgt[1], size=0.4, n=8)
    c.add_fx("ring", 21, 7, step=1, x=kick_tgt[0], y=kick_tgt[1], r=0.6, w=5)
    c.add_fx("dust", 21, 18, step=2, x=0.95, y=0.03, vx=1.0, vy=0.3, size=0.35, n=4)
    c.add_fx("dust", 4, 12, step=2, x=-0.4, y=0.03, vx=0.3, vy=0.2, size=0.2, n=2)
    c.snd(2, "step_light")
    c.snd(4, "step_light")
    c.snd(6, "whoosh", vol=0.5, pitch=1.5)
    c.snd(7, "hit_light")
    c.snd(11, "whoosh", vol=0.5, pitch=1.6)
    c.snd(12, "hit_light", pitch=1.1)
    c.snd(16, "cloth", vol=0.6)
    c.snd(20, "whoosh_big", vol=0.8)
    c.snd(21, "hit_heavy")
    c.snd(21, "skid", dur=6)
    c.snd(36, "huff")
    cuts.append(c)

    # ==========================================================================================
    # C05 — Kaga's stomp: slow, enormous anticipation; the ground answers and throws Ren off balance.
    # ==========================================================================================
    c = Cut("C05", 40, shot="Wide-medium, low camera", phase="3 Escalation",
            camera="Slow push-in during the knee lift (ppm 212 -> 224), locked at the stomp; shake f17",
            storyboard_frames=[0, 9, 15, 17, 19, 22, 39],
            action="Kaga raises his knee on threes, holds at the top, then drives the foot down on ones. Crack, ring, "
                   "dust. The shock pops Ren off the ground; he hops back and recovers.",
            purpose="Escalation through scale and environment; first permanent damage to the field.",
            audio="Cloth f6, sound dip f12-16, stomp boom f17, Ren lands f21.")
    c.cam(0, Cam(cx=0.05, cy=1.0, ppm=250, eye=0.6))
    c.cam(16, Cam(cx=0.1, cy=0.98, ppm=264, eye=0.6), "inout")
    c.shake(17, 10, 4)
    K = c.track("KAGA")
    k = kopen
    K.key(k, 3)
    k1 = k.at(hip=(1.08, 0.8), lean=4, tw=0.4)
    K.add(k1, 3, "bd", "weight to the rear foot")
    k2 = k1.at(ff=(0.78, 0.35), hip=(1.12, 0.84), hf=(0.12, 0.3), hb=(0.06, 0.26), lean=0)
    K.add(k2, 3, "ib")
    k3 = k2.at(ff=(0.72, 0.62), hip=(1.13, 0.88), lean=-6, hf=(0.02, 0.5), hb=(-0.04, 0.46), expr="shout",
               front=("ff", "hf"))
    K.key(k3, 3, "knee high")
    k4 = k3.at(hip=(1.13, 0.9), ff=(0.72, 0.66), sq=1.02)
    K.key(k4, 4, "top: maximum preparation (hold)")
    k5 = k4.at(ff=(0.7, 0.25), hip=(1.05, 0.8), hf=(0.15, 0.0), hb=(0.1, -0.05), style="action", lean=8, sq=1.0)
    K.add(k5, 1, "bd", "drive")
    k6 = k5.at(ff=(0.68, A), hip=(1.03, 0.71), lean=16, bend=0.3, hf=(0.2, -0.45), hb=(0.15, -0.4), front=("hf",))
    K.key(k6, 3, "STOMP contact")
    kst2 = kaga_stance(1.0, ff=(0.68, A), fb=(1.38, A))
    K.tween(k6.at(style="clean"), kst2, 2, n=2, end_n=4)
    K.add(kst2.at(head=-6, expr="grin"), 3, "bd")
    K.hold_to(40)
    R = c.track("REN")
    R.key(rland, 10)
    R.add(rland.at(hip=(-0.86, 0.83), expr="focus", head=3), 7, "bd", "reads the knee")
    rlift = Pose(hip=(-0.88, 0.95), ff=(-0.52, 0.15), fb=(-1.15, 0.14), lean=-8, hf=(0.3, 0.15), hb=(0.1, 0.12),
                 facing=1, gf="open", gb="open", expr="surprise", style="action", tw=0.3, look=0.35)
    R.key(rlift, 1, "shock lifts him")
    rhop = rlift.at(hip=(-1.15, 1.0), ff=(-0.82, 0.22), fb=(-1.45, 0.18), lean=-4)
    R.add(rhop, 2, "ib")
    rl = Pose(hip=(-1.42, 0.74), ff=(-1.1, A), fb=(-1.78, A), lean=12, bend=0.2, hf=(0.35, -0.05), hb=(0.2, -0.15),
              facing=1, gf="open", gb="open", expr="fierce", tw=0.35, look=0.35)
    R.key(rl, 2, "landing compression")
    rs3 = ren_stance(-1.45, expr="fierce")
    R.tween(rl, rs3, 1, n=2, end_n=2)
    R.hold_to(40)
    c.dmg(17, "crack", x=0.68, size=0.8, n=7)
    c.add_fx("ring", 17, 12, step=1, under=True, x=0.68, y=0, r=3.6, ground=True, w=6)
    c.add_fx("dust", 17, 24, step=2, ones_until=6, x=0.68, y=0.03, vx=0.0, vy=0.8, size=0.9, n=7, spread=2.5)
    c.add_fx("debris", 17, 16, step=2, ones_until=6, x=0.68, y=0.05, vy=2.6, spread=1.5, n=9, size=0.04)
    c.add_fx("dust", 21, 14, step=2, x=-1.45, y=0.03, vx=-0.5, vy=0.2, size=0.25, n=3)
    c.snd(6, "cloth", vol=0.6)
    c.snd(12, "dip", dur=5)
    c.snd(17, "stomp")
    c.snd(18, "rumble", dur=14)
    c.snd(21, "step_light")
    c.snd(24, "cloth", vol=0.4)
    cuts.append(c)

    # ==========================================================================================
    # C06 — Hammer fist. Kaga leaps; Ren retreats; the ground explodes where he stood.
    # ==========================================================================================
    c = Cut("C06", 40, shot="Ground-level low angle", phase="3 Escalation",
            camera="Camera 0.25 m high; locked. Shake f8.",
            storyboard_frames=[0, 4, 6, 7, 8, 12, 39],
            action="Kaga crouches and leaps with both fists overhead. Ren reads it and hops back toward the wall. "
                   "The double hammer fist craters the field; debris rains.",
            purpose="Kaga's power peaks; Ren is pushed toward the wall (sets up the reversal).",
            audio="Leap whoosh f4, falling whoosh f7, ground smash f8, debris rattle f9-24, Ren steps f5/f8.")
    c.cam(0, Cam(cx=-1.1, cy=1.25, ppm=225, eye=0.25))
    c.cam(39, Cam(cx=-1.3, cy=1.22, ppm=230, eye=0.25))
    c.shake(8, 13, 5)
    K = c.track("KAGA")
    K.key(kst2, 2)
    kl0 = kst2.at(hip=(1.05, 0.62), lean=30, bend=0.3, hf=(-0.2, -0.38), hb=(-0.15, -0.38), expr="shout", toe_b=20)
    K.key(kl0, 2, "crouch")
    kl1 = Pose(hip=(0.45, 1.25), ff=(0.35, 0.58), fb=(0.95, 0.66), lean=-12, bend=-0.3, hf=(0.0, 0.55),
               hb=(-0.05, 0.5), facing=-1, expr="shout", style="action", tw=0.3, look=0.3, front=("hf", "hb"))
    K.key(kl1, 1, "leap")
    kl2 = kl1.at(hip=(-0.25, 1.55), ff=(-0.38, 0.95), fb=(0.3, 0.92), lean=-18, bend=-0.4, hf=(-0.1, 0.52),
                 hb=(-0.15, 0.48), style="clean")
    K.key(kl2, 2, "apex: arched")
    kl3 = kl2.at(hip=(-0.85, 1.2), lean=30, bend=0.1, ff=(-1.0, 0.5), fb=(-0.4, 0.55), hf=(0.5, -0.1),
                 hb=(0.45, -0.12), style="action")
    K.smear(kl3, kl2, "hf", 1, echo=[0.5], hairs=7)
    kl4 = Pose(hip=(-1.05, 0.62), lean=55, bend=0.35, ff=(-1.3, A), fb=(-0.55, A), facing=-1, expr="shout",
               style="action", tw=0.3, look=0.3, front=("hf", "hb"))
    kl4 = aim(KAGA, kl4, "f", (-1.72, 0.1))
    kl4 = aim(KAGA, kl4, "b", (-1.68, 0.12))
    K.key(kl4, 3, "SMASH contact")
    kl5 = kl4.at(lean=50, expr="grit", style="clean", hip=(-1.05, 0.64))
    kl5 = aim(KAGA, kl5, "f", (-1.72, 0.1))
    kl5 = aim(KAGA, kl5, "b", (-1.68, 0.12))
    K.add(kl5, 14, "bd", "recover in the crater")
    kl6 = aim(KAGA, kl5.at(hip=(-1.05, 0.65), sq=1.01), "f", (-1.72, 0.1))
    kl6 = aim(KAGA, kl6, "b", (-1.68, 0.12))
    K.add(kl6, 15, "ib", "breath")
    R = c.track("REN")
    R.key(rs3, 4)
    R.add(rs3.at(head=-8, expr="focus"), 1, "bd", "looks up")
    rb1 = rs3.at(hip=(-1.72, 0.86), ff=(-1.25, A + 0.08), lean=-6, head=-8)
    R.key(rb1, 2, "back-step")
    rb2 = Pose(hip=(-2.45, 0.98), ff=(-2.1, 0.2), fb=(-2.75, 0.18), lean=-2, hf=(0.35, 0.0), hb=(0.2, -0.05),
               facing=1, gf="open", gb="open", expr="fierce", tw=0.35, look=0.35, style="action")
    R.add(rb2, 1, "ib", "hop")
    rb3 = Pose(hip=(-3.0, 0.76), ff=(-2.75, A), fb=(-3.4, A), lean=12, hf=(0.3, 0.15), hb=(0.25, 0.2),
               facing=1, gf="open", gb="open", expr="fierce", tw=0.35, look=0.35)
    R.key(rb3, 2, "land")
    rb4 = rb3.at(hip=(-3.05, 0.72), bend=0.15)
    R.add(rb4, 4, "bd", "shield from debris")
    rs4 = ren_stance(-3.1, expr="fierce")
    R.tween(rb4, rs4, 2, n=2, end_n=2)
    R.hold_to(40)
    c.dmg(8, "crater", x=-1.72, size=0.55, n=8)
    c.add_fx("ring", 8, 12, step=1, under=True, x=-1.72, y=0, r=4.2, ground=True, w=7)
    c.add_fx("dust", 8, 30, step=2, ones_until=6, x=-1.72, y=0.03, vx=0.0, vy=1.1, size=1.25, n=8, spread=3.0)
    c.add_fx("debris", 8, 32, step=2, ones_until=8, x=-1.72, y=0.08, vy=4.2, spread=2.4, n=14, size=0.07)
    c.add_fx("dust", 8, 14, step=2, x=-3.0, y=0.03, vx=-0.4, vy=0.2, size=0.25, n=3)
    c.snd(0, "huff", vol=0.7)
    c.snd(4, "whoosh_big", vol=0.7)
    c.snd(5, "step_light")
    c.snd(7, "whoosh_big")
    c.snd(8, "smash")
    c.snd(9, "debris", dur=16)
    c.snd(8, "step_light", vol=0.5)
    cuts.append(c)

    # ==========================================================================================
    # C07 — REVERSAL. Ren seizes the opening with a high kick... Kaga catches it.
    # ==========================================================================================
    c = Cut("C07", 26, shot="Medium close side shot", phase="4 Reversal",
            camera="Push-in to the kick (ppm 360 -> 380), hold during the catch, pan left with the throw",
            storyboard_frames=[0, 4, 6, 7, 13, 20, 23, 25],
            action="Ren steps in and fires a high kick at the crouched head. Kaga's hand comes up and catches the "
                   "ankle. Eleven frames of stillness. Kaga's grin. He hauls Ren up and hurls him toward the wall.",
            purpose="Surprise and reversal: the opening was bait. Stillness before violence.",
            audio="Kick whoosh f6, catch slap f7, near-silence f8-17 (only wind), grunt f18, throw whoosh f22.")
    c.cam(0, Cam(cx=-2.1, cy=1.1, ppm=360, eye=1.0))
    c.cam(7, Cam(cx=-1.95, cy=1.1, ppm=382, eye=1.0), "out")
    c.cam(17, Cam(cx=-1.95, cy=1.1, ppm=382, eye=1.0))
    c.cam(25, Cam(cx=-2.6, cy=1.2, ppm=360, eye=1.0), "in2")
    c.scarf_step = 3
    K = c.track("KAGA")
    K.add(kl6, 2, "hold")
    kr1 = aim(KAGA, kl6.at(hip=(-1.05, 0.68), lean=36, head=-12), "b", (-1.68, 0.12)).at(hf=(0.3, -0.32))
    K.add(kr1, 3, "bd", "rising")
    kr2 = kr1.at(hip=(-1.05, 0.72), lean=26, hf=(0.35, -0.02), gf="claw", head=-14)
    K.add(kr2, 2, "ib")
    R = c.track("REN")
    rk0 = rs4.at(hip=(-2.75, 0.84), ff=(-2.4, A), fb=(-3.2, A + 0.03), toe_b=20, lean=12)
    R.key(rk0, 2, "step in")
    rk1 = rk0.at(hip=(-2.45, 0.86), fb=(-2.75, A), ff=(-2.2, A + 0.05), toe_b=0)
    R.add(rk1, 2, "bd", "skip step")
    rk2 = rk1.at(ff=(-2.05, 0.75), hip=(-2.4, 0.88), lean=-12, fb=(-2.75, A), hf=(0.2, 0.08), hb=(0.15, -0.1),
                 front=("ff", "hf"))
    R.key(rk2, 2, "chamber")
    ankle_tgt = (-1.62, 1.12)
    rk3 = rk2.at(ff=ankle_tgt, lean=-26, hip=(-2.3, 0.88), style="action")
    R.smear(rk3, rk2, "ff", 1, echo=[0.45], hairs=6)
    kcatch = aim(KAGA, kr2.at(lean=24, hip=(-1.05, 0.74), gf="fist"), "f", (ankle_tgt[0] + 0.04, ankle_tgt[1] - 0.02))
    rk4 = rk3.at(style="clean", smear=None, expr="fierce")
    R.key(rk4, 6, "kick met")
    R.add(rk4.at(expr="surprise", head=-3), 5, "bd", "realises")
    K.key(kcatch, 6, "CATCH (held)")
    K.add(kcatch.at(expr="grin", head=-18), 5, "bd", "glance up, grin")
    # haul and throw: Ren's ankle stays locked in Kaga's hand
    kp1 = kcatch.at(hip=(-0.95, 0.8), lean=8, tw=-0.4, hf=(0.12, 0.08), hb=(0.2, -0.2), expr="grit", head=0)
    kp2 = kp1.at(hip=(-0.9, 0.82), lean=-6, tw=-0.8, hf=(-0.12, 0.3))
    kp3 = kp2.at(lean=20, tw=0.4, hf=(0.35, 0.42), style="action", expr="shout")
    kp4 = kp3.at(lean=32, tw=0.9, hf=(0.6, 0.12))
    K.key(kp1, 2, "haul")
    K.key(kp2, 2, "wind-up")
    K.bd(kp3, 1, "swing")
    K.smear(kp4, kp3, "hf", 1, hairs=5)
    K.add(kp4.at(smear=None, style="clean"), 2, "bd", "release")
    rp1 = Pose(hip=(-2.05, 0.92), ff=hand_world(KAGA, kp1), fb=(-2.42, A + 0.06), lean=-22, hf=(0.3, 0.1),
               hb=(0.2, 0.2), facing=1, gf="open", gb="open", expr="surprise", tw=0.3, look=0.35, front=("ff",))
    R.key(rp1, 2, "yanked")
    rp2 = rp1.at(hip=(-1.85, 1.1), ff=hand_world(KAGA, kp2), fb=(-2.2, 0.35), lean=-35, hf=(0.25, 0.28),
                 hb=(0.1, 0.32))
    R.key(rp2, 2, "lifted")
    rp3 = rp2.at(hip=(-2.4, 1.38), ff=hand_world(KAGA, kp3), fb=(-2.8, 1.02), lean=-50, style="action", expr="pain")
    R.add(rp3, 1, "ib")
    rp4 = rp3.at(hip=(-2.95, 1.4), ff=(-2.45, 1.55), fb=(-2.75, 1.25), lean=-42)
    R.smear(rp4, rp3, "body", 1, echo=[0.5], hairs=6)
    rp5 = rp4.at(hip=(-3.45, 1.37), ff=(-2.85, 1.2), fb=(-3.05, 0.95), lean=-35, hf=(0.35, 0.25), hb=(0.25, 0.35),
                 smear=None)
    R.add(rp5, 2, "ib", "thrown")
    c.order = ("REN", "KAGA")
    c.add_fx("spark", 7, 3, step=1, x=ankle_tgt[0], y=ankle_tgt[1], size=0.2, n=5)
    c.add_fx("ring", 7, 6, step=1, x=ankle_tgt[0], y=ankle_tgt[1], r=0.35, w=3)
    c.snd(0, "step_light")
    c.snd(2, "step_light")
    c.snd(6, "whoosh", pitch=1.2)
    c.snd(7, "catch")
    c.snd(8, "dip", dur=10)
    c.snd(13, "cloth", vol=0.3)
    c.snd(18, "grunt")
    c.snd(22, "whoosh_big")
    cuts.append(c)

    # ==========================================================================================
    # C08 — The wall. Ren crashes into the concrete (impact frame), slides down; Kaga approaches.
    # ==========================================================================================
    c = Cut("C08", 48, shot="Wide shot, wall left, Kaga right", phase="4 Reversal",
            camera="Locked wide; shake on the return frame f6",
            storyboard_frames=[0, 2, 3, 4, 6, 12, 20, 40],
            action="Ren flies back-first into the wall. Environmental impact frame. Cracks, falling chips. He slides "
                   "down and sits, head down. Kaga recovers, rolls his shoulder and walks toward him.",
            purpose="Lowest point for the protagonist; the field remembers it (wall damage persists).",
            audio="Air rush f0, WALL CRASH f3, crumble f4-14, slide scrape f7, sit thud f13, footsteps from f25.")
    c.cam(0, Cam(cx=-3.35, cy=1.35, ppm=185, eye=1.4))
    c.shake(6, 12, 5)
    R = c.track("REN")
    rw0 = rp5.at(hip=(-3.95, 1.33), ff=(-3.35, 1.15), fb=(-3.55, 0.9), lean=-35, style="action", expr="pain")
    R.add(rw0, 1, "ib")
    rw1 = rw0.at(hip=(-4.6, 1.25), ff=(-4.0, 1.1), fb=(-4.2, 0.85), lean=-30, style="rough")
    R.smear(rw1, rw0, "body", 1, echo=[0.5], hairs=6)
    rw2 = rw1.at(hip=(-5.15, 1.15), ff=(-4.58, 1.0), fb=(-4.75, 0.75), bend=-0.3, smear=None)
    R.add(rw2, 1, "ib")
    rw3 = Pose(hip=(-5.3, 1.05), lean=-18, bend=-0.5, sq=0.92, ff=(-4.75, 0.85), fb=(-4.9, 0.6), hf=(0.45, 0.15),
               hb=(0.4, 0.3), facing=1, gf="open", gb="open", expr="pain", style="rough", tw=0.3, look=0.35)
    R.key(rw3, 3, "WALL contact (+2f impact)")
    rw4 = rw3.at(hip=(-5.25, 1.02), lean=10, bend=0.3, sq=1.0, head=20, hf=(0.25, -0.1), hb=(0.2, -0.05),
                 ff=(-4.8, 0.6), fb=(-4.95, 0.45), style="action")
    R.key(rw4, 1, "rebound")
    R.add(rw4.at(hip=(-5.3, 0.85), ff=(-4.8, 0.35), fb=(-4.95, 0.25), head=24, style="clean"), 2, "ib", "slide")
    R.add(rw4.at(hip=(-5.32, 0.62), ff=(-4.82, 0.15), fb=(-4.95, 0.12), head=26, style="clean"), 2, "ib", "slide")
    rsit0 = Pose(hip=(-5.33, 0.4), ff=(-4.8, A), fb=(-4.95, A), lean=-12, head=26, hf=(0.25, -0.3), hb=(0.2, -0.28),
                 facing=1, gf="open", gb="open", expr="pain", tw=0.3, look=0.35)
    R.add(rsit0, 2, "bd", "feet touch")
    rsit = rsit0.at(hip=(-5.35, 0.2), head=28, hf=(0.28, -0.38), hb=(0.22, -0.34), expr="closed")
    R.add(rsit.at(hip=(-5.35, 0.17)), 3, "bd", "drop (overshoot)")
    R.key(rsit, 14)
    R.add(rsit.at(head=30, hip=(-5.35, 0.205)), 12, "ib", "breath")
    R.hold_to(48)
    K = c.track("KAGA")
    kt0 = kp4.at(smear=None, style="clean", hip=(-0.9, 0.78), lean=30, tw=0.8, hf=(0.55, 0.1), hb=(0.1, -0.3))
    K.key(kt0, 2, "follow-through")
    kstand = Pose(hip=(-0.95, 0.86), ff=(-1.2, A), fb=(-0.72, A), hf=(0.14, -0.45), hb=(0.1, -0.45), facing=-1,
                  lean=4, tw=0.4, look=0.35, expr="grin")
    K.tween(kt0, kstand, 2, n=2, end_n=6)
    K.add(kstand.at(tw=0.6, hf=(0.2, -0.38), head=-8), 3, "bd", "shoulder roll")
    K.add(kstand.at(tw=0.5, head=4), 3, "ib")
    K.key(kstand, 3)
    kwalk_end = heavy_walk(K, kstand, 3, 0.5)
    K.hold_to(48)
    c.impact(4, "wall", 2, contact=(-5.55, 1.25), direction=(-1, 0))
    c.dmg(3, "wallcrack", y=1.2, z=0.15, size=1.0)
    c.add_fx("debris", 6, 30, step=2, ones_until=6, x=-5.55, y=1.3, vx=1.2, vy=1.4, spread=1.2, n=12, size=0.05,
             color=(196, 188, 176))
    c.add_fx("dust", 6, 34, step=3, ones_until=4, x=-5.45, y=0.9, vx=0.9, vy=0.3, size=0.85, n=6, spread=0.8)
    c.add_fx("dust", 13, 20, step=3, x=-5.0, y=0.03, vx=0.6, vy=0.2, size=0.35, n=3)
    c.order = ("KAGA", "REN")
    c.snd(0, "whoosh_big", vol=0.7)
    c.snd(3, "wall_crash")
    c.snd(4, "debris", dur=12)
    c.snd(7, "skid", dur=5, vol=0.5)
    c.snd(13, "thud")
    for f in (26, 32, 38, 44):
        c.snd(f, "step_heavy", vol=0.55)
    cuts.append(c)

    # ==========================================================================================
    # C09 — Extreme close-up: Ren's eyes. The meaningful pause.
    # ==========================================================================================
    rsit_end = rsit.at(head=30, hip=(-5.35, 0.205))
    c = Cut("C09", 36, shot="Extreme close-up, Ren's face", phase="5 Climax (build)",
            camera="Locked ECU, flat concrete behind", storyboard_frames=[0, 16, 20, 35],
            action="Head down, eyes closed. A breath. The eyes open and harden; the head lifts.",
            purpose="Silence before the climax. The decision is made in the face, not the fists.",
            audio="Almost silence; low heartbeat f0 and f16, inhale f18, wind returns f22.")
    sk = skeleton(REN, rsit_end.at(head=4))
    hc = sk["head_c"]
    c.cam(0, Cam(cx=float(hc[0]) + 0.03, cy=float(hc[1]) - 0.005, ppm=2300, eye=float(hc[1])))
    c.bg(0, 35, "flat_wall")
    c.scarf_step = 3
    R = c.track("REN")
    r_ecu = rsit_end.at(lod="A")
    R.key(r_ecu, 8)
    R.add(r_ecu.at(head=28, hip=(-5.35, 0.2)), 8, "ib", "breath")
    R.key(r_ecu.at(head=18, expr="calm"), 2, "eyes open")
    R.add(r_ecu.at(head=10, expr="focus"), 2, "ib")
    R.key(r_ecu.at(head=4, expr="fierce"), 14, "hardened (hold)")
    R.hold_to(36)
    c.snd(0, "heartbeat")
    c.snd(16, "heartbeat")
    c.snd(18, "breath_in")
    c.snd(22, "ambience", vol=0.5)
    cuts.append(c)

    # ==========================================================================================
    # C10 — Both coil and launch: Kaga's charge, Ren springs off the wall.
    # ==========================================================================================
    c = Cut("C10", 18, shot="Wide shot, low camera", phase="5 Climax",
            camera="Locked; background collapses to directional lines on the launch (f15-17)",
            storyboard_frames=[0, 6, 10, 15, 17],
            action="Ren rises into a crouch and sets his rear foot on the wall. Kaga winds his right hand back. "
                   "Total stillness for seven frames. Both launch on the same frame.",
            purpose="Symmetry and commitment; the environment becomes a weapon (wall springboard).",
            audio="Breath f0, foot on wall f6, total silence f8-14, double launch f15 + wall chips.")
    c.cam(0, Cam(cx=-3.8, cy=1.02, ppm=215, eye=0.5))
    c.bg(15, 17, "speed")
    R = c.track("REN")
    R.key(r_ecu.at(head=4, expr="fierce", lod=None), 2)
    ru1 = Pose(hip=(-5.3, 0.32), ff=(-4.8, A), fb=(-4.95, A), lean=25, hf=(0.15, -0.3), hb=(0.1, -0.3), facing=1,
               gf="open", gb="open", expr="fierce", tw=0.3, look=0.35, head=4)
    R.add(ru1, 2, "bd", "hands push")
    ru2 = ru1.at(hip=(-5.2, 0.5), lean=35, bend=0.2)
    R.add(ru2, 2, "ib")
    rcoil2 = ru2.at(hip=(-5.15, 0.55), fb=(-5.5, 0.32), ff=(-4.8, A), lean=45, hf=(0.2, -0.2), hb=(0.1, -0.25),
                    gf="palm")
    R.key(rcoil2, 9, "coiled, rear foot on the wall (hold)")
    rl1 = rcoil2.at(hip=(-4.75, 0.72), lean=55, fb=(-5.45, 0.42), ff=(-4.4, 0.3), style="action", hf=(0.05, -0.3))
    R.key(rl1, 1, "launch")
    rl2 = rl1.at(hip=(-4.4, 0.8), lean=50, ff=(-4.05, 0.45), fb=(-4.95, 0.6))
    R.smear(rl2, rl1, "body", 1, echo=[0.5], hairs=6)
    rl3 = rl2.at(hip=(-4.15, 0.82), lean=40, ff=(-3.85, 0.4), fb=(-4.6, 0.5), hf=(0.0, -0.28), smear=None)
    R.add(rl3, 1, "ib")
    K = c.track("KAGA")
    kw_end = c  # placeholder to keep the variable name free
    kq0 = kaga_stance(kwalk_end.hip[0] - 0.05, expr="grit", ff=kwalk_end.ff, fb=kwalk_end.fb)
    K.key(kq0, 3)
    kq1 = kq0.at(hip=(-2.5, 0.7), lean=18)
    K.add(kq1, 3, "ib")
    kq2 = kq1.at(hf=(-0.42, 0.05), tw=-0.9, lean=22, hip=(-2.45, 0.66), expr="shout")
    K.key(kq2, 9, "fist cocked (hold)")
    kq3 = kq2.at(hip=(-2.7, 0.72), lean=35, fb=(-1.95, A + 0.05), toe_b=50, ff=(-3.05, 0.2), style="action")
    K.key(kq3, 1, "launch")
    kq4 = kq3.at(hip=(-2.85, 0.76), lean=32, ff=(-3.25, 0.2), fb=(-2.3, 0.25))
    K.smear(kq4, kq3, "body", 1, echo=[0.5], hairs=6)
    kq5 = kq4.at(hip=(-2.92, 0.78), hf=(-0.1, 0.18), tw=-0.2, smear=None)
    K.add(kq5, 1, "ib")
    c.add_fx("debris", 15, 3, step=1, x=-5.58, y=0.35, vx=1.5, vy=1.0, spread=0.6, n=6, size=0.035,
             color=(196, 188, 176))
    c.add_fx("dust", 15, 3, step=1, x=-2.0, y=0.03, vx=0.8, vy=0.3, size=0.35, n=3)
    c.add_fx("speed", 15, 3, step=1, angle=0, n=30, band=(200, 900), color=(120, 100, 86))
    c.snd(0, "breath_in", vol=0.6)
    c.snd(6, "scrape", vol=0.6)
    c.snd(8, "silence", dur=7)
    c.snd(15, "launch")
    cuts.append(c)

    # ==========================================================================================
    # C11 — CLIMAX: cross-counter. Kaga's punch slips over Ren's shoulder; Ren's palm lands on the sternum.
    # ==========================================================================================
    c = Cut("C11", 16, shot="Medium shot, low, dutch 4 deg", phase="5 Climax",
            camera="Locked with roll; strongest shake on the return frame f7",
            storyboard_frames=[0, 1, 2, 3, 4, 6, 7, 9, 15],
            action="On ones: approach, double smear, contact. Three individually designed impact frames "
                   "(negative space / red accent / rough ink). Kaga folds around the palm and leaves frame right.",
            purpose="The fight's single strongest moment; Ren's economy beats Kaga's power.",
            audio="Two frames of total silence f0-1, MASSIVE impact f3, body whoosh f7, ground rumble.")
    c.cam(0, Cam(cx=-3.45, cy=1.1, ppm=320, eye=0.8, rot=-4))
    c.bg(0, 2, "speed")
    c.shake(7, 16, 6)
    c.scarf_step = 1
    R = c.track("REN")
    K = c.track("KAGA")
    rc0 = rl3.at(hip=(-4.02, 0.78), lean=38, ff=(-3.7, 0.25), fb=(-4.45, 0.35), style="action")
    kc0 = kq5.at(hip=(-2.97, 0.79), hf=(0.15, 0.2), tw=0.3)
    R.add(rc0, 1, "ib")
    K.add(kc0, 1, "ib")
    rcon = Pose(hip=(-3.9, 0.72), lean=36, bend=0.1, head=14, ff=(-3.55, A), fb=(-4.45, A + 0.02), toe_b=30,
                tw=1.0, hb=(0.05, -0.25), facing=1, gf="palm", gb="open", expr="fierce", style="action", look=0.3)
    kcon = Pose(hip=(-3.0, 0.8), lean=26, ff=(-3.3, A), fb=(-2.45, A + 0.04), toe_b=40, tw=1.0, hb=(0.15, -0.2),
                facing=-1, expr="shout", style="action", look=0.3, front=("hf",))
    kcon = aim(KAGA, kcon, "f", (-4.25, 1.5))
    ksk = skeleton(KAGA, kcon)
    chest = (float(ksk["M"][0]) - 0.1, float(ksk["M"][1]) + 0.08)
    rcon = aim(REN, rcon, "f", chest)
    R.smear(interp_safe(rc0, rcon, 0.75), rc0, "hf", 1, hairs=5)
    K.smear(interp_safe(kc0, kcon, 0.8), kc0, "hf", 1, echo=[0.4], hairs=6)
    R.key(rcon.at(style="clean"), 5, "CONTACT + impact frames")
    K.key(kcon.at(style="clean", expr="pain"), 5, "CONTACT + impact frames")
    contact_pt = hand_world(REN, rcon)
    c.impact(3, "negative", 1, contact_pt, (1, 0))
    c.impact(4, "accent", 2, contact_pt, (1, 0))
    c.impact(6, "ink", 1, contact_pt, (1, 0))
    kfly = Pose(hip=(-2.6, 0.95), lean=-15, bend=0.8, ff=(-2.9, 0.3), fb=(-2.4, 0.26), hf=(0.3, 0.1), hb=(0.25, 0.0),
                head=20, facing=-1, expr="pain", style="rough", tw=0.5, look=0.3)
    K.key(kfly, 1, "reaction: folds")
    K.add(kfly.moved(0.5, 0.15).at(style="action", lean=-25), 1, "ib")
    K.add(kfly.moved(1.0, 0.25).at(style="action", lean=-32), 1, "ib")
    K.add(kfly.moved(1.5, 0.32).at(style="action", lean=-36), 1, "ib")
    K.add(kfly.moved(2.1, 0.32).at(style="action", lean=-38), 5, "hold", "out of frame")
    rfol = rcon.at(lean=32, hip=(-3.88, 0.74), style="action")
    rfol = aim(REN, rfol, "f", (chest[0] + 0.12, chest[1] + 0.02))
    R.key(rfol, 1, "follow-through")
    R.key(rfol.at(style="clean"), 8, "frozen follow-through")
    c.order = ("KAGA", "REN")
    c.add_fx("focus", 0, 3, step=1, x=contact_pt[0], y=contact_pt[1], n=50, color=(110, 92, 80))
    c.add_fx("ring", 7, 9, step=1, x=contact_pt[0], y=contact_pt[1], r=1.4, w=8, arcs=5)
    c.add_fx("ring", 7, 16, step=1, under=True, x=-3.7, y=0, r=5.0, ground=True, w=7)
    c.add_fx("dust", 7, 20, step=2, ones_until=6, x=-3.7, y=0.03, vx=0.0, vy=0.6, size=1.2, n=8, spread=3.6)
    c.add_fx("speed", 7, 5, step=1, angle=0, n=18, band=(150, 800), color=(90, 76, 66), w=0.8)
    c.dmg(7, "crack", x=-3.72, size=0.6, n=6)
    c.snd(0, "silence", dur=3)
    c.snd(1, "whoosh", vol=0.4, pitch=1.3)
    c.snd(3, "impact_massive")
    c.snd(7, "whoosh_big", vol=0.6)
    c.snd(8, "rumble", dur=20)
    cuts.append(c)

    # ==========================================================================================
    # C12 — Kaga's flight and landing: tracking wide.
    # ==========================================================================================
    c = Cut("C12", 40, shot="Wide tracking shot", phase="5 Climax (consequence)",
            camera="Tracks right with Kaga, eases to a stop (cx -0.6 -> 1.95); small shake at first ground contact",
            storyboard_frames=[0, 3, 4, 8, 16, 28, 36],
            action="Kaga flies folded, hits the ground back-first, bounces, skids on his back to a stop, "
                   "props himself up on his hands and starts to laugh.",
            purpose="Make the result physical and readable: the momentum transfer goes all the way through.",
            audio="Air whoosh f0, body thud f4, bounce f6, long skid f8-18, groan f28, laugh f34.")
    c.cam(0, Cam(cx=-0.6, cy=1.3, ppm=165, eye=1.2))
    c.cam(20, Cam(cx=1.65, cy=1.15, ppm=165, eye=1.2), "out")
    c.cam(39, Cam(cx=1.95, cy=1.1, ppm=168, eye=1.2))
    c.shake(4, 6, 3)
    c.track("REN").key(rfol.at(style="clean"), 40, "frozen follow-through (continues)")
    K = c.track("KAGA")
    kf = kfly.at(style="action")
    K.add(kf.moved(2.2, 0.32).at(lean=-40), 1, "ib")
    K.add(kf.moved(2.75, 0.28).at(lean=-50), 1, "ib")
    K.add(kf.moved(3.25, 0.12).at(lean=-60), 1, "ib")
    K.add(kf.moved(3.7, -0.15).at(lean=-70), 1, "ib")

    def lying(x, y, lean, fy=A, **kw):
        return Pose(hip=(x, y), lean=lean, ff=(x - 0.78, fy), fb=(x - 0.7, fy), hf=(0.15, 0.25), hb=(0.1, 0.3),
                    facing=-1, expr="pain", tw=0.5, look=0.3, head=-10).at(**kw)

    K.key(lying(1.45, 0.32, -80, ff=(0.95, 0.75), fb=(0.8, 0.62), style="action"), 2, "ground contact")
    K.add(lying(1.85, 0.5, -70, ff=(1.3, 0.92), fb=(1.15, 0.78)), 2, "ib", "bounce")
    K.add(lying(2.25, 0.27, -82, ff=(1.55, 0.5), fb=(1.45, 0.35)), 2, "bd", "second contact")
    K.add(lying(2.6, 0.22, -86, ff=(1.85, 0.3), fb=(1.8, 0.2)), 2, "ib", "skid")
    K.add(lying(2.9, 0.2, -87, ff=(2.12, 0.14), fb=(2.06, 0.11)), 2, "ib", "skid")
    K.add(lying(3.12, 0.19, -88), 2, "ib", "skid")
    K.add(lying(3.27, 0.18, -88), 3, "ib", "skid")
    K.add(lying(3.35, 0.18, -88), 3, "ib", "skid")
    krest = lying(3.38, 0.18, -88, expr="closed")
    K.key(krest, 6, "still")
    kprop = Pose(hip=(3.36, 0.19), lean=-50, ff=(2.72, A), fb=(2.84, A), hf=(-0.28, -0.42), hb=(-0.32, -0.38),
                 facing=-1, expr="pain", tw=0.4, look=0.35, head=6)
    K.tween(krest, kprop, 1, n=3, end_n=3)
    K.key(kprop.at(expr="grin", head=-6), 6, "laughs")
    K.hold_to(40)
    c.add_fx("dust", 4, 18, step=2, ones_until=4, x=1.45, y=0.05, vx=0.8, vy=0.5, size=0.7, n=5, spread=1.2)
    c.add_fx("dust", 6, 14, step=2, x=1.85, y=0.05, vx=0.5, vy=0.3, size=0.4, n=3)
    for i, f in enumerate((8, 10, 12, 14, 16)):
        c.add_fx("dust", f, 16, step=2, x=2.3 + i * 0.25, y=0.03, vx=0.6, vy=0.25, size=0.3, n=2, spread=0.3)
    c.add_fx("debris", 4, 14, step=2, ones_until=4, x=1.45, y=0.05, vx=1.0, vy=1.5, spread=1.0, n=6, size=0.03)
    c.snd(0, "whoosh", vol=0.5)
    c.snd(4, "body_thud")
    c.snd(6, "thud", vol=0.6)
    c.snd(8, "skid", dur=11)
    c.snd(28, "groan")
    c.snd(34, "laugh")
    cuts.append(c)

    # ==========================================================================================
    # C13 — AFTERMATH. Bookend of C01's framing: the field after the fight.
    # ==========================================================================================
    c = Cut("C13", 84, shot="Wide shot — same framing as C01", phase="6 Aftermath",
            camera="Locked off (bookend). Last 12 frames: black.",
            storyboard_frames=[0, 20, 34, 48, 70, 75],
            action="Ren holds the follow-through, then slowly lowers his arm and draws his rear foot in. "
                   "Kaga laughs and lets himself fall flat on his back, an arm over his eyes. Dust settles. "
                   "The crater, cracks and the broken wall stay. Cut to black.",
            purpose="Release; clarify the result: Ren standing, Kaga down and content. Respect, not cruelty.",
            audio="Wind ambience returns, distant crumble f6, Ren exhale f22, Kaga laugh f30, music resolves.")
    c.cam(0, Cam(cx=-1.1, cy=1.42, ppm=176, eye=1.5))
    c.bg(72, 83, "black")
    c.scarf_step = 2
    R = c.track("REN")
    R.key(rfol.at(style="clean"), 20, "holds the follow-through")
    r_low = Pose(hip=(-3.86, 0.82), ff=(-3.55, A), fb=(-4.45, A + 0.02), lean=18, tw=0.6, hf=(0.25, -0.35),
                 hb=(0.05, -0.3), facing=1, gf="open", gb="open", expr="calm", look=0.35, head=6)
    R.tween(rfol.at(style="clean", toe_b=30), r_low.at(toe_b=15), 2, n=3, end_n=3)
    r_up = ren_rest(-3.9).at(ff=(-3.6, A), fb=(-4.05, A), hip=(-3.82, 0.93), expr="calm", head=4)
    R.tween(r_low, r_up, 1, n=2, end_n=4, lift=0.08)
    R.add(r_up.at(sq=1.012, hip=(-3.82, 0.935)), 8, "ib", "breath")
    R.key(r_up.at(head=10), 6, "nod")
    R.add(r_up.at(head=4), 30, "hold")
    R.hold_to(84)
    K = c.track("KAGA")
    K.key(kprop.at(expr="grin", head=-6), 12)
    K.add(kprop.at(expr="grin", head=-18, hip=(3.36, 0.2)), 6, "bd", "laugh, head back")
    K.add(kprop.at(expr="grin", head=-8), 6, "ib")
    kdown = lying(3.38, 0.18, -88, expr="grin", head=-4, hb=(0.1, 0.3))
    kdown = kdown.at(hf=(-0.25, 0.32), front=("hf",))
    K.tween(kprop.at(expr="grin"), kdown, 2, n=3, end_n=3)
    K.add(kdown.at(expr="closed"), 20, "hold")
    K.add(kdown.at(expr="closed", sq=1.012), 20, "ib", "breath")
    K.hold_to(84)
    c.add_fx("dust", 0, 30, step=3, x=-3.7, y=0.03, vx=0.4, vy=0.2, size=0.5, n=4, spread=1.0)
    c.add_fx("debris", 6, 18, step=2, x=-5.6, y=1.0, vx=0.3, vy=0.2, spread=0.3, n=3, size=0.03,
             color=(196, 188, 176))
    c.add_fx("wind", 10, 60, step=2, x=4.0, n=2)
    c.snd(0, "ambience")
    c.snd(6, "crumble")
    c.snd(22, "exhale")
    c.snd(30, "laugh", vol=0.7)
    c.snd(40, "cloth", vol=0.4)
    c.snd(72, "fade")
    cuts.append(c)

    return Sequence(cuts)


def interp_safe(a, b, t):
    from characters import interp
    return interp(a, b, t)


if __name__ == "__main__":
    s = build()
    print("frames", s.total, "seconds", s.total / 24)
    for c in s.cuts:
        print(c.cid, c.start, c.length, {k: len(t.items) for k, t in c.tracks.items()})
