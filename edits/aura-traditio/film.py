"""Old-film ("Traditio") look on top of the aura-noir engine.

    python film.py edl.json out.mp4

Same EDL format as edits/aura-noir/edit.py, plus per-shot options:
  tint   "sepia" (default), "silver", "amber", "blue", "rose": toning in the style of tinted silent-film prints
  trans  also "burn" (film burn flaring in at the cut) and "iris" (iris opening in)
  iris_out true: iris closes at the end of the shot
  keep   colour keys like aura-noir ("lights", "gold", ...): a faint hand-coloured accent on the toned print
Images (.png) are allowed as shots, e.g. intertitle cards from titles.py.
"""
import math
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "aura-noir"))
import edit as noir  # noqa: E402

TINTS = {
    "sepia": [(0, (0.0, 0.0, 0.0)), (0.08, (0.06, 0.04, 0.03)), (0.5, (0.52, 0.42, 0.31)), (0.85, (0.9, 0.82, 0.68)),
              (1.0, (1.0, 0.96, 0.88))],
    "silver": [(0, (0.0, 0.0, 0.0)), (0.08, (0.05, 0.05, 0.055)), (0.5, (0.47, 0.47, 0.48)), (1.0, (0.97, 0.97, 0.95))],
    "amber": [(0, (0.0, 0.0, 0.0)), (0.1, (0.09, 0.05, 0.01)), (0.5, (0.62, 0.42, 0.14)), (1.0, (1.0, 0.9, 0.65))],
    "blue": [(0, (0.0, 0.0, 0.0)), (0.1, (0.02, 0.04, 0.09)), (0.5, (0.22, 0.36, 0.58)), (1.0, (0.85, 0.93, 1.0))],
    "rose": [(0, (0.0, 0.0, 0.0)), (0.1, (0.08, 0.03, 0.04)), (0.5, (0.6, 0.36, 0.38)), (1.0, (1.0, 0.9, 0.88))],
}
TINT_LUT = {k: noir.lut(v) for k, v in TINTS.items()}


class Film(noir.Edit):
    def __init__(self, edl):
        super().__init__(edl)
        H, W = self.H, self.W
        # projector gate: soft rounded corners + strong uneven vignette
        g = np.zeros((H, W), np.float32)
        cv2.rectangle(g, (40, 30), (W - 41, H - 31), 1.0, -1)
        g = cv2.GaussianBlur(g, (0, 0), 28)
        r = np.hypot((self.xx - 0.5) / 0.62, (self.yy - 0.48) / 0.6)
        self.gate = (g * (1 - 0.6 * np.clip(r - 0.45, 0, 1) ** 1.4))[..., None]
        self.scratches = []
        self.fl = 1.0
        self.weave = np.zeros(2)

    def grade(self, x, shot, k, t):
        H, W = self.H, self.W
        r = self.rng
        x = np.clip(x, 0, 1.6)
        # gate weave of the whole image (slow, correlated)
        self.weave = 0.7 * self.weave + r.normal(0, 1.4, 2)
        if k % 2 == 0:
            M = np.float32([[1, 0, self.weave[0] * 0.6], [0, 1, self.weave[1]]])
            x = cv2.warpAffine(x, M, (W, H), borderMode=cv2.BORDER_REFLECT)
        mono = x[..., 0] * 0.35 + x[..., 1] * 0.5 + x[..., 2] * 0.15
        mono = noir.tone(np.clip(mono, 0, 1), shot.get("contrast", 1.12))
        mono = 0.03 + 0.95 * mono                                   # print base: blacks never fully black
        self.fl = 0.6 * self.fl + 0.4 * (1 + r.normal(0, 0.06))     # exposure flicker
        mono = np.clip(mono * self.fl, 0, 1)
        out = TINT_LUT[shot.get("tint", "sepia")][(mono * 255).astype(np.uint8)]
        mask = self.colour_mask(x, shot) if shot.get("keep") else None
        if mask is not None:                                        # hand-coloured accents
            l = noir.luma(np.clip(x, 0, 1)) + 1e-4
            colr = np.clip(x * (mono / l)[..., None], 0, 1.2)
            a = (mask * 0.8 * shot.get("keep_amt", 1.0))[..., None]
            out = out * (1 - a) + colr * a
        # soft halation of the old lens
        small = cv2.resize(out, (W // 6, H // 6), interpolation=cv2.INTER_AREA)
        bloom = cv2.GaussianBlur(np.maximum(small - 0.6, 0), (0, 0), W / 6 / 50)
        out = cv2.GaussianBlur(out, (0, 0), 0.9) + cv2.resize(bloom, (W, H)) * 0.45
        # grain (coarse, film-like)
        gr = cv2.resize(r.normal(0, 1, (H // 3, W // 3)).astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
        out = out + (gr * 0.07 * (0.3 + 0.7 * mono))[..., None]
        out = self.film_damage(out)
        out = self.transitions(out, shot, k)
        return out * self.gate

    def film_damage(self, x):
        r = self.rng
        W, H = self.W, self.H
        if r.random() < 0.12:
            self.scratches.append([r.uniform(0.05, 0.95) * W, int(r.integers(4, 30)), r.random() < 0.7])
        for s in self.scratches:
            s[0] += r.normal(0, 1.5)
            xs = int(s[0])
            if 0 < xs < W - 2:
                col = 0.85 if s[2] else 0.05
                x[:, xs:xs + 1] = x[:, xs:xs + 1] * 0.35 + col * 0.65
            s[1] -= 1
        self.scratches = [s for s in self.scratches if s[1] > 0]
        for _ in range(int(r.poisson(1.6))):                         # dust and hairs
            cx, cy = int(r.integers(0, W)), int(r.integers(0, H))
            c = (0.02, 0.02, 0.02) if r.random() < 0.7 else (0.9, 0.88, 0.82)
            if r.random() < 0.2:
                pts = np.cumsum(r.normal(0, 6, (8, 2)), 0) + (cx, cy)
                cv2.polylines(x, [pts.astype(np.int32)], False, c, 1, cv2.LINE_AA)
            else:
                cv2.circle(x, (cx, cy), int(r.integers(1, 5)), c, -1, cv2.LINE_AA)
        if r.random() < 0.03:                                       # splice/frame-line jump
            x = np.roll(x, int(r.integers(-40, 40)), axis=0)
        return x

    def transitions(self, x, shot, k):
        n = max(1, int(round((shot["stop"] - shot["start"]) * self.fps)))
        tr = shot.get("trans")
        if tr == "burn" and k < 10:
            rr = np.random.default_rng(int(shot["start"] * 100))
            cx, cy = rr.uniform(0.2, 0.8), rr.uniform(0.2, 0.8)
            d = np.hypot((self.xx - cx) * 1.3, self.yy - cy)
            grow = 0.15 + 0.12 * k
            a = np.clip((grow - d) / 0.25, 0, 1) * (1 - k / 10) ** 0.7
            burn = np.stack([np.ones_like(a), 0.55 + 0.45 * a, 0.25 * a ** 2], -1)
            x = 1 - (1 - x) * (1 - a[..., None] * burn)
        if tr == "iris" or shot.get("iris_out"):
            rad = 1.2
            if tr == "iris":
                rad = min(rad, 0.02 + 1.2 * (k / min(n, 18)) ** 1.5)
            if shot.get("iris_out"):
                rad = min(rad, 0.02 + 1.2 * (max(0, n - 1 - k) / min(n, 18)) ** 1.5)
            if rad < 1.2:
                d = np.hypot((self.xx - 0.5) * 1.5, self.yy - 0.5)
                x = x * np.clip((rad - d) / 0.012, 0, 1)[..., None]
        return x


if __name__ == "__main__":
    Film(sys.argv[1]).render(sys.argv[2] if len(sys.argv) > 2 else "traditio.mp4")
