"""Procedural sound design + music for the short, mixed with the voiceover.
Everything is synthesized here (no samples). Output: build/mix.wav (48 kHz stereo). (One Dollar Boy)"""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 117.3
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
def kaching(g=1.0):
    t = T(.7); bell = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * d) for f, d in ((2093, 5), (2637, 6), (3136, 7)))
    drawer = lp(noise(.12), 3000) * np.exp(-T(.12) * 40)
    x = bell * .35; x[:len(drawer)] += drawer * .8; return x * g
def pluck(f, dur=1.2, bright=.5):
    n = int(SR * dur); p = max(2, int(SR / f)); buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n): out[i] = buf[i % p]; buf[i % p] = bright * .5 * (buf[i % p] + buf[(i + 1) % p]) + (1 - bright) * buf[i % p] * .996
    return lp(out, 5000) * .6
def strum(chord, at, bus, g=.35, down=True):
    for j, f in enumerate(chord if down else chord[::-1]): bus.add(pluck(f, 1.0, .5), at + j * .012, g)
def trombone():
    t = T(1.6); seg = [(0, .35, 233), (.35, .7, 220), (.7, 1.05, 207), (1.05, 1.6, 196)]
    x = np.zeros(len(t))
    for a, b, f in seg:
        m = (t >= a) & (t < b); vib = 1 + (.02 * np.sin(2 * np.pi * 6 * t) if b == 1.6 else 0)
        x[m] = saw(f * (vib[m] if b == 1.6 else 1), t[m]) * np.minimum(1, (t[m] - a) * 30)
    return lp(x, 1200) * np.minimum(1, (1.6 - t) * 4) * .5
def bonk():
    t = T(.35); return (np.sin(2 * np.pi * (180 * np.exp(-t * 4)) * t) * np.exp(-t * 10) + lp(noise(.35), 600) * np.exp(-t * 30) * .4)
def scratch():
    t = T(.4); f = 300 + 900 * np.abs(np.sin(2 * np.pi * 3 * t)); return bp(noise(.4), 400, 3000) * np.abs(np.sin(2 * np.pi * 5 * t)) * .8
def slot_jingle():
    out = np.zeros(int(SR * 1.6)); notes = [523, 659, 784, 1046, 784, 1046, 1318, 1568]
    for i, f in enumerate(notes): x = np.sign(np.sin(2 * np.pi * f * T(.15))) * np.exp(-T(.15) * 12) * .25; s0 = int(i * .09 * SR); out[s0:s0 + len(x)] += x
    for i in range(6): x = np.sin(2 * np.pi * 2093 * T(.1)) * np.exp(-T(.1) * 30) * .3; s0 = int((.8 + i * .1) * SR); out[s0:s0 + len(x)] += x
    return out
def chime(fs=(1046, 1318, 1568, 2093)):
    out = np.zeros(int(SR * 2.5))
    for i, f in enumerate(fs): x = np.sin(2 * np.pi * f * T(2.0)) * np.exp(-T(2.0) * 2.5) * .3; s0 = int(i * .09 * SR); out[s0:s0 + len(x)] += x
    return out
def vwoom():
    t = T(1.0); f = 400 * np.exp(-t * 3) + 40; ph = 2 * np.pi * np.cumsum(f) / SR; return np.sin(ph) * np.exp(-t * 1.5) * .7 + whoosh(1.0, 3000, 200) * .4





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


L = tl['lines']; CARDS = tl['cards']
def C(i, n=0): return [c for c in CARDS if c['id'] == i][n]['start']
ids = list(L); nxt = lambda i: L[ids[ids.index(i) + 1]] if ids.index(i) + 1 < len(ids) else DUR
def twinkle(f, g=1.0):
    t = T(1.4); return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 6)) * np.exp(-t * 3.2) * .25 * g
def birds(at, dur, seed=1):
    r = np.random.default_rng(seed); t = at
    while t < at + dur:
        tb = T(r.uniform(.08, .18)); f0 = r.uniform(2600, 4200); sfx.add(np.sin(2 * np.pi * (f0 + 600 * np.sin(2 * np.pi * r.uniform(8, 18) * tb)) * tb) * np.exp(-tb * 12) * .1, t, .5, pan=r.uniform(-.8, .8)); t += r.uniform(.2, 1.0)
def leaves(dur, g=1.0): t = T(dur); return bp(noise(dur), 1500, 7000) * (.5 + .5 * np.sin(2 * np.pi * .3 * t)) * .1 * g
def crack(): d = .6; t = T(d); x = bp(noise(d), 300, 4000) * np.exp(-t * 9) * 1.2 + np.sin(2 * np.pi * 70 * t) * np.exp(-t * 6) * .6; return np.tanh(x * 1.5)
def groan(d=2.0): t = T(d); f = 70 + 25 * np.sin(2 * np.pi * .7 * t); ph = 2 * np.pi * np.cumsum(f) / SR; return lp(np.sign(np.sin(ph)) * .4 + np.sin(ph * 2) * .3, 600) * np.sin(np.pi * t / d) * .6
def zip_(d=1.4): t = T(d); return bp(noise(d), 2000, 6000) * (t / d) * np.exp(-((t - d * .8) ** 2) * 4) * .4 + np.sin(2 * np.pi * (1200 + 600 * t / d) * t) * .03
def stomp(): return boom(1.6, 60, 22) * .45
def rain(d, g=1.0): t = T(d); return (bp(noise(d), 1500, 9000) * .2 + lp(noise(d), 400) * .1) * np.minimum(1, t / 1.0) * np.minimum(1, (d - t) / 1.0) * g
def bigdrop(): t = T(.5); return np.sin(2 * np.pi * (900 * np.exp(-t * 8) + 200) * t) * np.exp(-t * 7) * .4
def kettle(d=2.0): t = T(d); return np.sin(2 * np.pi * (1800 + 40 * np.sin(2 * np.pi * 6 * t)) * t) * np.minimum(1, t / 1) * .05
# ---------------- ambience per world
tree0, treeEnd = 0, L['rope']
music.add(wind(treeEnd, .8), 0, .6) if 'wind' in dir() else None
music.add(leaves(L['dying']), 0, .7); birds(0, L['dying'], 3)
sfx.add(zip_(), L['fun'], .6); sfx.add(clip('cheer2') if False else np.zeros(10), L['fun'], 0)
sfx.add(click(2800, .05, 1.0), C('fun', 1) + .4, .3); sfx.add(bp(noise(.4), 400, 2000) * np.exp(-T(.4) * 6) * .3, C('fun', 1) + .6, .35)
sfx.add(boom(1.2, 80, 40) * .4, L['rule'] + .2, .4)
music.add(leaves(L['rope'] - L['dying'], 1.6), L['dying'], .7)
sfx.add(crack(), C('brown', 1) + .3, .45); sfx.add(crack(), C('brown', 1) + 1.0, .3)
sfx.add(crack(), L['bakery'] + .5, .4); sfx.add(whoosh(1.6, 3000, 300), L['bakery'] + .8, .3)
sfx.add(groan(2.2), L['groan'], .4); sfx.add(groan(1.6), L['groan'] + 1.2, .3)
sfx.add(crack(), C('pray', 1) + .5, .55); sfx.add(click(1500, .06, 1.0), C('pray', 2) + .2, .3)
# night / rope / descent
music.add(crickets(L['dying'] - L['rope'] + 12, .8) if False else np.zeros(10), L['rope'], 0)
sfx.add(bp(noise(.5), 600, 3000) * np.sin(np.pi * T(.5) / .5) * .3, L['rope'] + .4, .5)
music.add(wind(L['soft'] - L['rope'], 1.8) if 'wind' in dir() else np.zeros(10), L['rope'], .7)
for k in range(10): sfx.add(bp(noise(.25), 300, 1500) * np.exp(-T(.25) * 9) * .25, L['cold'] + k * .55, .35)
sfx.add(bp(noise(1.2), 2000, 7000) * np.linspace(0, 1, int(SR * 1.2)) * .3, L['fray'] + .3, .5)
sfx.add(np.tanh(bp(noise(.25), 800, 6000) * 4) * np.exp(-T(.25) * 12) * .8, C('fray', 1) + .95, .7)
sfx.add(whoosh(1.6, 300, 4000), L['fell'], .7)
sfx.add(thump(55, .5) * 1.2, L['soft'] + .45, .8); sfx.add(bp(noise(.5), 300, 2000) * np.exp(-T(.5) * 6) * .4, L['soft'] + .48, .6)
for k in range(12): sfx.add(footstep(), L['stones'] - .4 + k * .4, .35)
sfx.add(boing() if 'boing' in dir() else np.zeros(10), C('stones', 1) + .2, .4)
for k in range(10): sfx.add(footstep(), L['wall'] + k * .38, .2)
for k in range(8): sfx.add(bp(noise(.15), 800, 4000) * np.exp(-T(.15) * 20) * .3, L['edge'] + .1 + k * .16, .4)
# kitchen
sfx.add(rev_cymbal(.8), C('edge', 1) - .7, .5); sfx.add(boom(2.4, 70, 28) * .8, C('edge', 1) + .05, .6)
music.add(kettle(L['emma'] - L['kitchen']), L['kitchen'], .2)
for k in range(10): sfx.add(tick(), L['kitchen'] + k * 1.0, .25) if 'tick' in dir() else None
sfx.add(boom(2.6, 60, 24) * .5, L['plant'] + .05, .5); sfx.add(boom(2.6, 60, 24) * .5, L['pot'] + 1.2, .5)
for k in range(6): sfx.add(stomp(), L['shaking'] + .2 + k * .6, .3)
for k in range(4): sfx.add(stomp(), L['footsteps'] + k * .45, .45)
sfx.add(boom(3.0, 50, 20) * .5, C('thunder', 1) + .9, .6)
sfx.add(whoosh(.5, 800, 5000), C('water', 2) - .1, .4)
for k in range(6): sfx.add(stomp(), L['ran'] + .7 + k * .3, .6 - k * .08)
# rain & happy ending
music.add(rain(nxt('drops') - L['rain'] + 4, 1.0), L['rain'], .5)
for k in range(14): sfx.add(bigdrop(), L['drops'] + k * .22, .3, pan=np.sin(k) * .7)
music.add(rain(L['cookies'] - L['sunday'] + .5, .8), L['sunday'], .8)
birds(L['green'], L['sunday'] - L['green'], 9); birds(L['cookies'], DUR - L['cookies'], 13)
for k in range(5): sfx.add(twinkle([1046, 1318, 1568, 2093, 2637][k]), L['green'] + k * .2, .5)
for k in range(4): sfx.add(twinkle([1568, 1318, 1046, 2093][k], 1.2), C('sunday', 2) + k * .18, .55)

# new beats
for k in range(8): sfx.add(footstep(), L['shortcuts'] + k * .17, .3, pan=.2 * (-1) ** k)
sfx.add(zip_(), C('shortcuts', 1), .6)
sfx.add(shimmer(1.5) * .5, L['cinnamon'] + .2, .35)
for k in range(10): sfx.add(footstep(), L['ant'] + k * .2, .18)
sfx.add(whoosh(2.0, 2500, 400) * .5, L['cookies'] + .3, .4); sfx.add(thump(70, .5), L['cookies'] + 2.1, .6)
for k in range(5): sfx.add(twinkle([1046, 1318, 1568, 2093, 2637][k]), L['cookies'] + 2.1 + k * .12, .5)
# dancing on the bridges: clap-stomp groove
t = C('green', 1)
while t < L['truth']: sfx.add(thump(90, .15) * .6, t, .35); sfx.add(bp(noise(.08), 1500, 6000) * np.exp(-T(.08) * 40), t + .27, .3); t += .54
# ---------------- music: adventure theme -> tension -> wonder -> joy
CH = {'C': [261.6, 329.6, 392.0], 'G': [196.0, 293.7, 392.0], 'Am': [220.0, 261.6, 329.6], 'F': [174.6, 261.6, 349.2], 'Dm': [146.8, 220.0, 293.7], 'E': [164.8, 246.9, 329.6]}
def pizz(t0, t1, notes, bpm, g=.3):
    beat = 60 / bpm / 2; t = t0; i = 0
    while t < t1 - .05: music.add(pluck(notes[i % len(notes)], .35, .45), t, g); t += beat; i += 1
def strum_seq(t0, t1, seq, bpm, g=.24):
    beat = 60 / bpm; t = t0; i = 0
    while t < t1 - .05: ch = CH[seq[(i // 4) % len(seq)]]; strum(ch, t, music, g, True); t += beat; i += 1
strum_seq(0, L['dying'], ['C', 'G', 'Am', 'F'], 104)
pizz(0, L['dying'], [523, 659, 784, 659, 587, 784, 880, 784], 104, .14)
music.add(pad([110, 130.8, 164.8], L['rope'] - L['dying'], 700), L['dying'], .5)
music.add(pad([98, 116.5, 146.8], L['soft'] - L['rope'], 500), L['rope'], .55)
music.add(pad([110, 164.8, 220], L['edge'] - L['soft'], 900), L['soft'], .45)
pizz(L['ground'], L['edge'], [220, 261.6, 329.6, 261.6], 92, .18)
music.add(choir([261.6, 329.6, 392.0, 523.3], L['emma'] - C('edge', 1)), C('edge', 1), .18)
music.add(pad([65.4, 98, 130.8, 196], L['emma'] - C('edge', 1), 1200), C('edge', 1), .3)
music.add(pad([55, 58.3, 82.4], L['rain'] - L['shaking'], 500), L['shaking'], .3)
music.add(choir([220, 261.6, 329.6], L['green'] - L['rain']), L['rain'], .25)
strum_seq(L['green'], DUR - .2, ['C', 'F', 'G', 'C'], 112, .26)
pizz(L['green'], DUR - .2, [784, 659, 784, 1046, 880, 784, 659, 523], 112, .14)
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
