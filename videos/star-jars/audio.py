"""Procedural sound design + music for the short, mixed with the voiceover.
Everything is synthesized here (no samples). Output: build/mix.wav (48 kHz stereo). (One Dollar Boy)"""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 64.9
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





L = tl['lines']; CARDS = tl['cards']
def C(i, n=0): return [c for c in CARDS if c['id'] == i][n]['start']
ids = list(L); nxt = lambda i: L[ids[ids.index(i) + 1]] if ids.index(i) + 1 < len(ids) else DUR
def twinkle(f, g=1.0):
    t = T(1.4); return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t * 6)) * np.exp(-t * 3.2) * .25 * g
def sparkles(at, dur, n, seed=1, g=.5):
    r = np.random.default_rng(seed); scale = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0, 2349.3, 2637.0]
    for k in range(n): sfx.add(twinkle(scale[r.integers(0, 8)]), at + r.uniform(0, dur), g * r.uniform(.5, 1), pan=r.uniform(-.8, .8))
def crickets(at, dur, g=1.0):
    t = T(dur); x = np.sin(2 * np.pi * 4300 * t) * (np.sin(2 * np.pi * 28 * t) > .2) * ((t * 1.3) % 1 < .3) + np.sin(2 * np.pi * 3900 * t) * (np.sin(2 * np.pi * 24 * t) > .3) * (((t + .45) * 1.1) % 1 < .25)
    return lp(x, 6000) * .035 * g
def wind(dur, g=1.0): t = T(dur); return lp(noise(dur), 450) * (.6 + .4 * np.sin(2 * np.pi * .11 * t)) * .22 * g
def owl():
    out = np.zeros(int(SR * 1.3))
    for k, (s0, d) in enumerate(((0, .35), (.5, .25), (.8, .45))): t = T(d); x = np.sin(2 * np.pi * (380 - 40 * t / d) * t) * np.sin(np.pi * t / d) ** 2 * .3; i = int(s0 * SR); out[i:i + len(x)] += x
    return lp(out, 1200)
def leaf_step():
    d = .14; x = bp(noise(d), 700, 5000) * np.exp(-T(d) * 25) * .5; th = thump(100, .1); x[:len(th)] += th[:len(x)] * .3; return x
def fall_whoosh(dur=1.6): t = T(dur); x = whoosh(dur, 4000, 600) * .8; return x
def musicbox(at, notes, step=.32, g=.3):
    for k, f in enumerate(notes):
        if f: music.add(twinkle(f, 1.3), at + k * step, g)
# ambience
music.add(wind(DUR, 1.0), 0, .8)
music.add(crickets(DUR, 1.0), 0, .9)
sfx.add(owl(), L['silent'] + 1.4, .5, pan=-.6); sfx.add(owl(), L['wishyou'] - 4, .35, pan=.6)
# falling stars
for at, d in ((C('star', 1) - .1, 1.6), (C('mia', 1), 1.8), (C('home', 1), 1.4), (L['wishyou'] + .6, 1.8)):
    sfx.add(fall_whoosh(d), at, .45); sfx.add(shimmer(2.0), at + d - .1, .45); sparkles(at + d - .1, .6, 6, int(at), .5)
sfx.add(chime((784, 988, 1175, 1568)), L['star'] + .1, .45)
for k in range(8): sfx.add(leaf_step(), C('flash', 1) + k * .38, .45, pan=.1 * (-1) ** k)
for k in range(10): sfx.add(leaf_step(), L['silent'] + k * .38, .4)
sfx.add(click(3000, .04, 1.0), L['flash'] + .4, .35)
sparkles(L['light'] + .3, 1.2, 8, 3, .45)
sparkles(L['tree'], nxt('inside') - L['tree'], 40, 5, .4)
for k in range(5): sfx.add(leaf_step(), L['footsteps'] + .1 + k * .3, .55 - k * .05)
sfx.add(click(1800, .05, .8), L['grandma'] + .3, .3)
sparkles(C('wish', 1), 2.0, 14, 9, .45)
sparkles(C('home', 0), 1.0, 5, 11, .5)
for k in range(5): sfx.add(leaf_step(), L['oldest'] + k * .3, .35)
sfx.add(click(2600, .05, 1.0), C('oldest', 1) + .2, .4)
musicbox(L['name'], [1568, 1318, 1046, 1318, 1568, 2093])
sfx.add(shimmer(2.5), L['born'] + .1, .45)
sfx.add(bp(noise(.4), 400, 2000) * np.sin(np.pi * T(.4) / .4) * .2, L['empty'] + .3, .4)
# music: warm pads + music box theme
pads = [('star', [130.8, 196.0, 261.6, 329.6]), ('mia', [110.0, 164.8, 220.0, 261.6]), ('silent', [98.0, 146.8, 196.0, 246.9]), ('tree', [130.8, 196.0, 261.6, 329.6, 392.0]), ('footsteps', [110.0, 164.8, 220.0]), ('wish', [130.8, 196.0, 261.6, 329.6]), ('name', [174.6, 220.0, 261.6, 349.2]), ('empty', [130.8, 196.0, 261.6, 329.6, 392.0])]
for i, (id_, chord) in enumerate(pads):
    t0 = L[id_]; t1 = L[pads[i + 1][0]] if i + 1 < len(pads) else DUR; music.add(pad(chord, t1 - t0 + .6, 1100), t0, .4 if id_ not in ('tree', 'empty') else .55)
music.add(choir([261.6, 329.6, 392.0], nxt('thousands') - L['tree'] + .5), L['tree'], .25)
music.add(choir([261.6, 329.6, 392.0, 523.3], DUR - L['empty']), L['empty'], .3)
theme = [1046, 0, 1318, 1568, 0, 1318, 1175, 0, 1046, 0, 880, 0, 784, 0, 0, 0]
for at in (L['star'] + 1.0, L['mia'] + .5, L['footsteps'] + .5, L['eleven'], L['wishyou'] - .4): musicbox(at, theme, .3, .22)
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
