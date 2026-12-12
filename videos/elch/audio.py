"""Music + sound design for the moose short, mixed under the voiceover.
Everything is synthesized here (no samples). Event times are derived from
src/timeline_out.json with the same formulas main.js uses, so every hit lands
on its animation.  Output: build/mix.wav (48 kHz stereo, float)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
tl = json.load(open('src/timeline_out.json'))
END = round(round(tl['end'] + .05, 2) + 2.2, 2)
N = int(SR * (END + .05))
rng = np.random.default_rng(11)
L = tl['lines']
def C(i, n=0): return [c for c in tl['cards'] if c['id'] == i][n]['start']
FOLLOW = round(tl['end'] + .05, 2)

def T(sec): return np.arange(int(SR * sec)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def noise(sec): return rng.standard_normal(int(SR * sec))
def saw(f, t): return 2 * ((f * t) % 1) - 1
def adsr(n, a=.005, d=.1, s=.6, r=.2):
    t = np.arange(n) / SR; dur = n / SR
    e = np.where(t < a, t / a, np.where(t < a + d, 1 - (1 - s) * (t - a) / d, s))
    return e * np.clip((dur - t) / r, 0, 1)

class Bus:
    def __init__(s): s.L = np.zeros(N); s.R = np.zeros(N)
    def add(s, x, at, gain=1.0, pan=0.0):
        i = int(round(at * SR))
        if i >= N: return
        x = np.asarray(x)[: N - i] * gain
        if i < 0: x = x[-i:]; i = 0
        s.L[i:i + len(x)] += x * np.sqrt(.5 * (1 - pan)); s.R[i:i + len(x)] += x * np.sqrt(.5 * (1 + pan))
    def st(s): return np.stack([s.L, s.R], 1)

music, sfx = Bus(), Bus()

def reverb(x, sec=1.8, wet=.25, damp=5000):
    ir = lp(noise(sec), damp) * np.exp(-np.arange(int(SR * sec)) / SR * 6.9 / sec)
    ir /= np.sqrt(np.sum(ir ** 2))
    return x * (1 - wet) + fftconvolve(x, ir)[: len(x)] * wet

# ------------------------------------------------------------------ SFX library
def thud(f0=70, dur=.6, g=1.0, grit=.5):
    t = T(dur); f = f0 * (1 + 1.5 * np.exp(-t * 30))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) + lp(noise(dur), 900) * np.exp(-t * 22) * grit
    return x * g
def boom(dur=2.4, f0=60, g=1.0):
    t = T(dur); f = 28 + (f0 - 28) * np.exp(-t * 5)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8) + lp(noise(dur), 700) * np.exp(-t * 9) * .5
    return x * g
def whoosh(dur=.5, lo=300, hi=5000, rev=False):
    n = noise(dur); t = T(dur); out = np.zeros_like(n); ch = 480
    sweep = lo * (hi / lo) ** (t / dur)
    for i in range(0, len(n), ch):
        f = sweep[i]; seg = bp(n[max(0, i - 2400):i + ch], max(60, f * .6), min(20000, f * 1.6))
        out[i:i + ch] = seg[-len(n[i:i + ch]):]
    x = out * np.sin(np.pi * t / dur) ** 2
    return x[::-1] if rev else x
def stamp():
    t = T(.35); return (lp(noise(.35), 2500) * np.exp(-t * 30) + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 18)) * 1.0
def buzzer():
    t = T(.32); f = 140; x = np.sign(np.sin(2 * np.pi * f * t)) * .5 + np.sin(2 * np.pi * f * 1.5 * t) * .3
    return lp(x, 2200) * adsr(len(t), .005, .05, .8, .06)
def ding(f=1320, dur=1.2):
    t = T(dur); return sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (3 + 2 * k)) / k for k in (1, 2.76, 5.4)) * .5
def pop(f=600):
    t = T(.08); return np.sin(2 * np.pi * (f * (1 + 2 * np.exp(-t * 80))) * t) * np.exp(-t * 60)
def tok(f=900):
    t = T(.06); return (np.sin(2 * np.pi * f * t) * .6 + bp(noise(.06), 1500, 6000) * .5) * np.exp(-t * 90)
def clack():
    t = T(.12); return (bp(noise(.12), 1200, 5000) + np.sin(2 * np.pi * 420 * t) * .5) * np.exp(-t * 45)
def shimmer(dur=1.6, base=880):
    t = T(dur); x = sum(np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6)) * np.exp(-t * (1.6 + i * .3)) for i, r in enumerate((1, 1.5, 2, 2.5, 3, 4)))
    return reverb(x * .15 + hp(noise(dur), 7000) * np.exp(-t * 4) * .08, 1.5, .35)
def creak(dur=.8):
    t = T(dur); f = 90 + 40 * np.sin(2 * np.pi * 3 * t); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sign(np.sin(ph)) * (1 + .6 * np.sin(2 * np.pi * 23 * t)); return bp(x, 300, 2500) * np.sin(np.pi * t / dur) * .4
def crack():
    t = T(.5); x = np.zeros(len(t))
    for k in range(9): i = int(rng.uniform(0, .25) * SR); s = hp(noise(.04), 1500) * np.exp(-T(.04) * 80); x[i:i + len(s)] += s * rng.uniform(.4, 1)
    return x + lp(noise(.5), 300) * np.exp(-t * 8) * .6
def rumble(dur):
    t = T(dur); return lp(noise(dur), 160, 4) * 4 * np.sin(np.pi * t / dur) ** .6
def splash():
    t = T(.7); return (bp(noise(.7), 800, 7000) * np.exp(-t * 7) + lp(noise(.7), 400) * np.exp(-t * 12)) * .8
def plunk():
    t = T(.35); f = 300 * np.exp(-t * 4) + 120; return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 10) + bp(noise(.35), 600, 3000) * np.exp(-t * 20) * .4
def rainloop(dur):
    t = T(dur); x = bp(noise(dur), 1500, 9000) * .5 + lp(noise(dur), 600) * .3
    for _ in range(int(dur * 60)):
        i = int(rng.uniform(0, dur - .08) * SR); d = tok(rng.uniform(1500, 4000)) * rng.uniform(.05, .25); x[i:i + len(d)] += d
    return x * np.clip(t / .5, 0, 1) * np.clip((dur - t) / .5, 0, 1)
def thunder(dur=3.0):
    t = T(dur); x = lp(noise(dur), 220, 3) * 5 * (np.exp(-t * 1.2) * (1 + .6 * np.sin(2 * np.pi * 3 * t)))
    x += bp(noise(dur), 200, 1500) * np.exp(-t * 6) * .6
    return x * np.clip(t / .05, 0, 1)
def crackle(dur):
    x = lp(noise(dur), 900) * .08
    for _ in range(int(dur * 25)): i = int(rng.uniform(0, dur - .02) * SR); s = hp(noise(.015), 2000) * rng.uniform(.1, .5); x[i:i + len(s)] += s
    return x
def grind(dur):
    t = T(dur); return (bp(noise(dur), 1500, 6000) * (1 + .5 * np.sin(2 * np.pi * 14 * t)) * .4 + lp(noise(dur), 200) * .5) * np.clip(t / .1, 0, 1) * np.clip((dur - t) / .1, 0, 1)
def tick():
    t = T(.03); return np.sin(2 * np.pi * 3200 * t) * np.exp(-t * 200)
def rewind_snd(dur):
    t = T(dur); f = 300 + 2400 * (t / dur) ** 1.5; ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) * .3 + bp(noise(dur), 1000, 6000) * .4) * (1 + .5 * np.sin(2 * np.pi * 30 * t))
    return x * np.clip(t / .05, 0, 1) * np.clip((dur - t) / .05, 0, 1)
def sci(dur=1.4):
    t = T(dur); f = 400 + 800 * (t / dur); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * .3 * (1 + np.sin(2 * np.pi * 12 * t)) * .5
    return reverb(x * np.sin(np.pi * t / dur), 1.2, .4) + shimmer(dur, 1200) * .5
def horn():
    t = T(.5); f = 520 * (1 + .03 * np.sin(2 * np.pi * 6 * t)); x = saw(f, t) * .4 + saw(f * 1.5, t) * .2
    return lp(x, 2500) * adsr(len(t), .02, .1, .8, .15)
def chime_up(dur=1.0):
    out = np.zeros(int(SR * dur))
    for i, f in enumerate((784, 988, 1175, 1568)):
        s = ding(f, .9) * .5; j = int(i * .07 * SR); out[j:j + len(s)] += s[: len(out) - j]
    return out

# ------------------------------------------------------------------ extra sounds for this short
def hammer():
    t = T(.18); return (bp(noise(.18), 1500, 6000) * np.exp(-t * 60) + np.sin(2 * np.pi * 900 * t) * np.exp(-t * 50) * .6)
def bawk(f0=700):
    t = T(.32); f = f0 * (1 + .5 * np.sin(np.pi * t / .32)) * (1 + .08 * np.sin(2 * np.pi * 28 * t)); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sign(np.sin(ph)) * .3 + np.sin(2 * ph) * .3; return bp(x, 500, 3500) * adsr(len(t), .01, .05, .8, .08)
def hiss(dur=2.2):
    t = T(dur); x = hp(noise(dur), 2500, 3) * (np.exp(-t * 1.6) + .15) * np.clip(t / .02, 0, 1) * np.clip((dur - t) / .4, 0, 1)
    return x + bp(noise(dur), 300, 1500) * np.exp(-t * 4) * .4
def pour(dur):
    t = T(dur); return lp(noise(dur), 500) * (1 + .4 * np.sin(2 * np.pi * 7 * t)) * np.sin(np.pi * t / dur) ** .5 * 1.2
def foil_crinkle(dur):
    x = np.zeros(int(SR * dur))
    for _ in range(int(dur * 70)):
        i = int(rng.uniform(0, dur - .03) * SR); s = hp(noise(.02), 3000) * rng.uniform(.1, .6); x[i:i + len(s)] += s
    return x
def switch():
    t = T(.05); return hp(noise(.05), 2000) * np.exp(-t * 200) + np.sin(2 * np.pi * 1800 * t) * np.exp(-t * 150) * .5
def buzz_hum(dur):
    t = T(dur); return (np.sin(2 * np.pi * 100 * t) + .5 * np.sign(np.sin(2 * np.pi * 120 * t)) * .3) * .3
def shiver(dur):
    t = T(dur); return bp(noise(dur), 2000, 7000) * (np.sin(2 * np.pi * 9 * t) > 0) * .3
def door_creak(dur=.9):
    return creak(dur) * 1.4


def crunch(dur=.25):
    t = T(dur); return bp(noise(dur), 1500, 7000) * np.exp(-t * 18) * (1 + .5 * np.sin(2 * np.pi * 40 * t))
def plop():
    t = T(.18); return lp(noise(.18), 1800) * np.exp(-t * 30) + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 25) * .6
def saw_snd(dur):
    t = T(dur); return bp(noise(dur), 1200, 5000) * (.4 + .6 * np.abs(np.sin(2 * np.pi * 2.6 * t)))
def wind(dur):
    t = T(dur); x = bp(noise(dur), 300, 1600) * (.6 + .4 * np.sin(2 * np.pi * .3 * t + 1)); return x * np.clip(t / .4, 0, 1) * np.clip((dur - t) / .4, 0, 1)
def whistle(dur):
    t = T(dur); f = 900 + 300 * np.sin(2 * np.pi * .7 * t); return bp(noise(dur), 700, 1400) * .6 * np.sin(np.pi * t / dur)


def splat():
    t = T(.3); return lp(noise(.3), 1200) * np.exp(-t * 25) * 1.2 + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 30) * .5
def flap(dur):
    t = T(dur); return bp(noise(dur), 300, 2500) * (np.sin(2 * np.pi * 14 * t) > 0) * .6
def coo():
    t = T(.5); f = 420 * (1 + .1 * np.sin(2 * np.pi * 6 * t)); return lp(np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 + np.sin(2 * np.pi * 9 * t)) * .3, 900) * np.sin(np.pi * t / .5)
def sniff():
    t = T(.12); return bp(noise(.12), 2000, 7000) * np.sin(np.pi * t / .12) * .7
def hoof():
    t = T(.12); return lp(noise(.12), 500) * np.exp(-t * 40) + np.sin(2 * np.pi * 70 * t) * np.exp(-t * 30) * .6
def moo():
    t = T(1.0); f = 110 + 40 * np.sin(np.pi * t); ph = 2 * np.pi * np.cumsum(f) / SR; x = (np.sign(np.sin(ph)) * .3 + np.sin(ph)) * np.sin(np.pi * t)
    return lp(x, 900) * .6
def chew():
    x = np.zeros(int(SR * .8))
    for k in range(4): s = lp(noise(.08), 1500) * np.exp(-T(.08) * 40); i = int(k * .2 * SR); x[i:i + len(s)] += s
    return x
def tapclick():
    t = T(.06); return hp(noise(.06), 2500) * np.exp(-t * 150) + np.sin(2 * np.pi * 2200 * t) * np.exp(-t * 120) * .4

# ------------------------------------------------------------------ SFX timeline (mirrors main.js)
sfx.add(whoosh(.35, 300, 3000), C('toast', 7) - .25, .3); sfx.add(splat(), C('toast', 7) + .05, .8)
for k in range(6): sfx.add(tok(300) * .6, L['carpet'] + k * .3, .3)            # footsteps with the carpet
sfx.add(whoosh(.6, 200, 1200), C('carpet', 5), .5); sfx.add(thud(80, .3), C('carpet', 5) + .55, .4)
sfx.add(buzzer(), L['error'], .45); sfx.add(boom(.8, 60) * .5, L['error'], .4)
sfx.add(whoosh(.5, 1200, 300), L['sorry'] + .1, .25); sfx.add(splat() * .5, L['sorry'] + .85, .4)
sfx.add(whoosh(.4, 300, 1500), C('sorry', 5) + .05, .2)
for k in range(5): sfx.add(sniff(), L['raccoon'] + .3 + k * .28, .45)
sfx.add(flap(.8), L['pigeon'], .5); sfx.add(coo(), L['pigeon'] + .9, .5)
for k in range(6): sfx.add(hoof(), L['moose'] + k * .25, .55)
sfx.add(moo(), C('moose', 6), .45)
sfx.add(whoosh(.4, 500, 2500), L['give'] + .1, .25); sfx.add(chew(), L['favor'], .45)
for k in range(5): sfx.add(tok(500) * .5, C('favor', 3) + k * .1, .3)
sfx.add(tok(1500) * .5, L['move'], .2); sfx.add(tok(1300) * .5, L['move'] + .15, .2)
for k in range(5): sfx.add(hoof(), C('move', 3) + k * .25, .45)
sfx.add(whoosh(.5, 300, 3000), FOLLOW - .1, .35); sfx.add(tapclick(), FOLLOW + .85 + .15, .8); sfx.add(pop(900) * 1.5, FOLLOW + 1.1, .4)

# ------------------------------------------------------------------ music: quiet, quirky pizzicato loop (C major, 100 bpm)
B = 60 / 100
def pluck(f, dur=.25):
    t = T(dur); return (np.sin(2 * np.pi * f * t) + .4 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 18) * .5
seq = [261.6, 329.6, 392.0, 329.6, 293.7, 349.2, 440.0, 349.2, 246.9, 293.7, 392.0, 293.7, 261.6, 329.6, 392.0, 523.3]
bass = [130.8, 130.8, 146.8, 123.5]
t, i = 0.0, 0
while t < FOLLOW:
    music.add(pluck(seq[i % 16]), t, .5, pan=(-.3, .3)[i % 2])
    if i % 4 == 0: music.add(pluck(bass[(i // 4) % 4] / 2, .5) * 1.6, t, .6)
    t += B / 2; i += 1
music.add(pluck(523.3, .6) * 1.4, FOLLOW, .5); music.add(pluck(659.3, .6) * 1.4, FOLLOW + .1, .5); music.add(pluck(784, .8) * 1.4, FOLLOW + .2, .5)

# ------------------------------------------------------------------ voice
v, vsr = sf.read('build/vo_raw.wav', dtype='float64'); assert vsr == SR
v = np.pad(v, (0, max(0, N - len(v))))[:N]
v = hp(v, 70, 2)
# gentle peak control: smooth gain reduction above -1.5 dBFS of the normalised voice (no clipping, no saturation)
v = v / (np.max(np.abs(v)) + 1e-9) * 1.0
env = np.maximum.accumulate(np.abs(v)[::-1])[::-1] * 0 + np.abs(v)
att = int(SR * .002); rel = int(SR * .08)
g = np.ones(N); th = .7
over = np.abs(v) > th
if over.any():
    need = np.where(over, th / np.maximum(np.abs(v), 1e-9), 1.0)
    # look-ahead minimum, then smooth release
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    need = minimum_filter1d(need, size=att * 2 + 1)
    g = uniform_filter1d(need, size=rel)
    g = np.minimum(g, need)
v = v * g

# ducking envelope from the voice
vl = lp(np.abs(v), 8, 1); vl /= vl.max() + 1e-9
duck = 1 - .68 * np.clip(vl * 4, 0, 1)
m = music.st() * duck[:, None] * .22
s = sfx.st() * (1 - .45 * np.clip(vl * 4, 0, 1))[:, None] * .42
bed = m + s
fade = np.clip((END - np.arange(N) / SR) / .5, 0, 1)        # last half second fades out
bed *= fade[:, None]
mix = bed + np.stack([v, v], 1) * .78
mix *= fade[:, None] ** .5
peak = np.max(np.abs(mix)); mix = mix / peak * .89
sf.write('build/mix.wav', mix.astype(np.float32), SR, subtype='FLOAT')
print('mix ok', mix.shape, 'END', END, 'voice/bed rms', np.sqrt(np.mean(v ** 2)), np.sqrt(np.mean(bed ** 2)))
