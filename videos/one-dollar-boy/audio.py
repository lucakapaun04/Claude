"""Procedural sound design + music for the short, mixed with the voiceover.
Everything is synthesized here (no samples). Output: build/mix.wav (48 kHz stereo). (One Dollar Boy)"""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 64.0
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
# ---------------- SFX
sfx.add(chime((784, 988, 1175, 1568)), 0.0, .7)
for j in range(9): sfx.add(kaching(), .15 + j * .2 + .3, .4, pan=rng.uniform(-.6, .6))
for n, at, p in (('cheer1', .7, -.4), ('cheer2', 1.1, .4), ('cheer3', 1.6, -.2), ('cheer4', 2.1, .3)): sfx.add(clip(n), at, .4, pan=p)
sfx.add(murmur(2.9) * 2.5, 0.1, .45)
sfx.add(whoosh(.25, 500, 4000), L['one'] + .15, .3)
sfx.add(piano(1046, 1.5) * .6, L['one'] + 1.3, .55)
sfx.add(whoosh(.3, 400, 6000), L['neighbor'] - .05, .45); sfx.add(kaching(1.2), L['neighbor'] + .1, .6); sfx.add(clip('richlaugh'), L['neighbor'] + 1.1, .5, pan=-.2)
k0 = L['kids']
for n, dt, p in (('kidlaugh1', .05, -.5), ('kidlaugh2', .3, .5), ('kidlaugh3', .7, 0), ('kidtease', C('kids', 1) - k0 + .1, .3), ('kidlaugh1', 2.2, .5)): sfx.add(reverb(clip(n), .8, .25), k0 + dt, .38, pan=p)
sfx.add(trombone(), C('kids', 1) + .6, .45)
for k in range(5): sfx.add(footstep(), L['cried'] + .1 + k * .3, .2)
for n in range(14):
    at = L['every'] + n / 6.5
    if at < L['save']: sfx.add(piano(1046, .5) * .5, at, .32)
sfx.add(bp(noise(.4), 1500, 7000) * np.sin(np.pi * T(.4) / .4) * .3, L['save'] + .05, .6)
sfx.add(click(3800, .08, 1.5), C('save', 1) - .1, .5)
for k in range(8): sfx.add(footstep(), L['spent'] + k * .17, .25, pan=rng.uniform(-.5, .5))
sfx.add(whoosh(.8, 3000, 300), L['spent'] + .3, .3)
for i in range(3):
    at = C('buys', i); sfx.add(kaching(), at + .03, .55); sfx.add(whoosh(.45, 3000, 300), at + .3, .35)
sfx.add(bonk(), C('buys', 2) + .8, .5)
sfx.add(whoosh(.3, 6000, 800), L['never'] + .85, .3); sfx.add(kaching(1.2), L['never'] + 1.2, .5)
for n, dt, p in (('kidlaugh2', .1, .4), ('richlaugh', .4, -.2), ('kidlaugh3', .9, .5)): sfx.add(clip(n), L['jarlaugh'] + dt, .4, pan=p)
t = L['days']
while t < L['morning'] - .3: sfx.add(click(2200, .03), t, .22); t += .1
for k in range(10): sfx.add(click(4000 + k * 150, .04, 1.2), L['days'] + .1 + k * .2, .22)
sfx.add(hp(noise(1.2), 5000) * np.linspace(0, 1, int(SR * 1.2)) ** 2 * .3, L['morning'], .6)
sfx.add(clip('gasp'), L['million'] - .3, .3)
M = L['million']
sfx.add(boom(2.5, 90, 30), M, .7); sfx.add(slot_jingle(), M + .05, .4); sfx.add(shimmer(2.5), M, .6)
for k in range(6): sfx.add(click(1500 + k * 300, .05, 1.0), M + .1 + k * .07, .3, pan=rng.uniform(-.7, .7))
sfx.add(whoosh(.25, 600, 4000), C('check', 1) - .1, .3); sfx.add(kaching(1.3), C('check', 1), .6); sfx.add(clip('cheer2'), C('check', 1) + .15, .35)
sfx.add(lp(noise(2.0), 600) * .3, L['quiet'], .5)
tb = T(.3); sfx.add(np.sin(2 * np.pi * (3000 + 800 * np.sin(2 * np.pi * 14 * tb)) * tb) * np.exp(-tb * 8) * .2, L['quiet'] + .5, .6)
sfx.add(scratch(), L['zero'] - .05, .55)
half = (nxt('zero') - L['zero']) / 2
for at in (L['zero'], L['zero'] + half, L['noteven']): sfx.add(bonk(), at, .65); sfx.add(whoosh(.2, 800, 6000), at - .12, .22)
sfx.add(whoosh(.3, 3000, 500), L['noteven'] + .15, .3); sfx.add(click(2500, .05, 1.3), L['noteven'] + .6, .45)
for k in range(22): sfx.add(footstep(), L['want'] + k * .065 + rng.uniform(0, .04), .33, pan=rng.uniform(-.7, .7))
for n, dt, p in (('please1', .8, -.4), ('please2', 1.2, .5), ('please3', 1.7, -.1), ('please4', 2.4, .4), ('please5', 3.0, -.5)): sfx.add(clip(n), L['want'] + dt, .3, pan=p)
for k in range(4): sfx.add(thump(110, .2), L['want'] + 2.0 + k * .16, .45)
sfx.add(shimmer(1.0) * .6, L['gifts'], .4)
sfx.add(piano(523, 3.0) + piano(659, 3.0) + piano(784, 3.0), C('keep', 1), .35)
sfx.add(whoosh(.45, 300, 5000), L['share'] - .05, .45)
for i in range(13): sfx.add(kaching(.8), L['share'] + .3 + i * .06, .22, pan=rng.uniform(-.7, .7))
for n, dt, p in (('cheer2', .4, -.4), ('cheer1', .7, .5), ('cheer4', 1.1, 0), ('cheer3', 1.6, -.3), ('cheer1', 2.2, .3)): sfx.add(clip(n), L['share'] + dt, .38, pan=p)
sfx.add(vwoom(), L['message'], .7)
hum = lambda d: (np.sin(2 * np.pi * 55 * T(d)) + .5 * np.sin(2 * np.pi * 110 * T(d))) * .25 * np.minimum(1, T(d) / .6)
sfx.add(hum(L['system'] - L['message']), L['message'] + .1, .5)
sfx.add(shimmer(2.0), L['message'] + .8, .5)
sfx.add(chime(), L['system'], .8); sfx.add(boom(2.5, 60, 30), L['system'], .4)
sfx.add(shimmer(3.0), C('system', 1) + .2, .5)
sfx.add(chime((523, 659, 784, 1046)), L['end'] + .1, .4)

# ---------------- music
CH = {'C': [261.6, 329.6, 392.0, 523.3], 'G': [196.0, 293.7, 392.0, 493.9], 'Am': [220.0, 329.6, 440.0, 523.3], 'F': [174.6, 261.6, 349.2, 440.0]}
seq = ['C', 'G', 'Am', 'F']
beat = 60 / 120; t = 0.0
while t < L['one'] - .1:
    ch = CH[seq[int(t / (beat * 2)) % 4]]; strum(ch, t, music, .3, True); strum(ch, t + beat * .5, music, .18, False); t += beat
beat2 = 60 / 92; t = L['neighbor']; seq2 = ['Am', 'F', 'C', 'G']
while t < L['save'] - .1:
    ch = CH[seq2[int((t - L['neighbor']) / (beat2 * 2)) % 4]]; strum(ch, t, music, .18, True); t += beat2
beat3 = 60 / 104; t = L['save']; i = 0
while t < L['morning'] - .1:
    ch = CH[seq[(i // 2) % 4]]
    if i % 2 == 0: music.add(sum(piano(f, 2.0) for f in ch[:3]) * .5, t, .3); music.add(thump(55, .3), t, .5)
    music.add(piano(ch[i % 3 + 1] * 2, 1.0) * .5, t + beat3 * .5, .2)
    if i % 2 == 1: music.add(bp(noise(.15), 800, 5000) * np.exp(-T(.15) * 30), t, .25)
    t += beat3; i += 1
for k, (dt, ch) in enumerate(((0, 'C'), (.6, 'C'), (1.3, 'F'), (2.0, 'G'), (2.8, 'C'), (3.6, 'G'), (4.3, 'C'))):
    if M + dt < L['quiet'] - .3:
        x = pad([f / 2 for f in CH[ch]] + CH[ch], .8 if k < 6 else 1.2, 3500, .006); music.add(x * 1.2, M + dt, .32)
music.add(boom(1.5, 70, 40), M + 1.3, .35)
dur = L['share'] - L['want']; tt = T(dur); trem = (1 + .5 * np.sin(2 * np.pi * 9 * tt))
music.add(pad([110, 130.8, 164.8, 220], dur, 1200) * trem, L['want'], .45)
step = (L['message'] - L['share']) / 4
for k, ch in enumerate(('C', 'G', 'Am', 'F')):
    at = L['share'] + k * step; music.add(pad([f / 2 for f in CH[ch]] + CH[ch], step + .1, 2800), at, .5); strum(CH[ch], at, music, .3)
music.add(choir([261.6, 329.6, 392.0], L['system'] - L['message'] + .2), L['message'], .2)
fin = DUR - L['system']
music.add(choir([261.6, 329.6, 392.0, 523.3], fin), L['system'], .4); music.add(pad([65.4, 130.8, 196.0], fin, 900), L['system'], .45)

# ---------------- voice + mix
def load_vo(path, wet, rsec):
    v, sr = sf.read(path); v = resample_poly(v, SR, sr)[:N]; v = np.pad(v, (0, N - len(v))); v = hp(v, 80)
    return reverb(v, rsec, wet) if wet else v
voN = load_vo('build/vo_N.wav', .06, .8)
voS = load_vo('build/vo_S.wav', .35, 2.6)
vo = voN + voS * 1.1
vo = vo / (np.max(np.abs(vo)) + 1e-9) * .8
envv = lp(np.abs(vo), 6, 1); envv = envv / (envv.max() + 1e-9)
duck = 1 - .65 * np.clip(envv * 3, 0, 1)
bed = (music.st() * duck[:, None] * .55 + sfx.st() * (1 - .3 * np.clip(envv * 3, 0, 1))[:, None] * .7) * .7
mix = bed + np.stack([vo, vo], 1)
fade = np.ones(N); i0 = int((DUR - 1.3) * SR); fade[i0:] = np.linspace(1, 0, N - i0) ** 1.5; mix *= fade[:, None]
mix /= np.max(np.abs(mix)) / .95  # no saturation: loudnorm handles peaks
sf.write('build/mix.wav', mix.astype(np.float32), SR)
sf.write('build/bed.wav', bed.astype(np.float32), SR); sf.write('build/vomix.wav', vo.astype(np.float32), SR)
print('mix ok')
