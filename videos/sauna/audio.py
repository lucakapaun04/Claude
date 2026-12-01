"""Music + sound design for the sauna short, mixed under the voiceover.
Everything is synthesized here (no samples). Event times are derived from
src/timeline_out.json with the same formulas main.js uses, so every hit lands
on its animation.  Output: build/mix.wav (48 kHz stereo, float)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
tl = json.load(open('src/timeline_out.json'))
END = round(tl['end'] + 1.4, 2)
N = int(SR * (END + .05))
rng = np.random.default_rng(11)
L = tl['lines']
def C(i, n=0): return [c for c in tl['cards'] if c['id'] == i][n]['start']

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

# ------------------------------------------------------------------ SFX timeline (mirrors main.js)
sfx.add(whoosh(.6, 200, 3000), .0, .2)
sfx.add(boom(1.2, 70) * .5, C('hook', 2), .5); sfx.add(thud(90, .4), C('hook', 2), .5); sfx.add(bp(noise(.6), 300, 3000) * np.exp(-T(.6) * 5), C('hook', 2) + .45, .3)
sfx.add(stamp(), C('hook', 2) + .5, .3)
# foundation: gravel, formwork knocks, concrete pour, check dings
sfx.add(rumble(.5) * .5 + bp(noise(.5), 800, 5000) * .3, L['found'], .5)
for i in range(4): sfx.add(hammer(), L['found'] + .3 + i * .14, .35, pan=rng.uniform(-.5, .5))
sfx.add(pour(C('found', 3) - C('found', 2)), C('found', 2), .5)
sfx.add(ding(1320), C('found', 3), .3); sfx.add(ding(1568), C('found', 3) + .3, .3)
# frame: rapid hammer + wood clacks
t = L['frame']
while t < L['congrats1'] - .1: sfx.add(hammer(), t, .3, pan=rng.uniform(-.6, .6)); sfx.add(clack() * .5, t + .05, .3); t += .13
sfx.add(pop(500) * 2, L['congrats1'], .5); sfx.add(horn(), L['congrats1'] + .05, .25); sfx.add(shimmer(1.4), L['congrats1'], .35)
for i in range(3): sfx.add(bawk(650 + i * 120), C('coop', 1) + i * .14, .45, pan=-.4 + i * .4)
sfx.add(bawk(800), C('coop', 1) + .7, .35)
# warm: rising tone
sfx.add(whoosh(1.0, 300, 2500), L['warm'] + .2, .2); sfx.add(stamp(), C('warm', 2), .35)
# insulation: soft pops
for i in range(18): sfx.add(pop(300 + rng.uniform(0, 300)), L['insul'] + i * (C('insul', 1) + .4 - L['insul']) / 18, .3, pan=rng.uniform(-.6, .6))
for i in range(5): sfx.add(thud(110, .25, .5), C('insul', 1) + .5 + i * .2, .3)
# foil
sfx.add(foil_crinkle(C('foil', 2) - L['foil']), L['foil'], .45)
sfx.add(hiss(1.2) * .5, C('foil', 2) + .4, .25); sfx.add(stamp(), C('foil', 2) + 1.6, .35)
# wood paneling: clacks
t = L['wood']
while t < C('wood', 2): sfx.add(clack(), t, .3, pan=rng.uniform(-.5, .5)); t += .09
sfx.add(ding(1320), C('wood', 2) + .5, .3)
# roof: rain, roof lands, rain on metal
sfx.add(rainloop(L['problem'] - L['roof'] + .2), L['roof'], .25); sfx.add(thud(60, .7, 1.0), C('roof', 1) - .45 + .28, .7)
for i in range(30): sfx.add(tok(rng.uniform(2500, 4500)) * .5, C('roof', 1) + rng.uniform(0, 1.2), .15)
sfx.add(ding(1568), C('roof', 1) + .2, .25)
# problem + cold
sfx.add(boom(1.4, 55), L['problem'], .6); sfx.add(buzzer(), L['problem'] + .02, .25)
sfx.add(whoosh(1.2, 1200, 4000) * .6, L['cold'], .3); sfx.add(shiver(L['stove'] - L['cold']), L['cold'] + .1, .3)
# stove drops, stones clatter, fire
sfx.add(thud(55, .8, 1.0), L['stove'] + .35, .8); sfx.add(clack(), L['stove'] + .35, .5)
for i in range(16): sfx.add(clack(), C('stove', 1) + i * (L['stones'] - C('stove', 1)) * .75 / 16 + .1, .35, pan=rng.uniform(-.4, .4))
sfx.add(crackle(L['stuffy'] - L['stones']), L['stones'], .55); sfx.add(rumble(2.0) * .6, L['stones'], .35)
sfx.add(shimmer(1.6, 660), C('stones', 2) + .9, .3)
# benches slide in
sfx.add(whoosh(.5, 400, 3000), C('benches', 1), .35); sfx.add(thud(100, .3), C('benches', 1) + .3, .4); sfx.add(thud(110, .3), C('benches', 1) + .55, .35)
sfx.add(whoosh(.9, 200, 1500), L['benches'] + .1, .25)
# stuffy, vents, airflow
sfx.add(boom(1.0, 60) * .5, L['stuffy'], .4)
sfx.add(pop(700) * 1.5, L['vents'] + .35, .4); sfx.add(pop(900) * 1.5, C('vents', 3) + .25, .4)
sfx.add(whoosh(1.4, 300, 2000), L['air'], .4); sfx.add(whoosh(1.0, 2000, 400), C('air', 1), .35)
# door
sfx.add(thud(80, .5), L['door'] + .35, .6); sfx.add(door_creak(.9), C('door', 1) + .2, .45)
for k in range(4): sfx.add(tok(600) * .5, C('door', 2) + .1 + k * .25, .2)
# light: switch on, office lamp buzz + X
sfx.add(switch(), L['light'] + .2, .6); sfx.add(shimmer(1.2, 880), L['light'] + .25, .3)
sfx.add(switch(), C('light', 1), .6); sfx.add(buzz_hum(L['water'] - C('light', 1)), C('light', 1), .12); sfx.add(stamp(), C('light', 3), .35); sfx.add(buzzer(), C('light', 3), .2)
# water on the stones
sfx.add(pop(400) * 1.5, L['water'] + .1, .35); sfx.add(splash() * .4, C('water', 2) + .3, .5)
sfx.add(hiss(2.4), C('water', 2) + .35, .4)
# finale
sfx.add(pop(500) * 2, L['congrats2'] + .05, .5); sfx.add(shimmer(1.6), L['congrats2'], .4)
sfx.add(boom(2.6, 45), C('reveal', 1), .8); sfx.add(whoosh(.7, 200, 3000, rev=True), C('reveal', 1) - .7, .3); sfx.add(chime_up(1.2), C('reveal', 1), .35)
sfx.add(crackle(END - L['outro']), L['outro'], .35)

# ------------------------------------------------------------------ music (G major, 116 bpm, cozy)

BPM = 116; B = 60 / BPM
def kick(g=1):
    t = T(.35); f = 48 + 100 * np.exp(-t * 35); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9) * g
def clap():
    t = T(.18); x = bp(noise(.18), 900, 5000) * (np.exp(-t * 35) + .5 * np.exp(-np.maximum(0, t - .012) * 35) * (t > .012))
    return x * .8
def hat(): t = T(.05); return hp(noise(.05), 7000) * np.exp(-t * 90) * .5
def mallet(f, dur=.45):
    t = T(dur); return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 20)) * np.exp(-t * 7) * .5
def pluck_bass(f, dur):
    t = T(dur); x = saw(f, t) * .6 + np.sin(2 * np.pi * f * t) * .6
    return lp(x, 600) * adsr(len(t), .005, .12, .6, .08)
def pad(freqs, dur, cutoff=1800, g=1.0):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        for d in (-.004, 0, .004): x += saw(f * (1 + d), t + rng.uniform(0, 1))
    x = lp(x / (3 * len(freqs)), cutoff, 2); a = min(.5, dur / 3)
    return x * np.clip(t / a, 0, 1) * np.clip((dur - t) / a, 0, 1) * g
def brass(freqs, dur, g=1.0):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs: x += saw(f, t) + .5 * saw(f * 1.003, t)
    env = np.clip(t / .08, 0, 1) * np.clip((dur - t) / .4, 0, 1)
    cut = 600 + 2200 * np.clip(t / .25, 0, 1)
    return lp(x / len(freqs), 2600) * env * .5 * g


CH = [(49.0, [392.0, 493.88, 587.33, 783.99]), (82.41, [329.63, 392.0, 493.88, 659.25]),
      (65.41, [261.63, 329.63, 392.0, 523.25]), (73.42, [293.66, 369.99, 440.0, 587.33])]   # G Em C D
DARK = [(55.0, [220.0, 261.63, 329.63]), (43.65, [174.61, 220.0, 261.63])]
def groove(t0, t1, drums=True, bass=True, arp=True, padg=.0, chords=CH, gain=1.0, hats=True):
    bar = 4 * B; nb = int(np.ceil((t1 - t0) / bar))
    for b in range(nb):
        root, tones = chords[b % len(chords)]; tb = t0 + b * bar
        if tb >= t1: break
        bl = min(bar, t1 - tb)
        if padg: music.add(pad([f / 2 for f in tones[:3]], bl + .1, 1400), tb, padg * gain)
        for s in range(8):
            ts = tb + s * B / 2
            if ts >= t1: break
            if arp: music.add(mallet(tones[(s * 3 + b) % len(tones)] * (2 if s % 4 == 3 else 1)), ts, .32 * gain, pan=(-.3, .3)[s % 2])
            if bass and s % 2 == 0: music.add(pluck_bass(root * (2 if s == 6 else 1), B * .9), ts, .5 * gain)
            if drums:
                if s % 4 == 0: music.add(kick(), ts, .9 * gain)
                if s % 4 == 2: music.add(clap(), ts, .35 * gain)
            if hats:
                for k in (0, 1): music.add(hat(), ts + k * B / 4, (.16 if k else .1) * gain, pan=.25)

def dark(t0, t1, g=1.0):
    music.add(pad([110, 130.8, 164.8], t1 - t0 + .3, 700), t0, .6 * g); music.add(boom(min(2.0, t1 - t0), 45) * .4, t0, .5 * g)

groove(0.0, L['found'], drums=False, bass=False, padg=.45, gain=.8, hats=False)
groove(L['found'], L['problem'], padg=.22)
dark(L['problem'], L['stove'])
groove(L['stove'], L['stuffy'], padg=.25, gain=.85)
dark(L['stuffy'], L['vents'], .7)
groove(L['vents'], L['water'], padg=.22)
groove(L['water'], L['congrats2'], drums=False, padg=.3, gain=.75)
fin = [(L['congrats2'], [196, 293.66, 392, 493.88]), (L['reveal'], [196, 293.66, 392, 587.33]), (L['outro'], [130.81, 196, 261.63, 329.63])]
for i, (t0, fr) in enumerate(fin):
    t1 = fin[i + 1][0] if i + 1 < len(fin) else END - 1.6
    music.add(brass(fr, t1 - t0 + .2), t0, .2); music.add(pad([f / 2 for f in fr], t1 - t0 + .3, 1200), t0, .18)
groove(L['reveal'], END - 1.6, padg=0, gain=.65)
music.add(kick(1.2), L['congrats2'], .9)
lc = END - 1.6
music.add(brass([196, 293.66, 392, 493.88, 783.99], 1.65), lc, .45); music.add(boom(1.6, 45), lc, .55); music.add(kick(1.3), lc, .8); music.add(shimmer(1.6, 1175), lc, .45)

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
