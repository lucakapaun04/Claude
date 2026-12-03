"""Procedural sound design + music for the short, mixed with the voiceover.
Everything is synthesized here (no samples). Output: build/mix.wav (48 kHz stereo)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 63.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
tl = json.load(open('src/timeline_out.json'))

def T(sec): return np.arange(int(SR * sec)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def env(n, a=.005, r=.2, curve=4):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) * curve / max(r, 1e-4) * 1.0)
    return e
def noise(sec): return rng.standard_normal(int(SR * sec))
def saw(f, t): return 2 * ((f * t) % 1) - 1

class Bus:
    def __init__(s): s.L = np.zeros(N); s.R = np.zeros(N)
    def add(s, x, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if i >= N: return
        x = x[: N - i] * gain
        if i < 0: x = x[-i:]; i = 0
        s.L[i:i + len(x)] += x * np.sqrt(.5 * (1 - pan)); s.R[i:i + len(x)] += x * np.sqrt(.5 * (1 + pan))
    def st(s): return np.stack([s.L, s.R], 1)

music, sfx = Bus(), Bus()

# ------------------------------------------------------------------ SFX library
def boom(dur=2.5, f0=70, f1=28, gain=1.0):
    t = T(dur); f = f1 + (f0 - f1) * np.exp(-t * 6)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 1.6) + .3 * np.tanh(3 * np.sin(ph)) * np.exp(-t * 3)
    x += lp(noise(dur), 1200) * np.exp(-t * 18) * .6
    return x * gain
def whoosh(dur=.5, lo=300, hi=4000, rev=False):
    n = noise(dur); t = T(dur)
    sweep = lo + (hi - lo) * (t / dur) ** 2
    out = np.zeros_like(n); chunk = 480
    for i in range(0, len(n), chunk):
        f = sweep[i]; out[i:i + chunk] = bp(n[max(0, i - 2000):i + chunk], max(60, f * .6), min(20000, f * 1.4))[-len(n[i:i + chunk]):]
    e = np.sin(np.pi * t / dur) ** 2
    x = out * e
    return x[::-1] if rev else x
def click(f=3000, dur=.03, g=1):
    t = T(dur); return (np.sin(2 * np.pi * f * t) + bp(noise(dur), 1500, 8000)) * np.exp(-t * 200) * g
def thump(f=60, dur=.25):
    t = T(dur); return np.sin(2 * np.pi * (f + 40 * np.exp(-t * 30)) * t) * np.exp(-t * 18) + lp(noise(dur), 400) * np.exp(-t * 40) * .5
def heartbeat(at, bpm, until, g=1.0):
    t = at; period = 60 / bpm
    while t < until:
        sfx.add(thump(55, .3), t, g * .9); sfx.add(thump(48, .3), t + .2, g * .6); t += period
def footstep(heavy=False):
    d = .12; x = lp(noise(d), 900 if heavy else 2500) * env(int(SR * d), .002, .05, 3) + thump(90 if heavy else 120, .12) * .5
    return x
def buzz(dur, f=100, g=1.0):
    t = T(dur); x = sum(np.sign(np.sin(2 * np.pi * f * k * t)) / k for k in (1, 2, 3)) * .3
    x = lp(x, 1800) * (1 + .3 * np.sin(2 * np.pi * 7 * t)); return x * g
def clunk():
    d = .5; t = T(d); x = lp(noise(d), 2500) * np.exp(-t * 25) + np.sin(2 * np.pi * 85 * t) * np.exp(-t * 9) + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 14) * .5
    return np.tanh(x * 1.5)
def siren(dur=1.6):
    t = T(dur); f = 650 + 500 * np.sin(np.pi * t / dur); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sign(np.sin(ph)) * .3 + np.sin(ph)) * np.sin(np.pi * t / dur) * .5
def cricket(dur):
    t = T(dur); x = np.sin(2 * np.pi * 4600 * t) * (np.sin(2 * np.pi * 30 * t) > .3) * ((t * 1.7) % 1 < .35)
    return lp(x, 6000) * .08
def grind(dur):
    t = T(dur); x = lp(noise(dur), 300) * (1 + .6 * np.sin(2 * np.pi * 11 * t) * np.sin(2 * np.pi * 3 * t)) + bp(noise(dur), 2000, 7000) * .25
    return x * np.sin(np.pi * t / dur) ** .5
def power_down(dur=.9, f0=900):
    t = T(dur); f = f0 * np.exp(-t * 3); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) + .3 * np.sign(np.sin(ph))) * np.exp(-t * 2) * .4
def beep(f=1000, dur=.12):
    t = T(dur); return np.sin(2 * np.pi * f * t) * np.minimum(1, (dur - t) * 200) * np.minimum(1, t * 400)
def klaxon(dur):
    t = T(dur); f = np.where((t % 1.1) < .55, 440, 330); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sign(np.sin(ph)) * .5 + np.sin(2 * ph) * .3
    return lp(x, 3000) * .5
def glitch(dur=.35):
    n = int(SR * dur); x = np.zeros(n); i = 0
    while i < n:
        L = int(SR * rng.uniform(.01, .05)); seg = noise(L / SR) if rng.random() < .5 else np.sign(np.sin(2 * np.pi * rng.uniform(80, 900) * T(L / SR)))
        x[i:i + L] = seg[: n - i] * rng.uniform(.3, 1); i += L
    return np.round(x * 6) / 6 * .5
def rev_cymbal(dur=1.0):
    t = T(dur); x = hp(noise(dur), 3000) * (t / dur) ** 3
    return x * .9
def shimmer(dur=3.0):
    t = T(dur); x = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) for f in (880, 1320, 1760, 2640)) * np.exp(-t * 1.2) * .15
    return x + hp(noise(dur), 6000) * np.exp(-t * 3) * .2
def piano(f, dur=3.0):
    t = T(dur); x = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.2 + k * .8)) / k ** 1.3 for k in range(1, 7))
    return x * np.minimum(1, t * 300) * .5
def murmur(dur):
    x = bp(noise(dur), 200, 1200) * (1 + .5 * np.sin(2 * np.pi * 1.3 * T(dur))) * .15
    return x

def reverb(x, sec=2.2, wet=.3, damp=4000):
    ir = lp(noise(sec), damp) * np.exp(-np.arange(int(SR * sec)) / SR * 6.9 / sec)
    ir /= np.sqrt(np.sum(ir ** 2))
    return x * (1 - wet) + fftconvolve(x, ir)[: len(x)] * wet

def pad(freqs, dur, cutoff=1500, det=.004):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        for d in (-det, 0, det): x += saw(f * (1 + d), t + rng.uniform(0, 1))
    x = lp(x / (len(freqs) * 3), cutoff, 2)
    a = min(.6, dur / 3); e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
    return x * e
def choir(freqs, dur):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        vib = 1 + .006 * np.sin(2 * np.pi * 5 * t + rng.uniform(0, 6))
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        src = sum(np.sin(k * ph) / k for k in range(1, 12))
        x += bp(src, 500, 1100) + .6 * bp(src, 1000, 1500)   # "ah" formants
    a = min(1.0, dur / 3); e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
    return x / len(freqs) * e

def clip(name):
    x, sr = sf.read(f'build/x_{name}.wav'); return resample_poly(x, SR, sr)
L = tl['lines']; CARDS = tl['cards']
def C(i, n=0): return [c for c in CARDS if c['id'] == i][n]['start']
def Cend(i, n=0): return [c for c in CARDS if c['id'] == i][n]['end']
ENDV = tl['end']
def knock(g=1.0):
    t = T(.35); x = np.sin(2 * np.pi * 95 * t) * np.exp(-t * 28) + .6 * np.sin(2 * np.pi * 210 * t) * np.exp(-t * 40) + bp(noise(.35), 300, 2200) * np.exp(-t * 60) * .9
    return np.tanh(x * 1.4) * g
def knocks(at, g=1.0, wet=.25, pan=0):
    for k in range(3): sfx.add(reverb(knock(g), 1.2, wet), at + k * .42, 1.0, pan=pan)
def creak(dur=1.2):
    t = T(dur); f = 180 + 120 * np.sin(2 * np.pi * .7 * t) + 40 * np.sin(2 * np.pi * 9 * t); ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sign(np.sin(ph)) * .3 + np.sin(ph * 2.01) * .4) * (1 + .5 * np.sin(2 * np.pi * 23 * t)); return bp(x, 300, 2500) * np.sin(np.pi * t / dur) * .6
def screech(dur=1.2):
    t = T(dur); x = sum(saw(f * (1 + .01 * np.sin(2 * np.pi * 6 * t)), t) for f in (1480, 1568, 1661, 2093)) / 4
    return hp(x, 900) * np.exp(-t * 2.2) * np.minimum(1, t * 80) * .6
def wind(dur, g=1.0):
    t = T(dur); return lp(noise(dur), 500) * (.6 + .4 * np.sin(2 * np.pi * .13 * t) * np.sin(2 * np.pi * .07 * t)) * .35 * g
def tick(): t = T(.04); return (np.sin(2 * np.pi * 2400 * t) + bp(noise(.04), 2000, 6000)) * np.exp(-t * 180) * .35
def switch(): t = T(.06); return (bp(noise(.06), 1000, 6000) + np.sin(2 * np.pi * 900 * t)) * np.exp(-t * 120) * .4
def muffle(x, f=700): return lp(x, f, 4)


ids = list(L); nxt = lambda i: L[ids[ids.index(i) + 1]] if ids.index(i) + 1 < len(ids) else DUR
def paper(d=.4, g=1.0): return bp(noise(d), 1200, 7000) * np.sin(np.pi * T(d) / d) * .35 * g
def rip(d=.5): t = T(d); return bp(noise(d), 800, 5000) * (.6 + .4 * np.sign(np.sin(2 * np.pi * 60 * t))) * np.exp(-t * 3) * .5
def scratchpen(d): t = T(d); return bp(noise(d), 2500, 8000) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 5 * t))) * .12
def bell(f=220, d=4.0): t = T(d); return sum(np.sin(2 * np.pi * f * m * t) * np.exp(-t * (1.2 + m * .6)) / (1 + m) for m in (1, 2.01, 2.76, 4.07)) * .45
def riser(d): t = T(d); f = 120 + 500 * (t / d) ** 2; ph = 2 * np.pi * np.cumsum(f) / SR; return (np.sin(ph) * .3 + hp(noise(d), 3000) * .15) * (t / d) ** 2
def stab(): t = T(1.6); return sum(saw(f, t) for f in (110, 130.8, 164.8, 220, 261.6)) / 5 * np.exp(-t * 2.2) * .8
def gears(d): t = T(d); x = np.zeros(len(t)); r = np.random.default_rng(4)
for _ in range(0): pass
# ---------------- clock motif: ticks from start to tower, then loud tower mechanism
tick_end = L['tower']
t = 0.0
while t < tick_end: sfx.add(tick() * (1.4 if int(t) % 2 == 0 else 1.0), t, .35); t += .5
t = L['room']
while t < DUR - 2.0:
    sfx.add(lp(tick() * 3, 2500), t, .3); sfx.add(thump(70, .12) * .3, t + .02, .22); t += .5
music.add(pad([55, 82.4, 110, 116.5], DUR, 380, .003), 0, .55)
# hook: letter slides under the door
sfx.add(paper(1.2), L['hook'] + .5, .7)
sfx.add(boom(2.0, 60, 30), C('date', 1), .55); sfx.add(rev_cymbal(.7), C('date', 1) - .7, .4)
sfx.add(muffle(np.tile(paper(.3), 1), 1500), L['never'] + .2, .3)
sfx.add(np.sin(2 * np.pi * 1046 * T(.4)) * np.exp(-T(.4) * 8) * .2, L['noah'] + .3, .5)
sfx.add(bell(440, 2.5) * .6, L['midnight'] + .8, .5); sfx.add(paper(.9), L['midnight'] + 1.0, .6)
heartbeat(L['midnight'] + 1.2, 80, L['parents'], .4)
sfx.add(rip(), L['empty'] + .2, .4); sfx.add(boom(1.6, 55, 28) * .7, C('empty', 1) + .5, .4); sfx.add(screech(.9) * .5, C('empty', 1) + .5, .18)
music.add(sum(piano(f, 3.0) for f in (220, 261.6, 329.6)) * .4, L['parents'] + .1, .3)
for k in range(5): tb = T(.25); sfx.add(np.sin(2 * np.pi * (3200 + 700 * np.sin(2 * np.pi * 12 * tb)) * tb) * np.exp(-tb * 9) * .1, L['town'] + .3 + k * .5, .4)
sfx.add(lp(noise(2.0), 900) * .15 * np.sin(np.pi * T(2.0) / 2.0), C('town', 1), .5)
knocks(L['mayor'] + .15, .9, .2)
sfx.add(thump(55, .4), C('mayor', 2), .6)
sfx.add(creak(1.4), C('tower', 1) + .1, .55); sfx.add(wind(3.0, 1.6), C('tower', 1), .5)
for k in range(8): sfx.add(reverb(footstep(), 1.4, .45), L['room'] - 1.0 + k * .12, .2)
sfx.add(riser(1.8), L['room'] - .2, .4); sfx.add(boom(2.2, 70, 30) * .6, L['room'] + 1.6, .5)
sfx.add(scratchpen(2.4), L['oldman'] + .4, .7); sfx.add(scratchpen(1.2), L['late'] + .1, .6)
sfx.add(stab() * .6, C('late', 1) + .6, .45)
sfx.add(riser(2.0), L['familiar'], .28)
sfx.add(whoosh(.6, 500, 3000), L['hood'] + .4, .5)
sfx.add(rev_cymbal(.9), L['face'] - .9, .7); sfx.add(boom(3.0, 80, 24), L['face'] - .35, .4); sfx.add(stab(), L['face'] - .35, .22); sfx.add(screech(1.2) * .6, C('face', 1), .22)
heartbeat(L['face'] + .5, 100, L['seal'], .38)
sfx.add(np.sin(2 * np.pi * 55 * T(2.5)) * np.exp(-T(2.5) * 1.2) * .6, C('pen', 1), .7)
sfx.add(paper(.6), L['seal'] + .2, .5); sfx.add(thump(90, .3), C('seal', 1) - .1, .6); sfx.add(boom(1.4, 60, 30) * .5, C('seal', 2) + .4, .55)
sfx.add(whoosh(1.0, 300, 6000), L['gone'] + .2, .6); for_k = [sfx.add(paper(.3), L['gone'] + .3 + k * .08, .4) for k in range(8)]
music.add(sum(piano(f, 4.0) for f in (174.6, 220, 261.6)) * .4, L['understood'] + .2, .35)
sfx.add(scratchpen(3.0), L['writer'] + .3, .7)
for k in range(3): sfx.add(bell(196, 4.0), L['writer'] + .6 + k * 1.1, .55)
sfx.add(boom(3.0, 50, 22) * .7, L['writer'] + .6, .5)
# ---------------- voice + mix
def load_vo(path, wet, rsec):
    v, sr = sf.read(path); v = resample_poly(v, SR, sr)[:N]; v = np.pad(v, (0, N - len(v))); v = hp(v, 80)
    return reverb(v, rsec, wet) if wet else v
voN = load_vo('build/vo_N.wav', 0, 0)  # dry narrator
vo = voN
vo = vo / (np.max(np.abs(vo)) + 1e-9) * .8
envv = lp(np.abs(vo), 6, 1); envv = envv / (envv.max() + 1e-9)
duck = 1 - .65 * np.clip(envv * 3, 0, 1)
bed = (music.st() * duck[:, None] * .55 + sfx.st() * (1 - .3 * np.clip(envv * 3, 0, 1))[:, None] * .7) * .95
mix = bed + np.stack([vo, vo], 1)
fade = np.ones(N); i0 = int((DUR - 1.2) * SR); fade[i0:] = np.linspace(1, 0, N - i0) ** 2   # music/sfx tail fade; the voice has finished by then; mix *= fade[:, None]
mix /= np.max(np.abs(mix)) / .95  # no saturation: loudnorm handles peaks
sf.write('build/mix.wav', mix.astype(np.float32), SR)
sf.write('build/bed.wav', bed.astype(np.float32), SR); sf.write('build/vomix.wav', vo.astype(np.float32), SR)
print('mix ok')
