"""Procedural sound design + music for the short, mixed with the voiceover.
Everything is synthesized here (no samples). Output: build/mix.wav (48 kHz stereo)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 60.0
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

# ------------------------------------------------------------------ SFX timeline
sfx.add(boom(2.5, 80, 26), 0.0, .9)
sfx.add(murmur(4.6), 0.0, .7)
sfx.add(buzz(11.4, 100), 0.0, .1)
sfx.add(whoosh(.45, 400, 6000), 2.9, .5); sfx.add(boom(2.0, 90, 30), 3.31, .9); sfx.add(buzz(1.2, 100), 3.31, .25)
for k in range(7): sfx.add(footstep(), 4.75 + k * .45, .35, pan=.2)
t = 7.7
while t < 10.15: sfx.add(click(2500 + rng.integers(0, 1500), .025), t, .25); t += 1 / 18
sfx.add(clunk(), 10.15, .8); sfx.add(boom(1.5, 60, 30), 10.15, .5)
sfx.add(whoosh(.4, 500, 5000, rev=True), 10.2, .35); sfx.add(murmur(1.0) * 2, 10.6, .7)
sfx.add(whoosh(.3, 600, 6000), 11.3, .4)
for k in range(10): sfx.add(footstep(), 11.6 + k * .12 + rng.uniform(0, .05), .35, pan=rng.uniform(-.6, .6))
sfx.add(click(1800, .05, 1.5), 12.98, .5); sfx.add(click(1400, .04), 13.15, .4)
for k in range(10): sfx.add(click(900 + k * 50, .02), 13.3 + k * .045, .25)
sfx.add(thump(70, .35), 13.85, .9); sfx.add(click(3500, .04, 1.4), 14.0, .5)
# night run
sfx.add(cricket(2.8), 14.4, .9)
for k in range(11): sfx.add(footstep(True), 14.45 + k * .26, .45, pan=.15 * (-1) ** k)
for k in range(5): sfx.add(lp(noise(.35), 1500) * np.sin(np.pi * T(.35) / .35), 14.6 + k * .5, .08)
for i in range(4): sfx.add(clunk(), 17.18 + i * .05, .6, pan=(-.6, .6, -.3, .3)[i])
sfx.add(siren(1.4), 17.35, .35)
# office
for k in range(5): sfx.add(click(1800, .03), 19.0 + k, .35); sfx.add(click(1500, .03), 19.5 + k, .2)
sfx.add(bp(noise(.4), 1500, 7000) * np.sin(np.pi * T(.4) / .4) * .3, 20.1, .7)
sfx.add(boom(1.8, 55, 28), 21.81, .6)
# bedroom
sfx.add(hp(noise(.5), 1200) * np.sin(np.pi * T(.5) / .5) ** 2 * .25, 23.6, .8)   # creak/inhale
sfx.add(whoosh(.35, 600, 4000), 23.75, .3); sfx.add(thump(80, .2), 23.95, .4)
heartbeat(24.0, 72, 29.9, .55)
# well + shaft
sfx.add(click(4200, .05, 1.2), 30.3, .6); sfx.add(click(3000, .06, 1.2), 30.42, .5)
sfx.add(grind(1.0), 30.5, .7); sfx.add(hp(noise(.8), 4000) * np.linspace(1, 0, int(SR * .8)) * .15, 30.6, .8)
sfx.add(whoosh(.6, 300, 3000), 30.95, .35)
for k in range(6): sfx.add(reverb(footstep(), 1.5, .5), 31.7 + k * .28, .35, pan=.3 * (-1) ** k)
sfx.add(lp(noise(1.7), 500) * .15, 31.65, .8)
# hall
hum = lambda d: (np.sin(2 * np.pi * 50 * T(d)) + .4 * np.sin(2 * np.pi * 100 * T(d)) + .15 * np.sin(2 * np.pi * 150 * T(d))) * .25
sfx.add(hum(21.5) * np.minimum(1, T(21.5) / .5), 33.3, .5)
for i, tt in enumerate((36.1, 37.445, 38.409)): sfx.add(whoosh(.25, 800, 7000), tt - .12, .35); sfx.add(thump(60, .3), tt, .5)
heartbeat(36.1, 96, 45.6, .5)
sfx.add(glitch(.4), 43.75, .5); sfx.add(boom(1.6, 70, 30), 43.75, .55)
for k in range(5): sfx.add(power_down(.9, 900 - k * 80), 45.9 + k * .38, .55, pan=rng.uniform(-.5, .5))
sfx.add(beep(1000, 1.0), 47.5, .25)
# alarm
sfx.add(klaxon(5.5) * np.minimum(1, T(5.5) / .05), 49.3, .32)
try:
    rv, rsr = sf.read('build/robot_raw.wav'); rv = resample_poly(rv, SR, rsr)
    rt = T(len(rv) / SR); rv = rv * (.6 + .4 * np.sin(2 * np.pi * 60 * rt)); rv = np.round(rv * 12) / 12
    sfx.add(reverb(bp(rv, 300, 3500), 1.6, .35), 49.45, .9)
except Exception as e: print('no robot voice', e)
sfx.add(boom(1.2, 90, 40), 50.99, .6)
for k in range(10):
    tb = 51.6 + k / 1.8
    if tb < 54.8: sfx.add(beep(1400, .1), tb, .25)
heartbeat(54.8, 60, 57.0, .7)
sfx.add(rev_cymbal(.8), 57.59, .7)
sfx.add(boom(3.0, 60, 24), 58.39, 1.0); sfx.add(shimmer(1.2), 58.39, .6)
sfx.add(glitch(.18), 59.27, .35)

# ------------------------------------------------------------------ music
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
A1, C2, E2, F1, G1, D2 = 55, 65.4, 82.4, 43.65, 49, 73.4
# 0–17: pulsing drone in A minor with piano
music.add(pad([A1, A1 * 2, E2 * 2], 17.2, 600) * 1.0, 0, .5)
t = 0.0
while t < 17.1:
    p = T(.18); music.add(lp(saw(110, p), 800) * np.exp(-p * 18) * .6, t, .35); t += 60 / 100 / 2
for tt, f in ((0.1, 440), (2.2, 523.25), (4.7, 659.3), (7.6, 622.3), (11.4, 466.2), (14.4, 440)):
    music.add(reverb(piano(f, 3.0), 2.5, .4), tt, .3)
music.add(pad([A1 * 2, C2 * 2, E2 * 2, A1 * 4], 3.0, 2500) * np.linspace(0, 1, int(SR * 3.0)) ** 2, 14.2, .5)  # rising strings
# 17.18–19: silence except low drone ; office drone
music.add(pad([F1, F1 * 2], 4.6, 400), 19.0, .4)
# 23.5–33: whisper section, low pad
music.add(pad([A1, E2, A1 * 2], 9.6, 500), 23.5, .35)
music.add(choir([220, 261.6, 329.6], 3.5), 29.9, .25)
# 33.3–54.8: choir + synth swell, rising
prog = [([A1, A1 * 2], [220, 261.6, 329.6], 33.3, 4.0), ([F1, F1 * 2], [174.6, 220, 261.6], 37.3, 4.0),
        ([C2, C2 * 2], [196, 261.6, 329.6], 41.3, 4.4), ([G1, G1 * 2], [196, 246.9, 293.7], 45.7, 3.6),
        ([A1, A1 * 2], [220, 261.6, 329.6, 440], 49.3, 5.6)]
for i, (bass, ch, at, d) in enumerate(prog):
    g = .45 + i * .12
    music.add(pad(bass + [b * 3 for b in bass], d + .5, 700 + i * 300), at, g)
    music.add(choir(ch, d + .5), at, .22 + i * .06)
t = 49.3
while t < 54.8:
    p = T(.12); music.add(lp(saw(110, p) + saw(220.5, p), 1400) * np.exp(-p * 20) * .5, t, .45); t += 60 / 132 / 2
# 54.8–57: drain
music.add(pad([A1, E2], 2.4, 300), 54.8, .3)
# 57.05–58.39 near silence: thin high tone
tt = T(1.4); music.add(np.sin(2 * np.pi * 1760 * tt) * .05 * np.linspace(0, 1, len(tt)), 57.0, 1)
music.add(choir([110, 164.8, 220, 261.6], 1.2) , 58.39, .3)

# ------------------------------------------------------------------ voice
def load_vo(path, wet, rsec):
    v, sr = sf.read(path); v = resample_poly(v, SR, sr)[:N]
    v = np.pad(v, (0, N - len(v)))
    v = hp(v, 80)
    return reverb(v, rsec, wet) if wet else v
voN = load_vo('build/vo_N.wav', .08, 1.0)
voM = load_vo('build/vo_M.wav', .22, 1.8)
vo = voN + voM * 1.05
vo = vo / (np.max(np.abs(vo)) + 1e-9) * .8
# ducking envelope from the voice
envv = lp(np.abs(vo), 6, 1); envv = envv / (envv.max() + 1e-9)
duck = 1 - .7 * np.clip(envv * 3, 0, 1)
m = music.st() * duck[:, None]
s = sfx.st() * (1 - .3 * np.clip(envv * 3, 0, 1))[:, None]
bed = (m * .5 + s * .65) * .5
mix = bed + np.stack([vo, vo], 1) * 1.0
if __import__('os').environ.get('STEMS'): sf.write('build/bed.wav', bed.astype(np.float32), SR); sf.write('build/vomix.wav', vo.astype(np.float32), SR)
# hard cut at 59.25 (only the end-card glitch remains)
cut = int(59.25 * SR); g = np.ones(N); g[cut:] = 0; mix[:, 0] *= g; mix[:, 1] *= g
mix += sfx.st() * .7 * (1 - g)[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= np.max(np.abs(mix)) / .95
sf.write('build/mix.wav', mix.astype(np.float32), SR)
print('mix ok', mix.shape)
