"""Music + sound design for the Pantheon short, mixed under the voiceover.
Everything is synthesized here (no samples). Event times are derived from
src/timeline_out.json with the same formulas main.js uses, so every hit lands
on its animation.  Output: build/mix.wav (48 kHz stereo, float)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
tl = json.load(open('src/timeline_out.json'))
END = round(tl['end'] + .95, 2)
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

# ------------------------------------------------------------------ SFX timeline (mirrors main.js)
h2, h3, h4 = C('hook', 2), C('hook', 3), C('hook', 4)
sfx.add(whoosh(.6, 200, 3000), .0, .25)
sfx.add(rewind_snd(h2 - C('hook', 1) - .25), C('hook', 1) + .25, .35)
sfx.add(thud(60, .8, 1.0), h2 + .45 * .7, .9); sfx.add(stamp(), h2 + .57, .7); sfx.add(buzzer(), h2 + .57, .25)
sfx.add(clack() * 2, h3 + .4 * .7, .6); sfx.add(thud(90, .4), h3 + .28, .5); sfx.add(stamp(), h3 + .47, .7); sfx.add(buzzer(), h3 + .47, .25)
sfx.add(thud(80, .5), h4 + .28, .7); sfx.add(clack(), h4 + .28, .5); sfx.add(stamp(), h4 + .62, .7); sfx.add(buzzer(), h4 + .62, .25)
sfx.add(whoosh(.5, 400, 4000), L['found'] - .35, .35)
# rope traces the circle, then dig and pour in 6 layers
sfx.add(whoosh(1.2, 600, 2400) * .6, L['found'] + .1, .25)
f2 = C('found', 2); fd = L['wall'] - f2
sfx.add(rumble(fd * .4), f2, .5)
for k in range(6): sfx.add(thud(70 + k * 6, .4, .8), f2 + fd * (.38 + .62 * k / 6) + .05, .45)
# wall rises: rumble + tapping
sfx.add(rumble(C('wall', 2) - L['wall']), L['wall'], .45)
t = L['wall']
while t < C('wall', 2): sfx.add(tok(rng.uniform(700, 1100)), t, .12, pan=rng.uniform(-.6, .6)); t += .11
sfx.add(whoosh(.35, 500, 5000), C('wall', 2) - .15, .3); sfx.add(tick(), C('wall', 2) + .2, .3)
# congratulations: pop + party horn
sfx.add(pop(500) * 2, L['congrats1'] - .02, .6); sfx.add(horn(), L['congrats1'] + .05, .25); sfx.add(shimmer(1.4), L['congrats1'], .4)
# toilet roll poof
sfx.add(whoosh(.3, 2000, 300), C('roll', 1) - .05, .4); sfx.add(pop(300) * 2, C('roll', 1), .6); sfx.add(shimmer(.8, 1400), C('roll', 1), .3)
# roof? gable roof drops and is rejected
sfx.add(whoosh(.3, 400, 3000), L['roof'] - .1, .25)
sfx.add(thud(65, .6), L['notany'] + .25, .8); sfx.add(stamp(), L['notany'] + .47, .7); sfx.add(buzzer(), L['notany'] + .47, .25)
# hologram dome
sfx.add(sci(1.6), L['dome'], .5); sfx.add(tick(), C('dome', 1) + .1, .4); sfx.add(tick(), C('dome', 1) + .6, .4)
# timber formwork + concrete rings
for k in range(10): sfx.add(clack(), L['start'] + .1 + k * .1, .35, pan=rng.uniform(-.5, .5))
sfx.add(rumble(L['problem1'] - C('start', 1)), C('start', 1), .5)
# problem: stab + alarm
sfx.add(boom(1.6, 55), L['problem1'], .8); sfx.add(buzzer(), L['problem1'] + .02, .3)
# thrust: weight thumps, push, cracks
for k in range(3): sfx.add(thud(60, .4, .9), L['thrust'] + .1 + k * .12, .5)
sfx.add(whoosh(.5, 200, 1500), C('thrust', 1), .45); sfx.add(creak(1.0), C('thrust', 1) + .2, .5)
sfx.add(crack(), C('thrust', 2) + .1, .9); sfx.add(crack(), C('thrust', 2) + .45, .7); sfx.add(rumble(1.2), C('thrust', 2), .6)
# thick walls snap back + approve
sfx.add(whoosh(.3, 1500, 300), L['thick'], .4); sfx.add(thud(90, .4), L['thick'] + .3, .5); sfx.add(ding(1320), L['thick'] + .9, .35)
sfx.add(tick(), C('thick', 2) + .1, .4)
# x-ray arches + load paths
sfx.add(sci(1.8), L['arches'], .45); sfx.add(whoosh(1.2, 300, 1200), C('arches', 2) + .1, .25)
# heavy: ding, then the big weight
sfx.add(ding(1320), L['heavy'], .35); sfx.add(boom(2.0, 50), C('heavy', 2), 1.0); sfx.add(crack(), C('heavy', 2), .5)
# lighter materials: stones swapped (clacks), legend pops
for k in range(5): sfx.add(pop(500 + k * 120), L['lighter'] + k * .3 + .05, .35)
for k in range(8): sfx.add(clack(), C('lighter', 2) + .2 + k * .18, .3, pan=rng.uniform(-.4, .4))
sfx.add(whoosh(.6, 300, 2500), C('lighter', 4) - .1, .25)
# pumice: zoom, splash (floats), plunk (sinks)
sfx.add(tick(), L['pumice'] + .1, .4)
p1 = C('pumice', 1); sfx.add(splash(), p1 + .35, .7); sfx.add(plunk(), p1 + .55, .7); sfx.add(splash() * .5, p1 + .6, .4)
sfx.add(whoosh(.9, 200, 4000), L['whystop'], .45)
# thinner: measuring slide
sfx.add(whoosh(1.6, 800, 2000) * .5, L['thinner'] + .3, .25)
# coffers: 140 plugs pop out in waves
ct0 = C('coffers', 1) - .15
for k in range(5):
    for c in range(28):
        t0 = ct0 + (4 - k) * .42 + ((c * 7) % 28) / 28 * .35
        sfx.add(tok(rng.uniform(500, 1300)), t0 + .02, .16, pan=rng.uniform(-.8, .8))
sfx.add(whoosh(1.5, 300, 3000) * .5, ct0, .3)
sfx.add(ding(1568), C('better', 1), .3); sfx.add(whoosh(.6, 2000, 400), C('better', 2), .2)
# problem 2: dark hit, torch crackle
sfx.add(boom(1.8, 50), L['problem2'], .7); sfx.add(crackle(L['oculus'] - L['problem2']), L['problem2'], .5)
# oculus: cutting, lift, light burst
sfx.add(grind(C('oculus', 2) - L['oculus'] - .2), L['oculus'] + .2, .3)
sfx.add(whoosh(.9, 300, 3000), C('oculus', 2), .45); sfx.add(tick(), C('oculus', 3) + .15, .4)
sfx.add(chime_up(1.2), C('oculus', 3) + .5, .45); sfx.add(shimmer(2.5, 660), C('oculus', 3) + .5, .5)
sfx.add(shimmer(2.0, 990), C('skylight', 3), .35)
# rain + thunder + drains
sfx.add(rainloop(L['finish'] - L['rain'] + .2), L['rain'], .22); sfx.add(thunder(3.2), L['rain'] + .15, .6)
for k in range(10): sfx.add(plunk() * .3, L['drain'] + .4 + k * .15, .3, pan=rng.uniform(-.3, .3))
# columns: 16 landings
fc0 = C('finish', 1) - .1; fcd = C('finish', 3) - fc0
for i in range(16): sfx.add(thud(75 + (i % 4) * 5, .5, 1.0), fc0 + i / 16 * fcd * .82 + .32 * .7, .3, pan=-.5 + i / 15)
sfx.add(boom(1.6, 55), C('finish', 3) + .55 * .7, .7); sfx.add(creak(1.2), C('finish', 3) + .7, .3)
sfx.add(shimmer(2.2, 880), C('finish', 4), .45)
# finale
sfx.add(pop(500) * 2, L['congrats2'] + .05, .5); sfx.add(shimmer(1.6), L['congrats2'], .4)
sfx.add(boom(3.0, 45), C('reveal', 1), .9); sfx.add(whoosh(.8, 200, 3000, rev=True), C('reveal', 1) - .8, .35)
t = L['legacy']
while t < C('legacy', 2) - .2: sfx.add(tick(), t, .18); t += .08
sfx.add(boom(2.2, 50), C('legacy', 2), .6); sfx.add(shimmer(2.0, 1100), C('legacy', 2), .35)
sfx.add(whoosh(.7, 300, 2500), C('legacy', 4) - .2, .3)
sfx.add(ding(1760), C('outro', 1) + .1, .3)

# ------------------------------------------------------------------ music (D major, 112 bpm)
BPM = 112; B = 60 / BPM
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

D3, E3, Fs3, G3, A3, B3 = 146.83, 164.81, 185.0, 196.0, 220.0, 246.94
CH = [  # bass root, chord tones (one bar each): D  Bm  G  A
    (73.42, [293.66, 369.99, 440.0, 587.33]), (61.74, [246.94, 293.66, 369.99, 493.88]),
    (49.0, [196.0, 246.94, 293.66, 392.0]), (55.0, [220.0, 277.18, 329.63, 440.0])]
DARK = [(73.42, [293.66, 349.23, 440.0]), (58.27, [233.08, 293.66, 349.23])]   # Dm, Bb for the problems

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
    music.add(pad([73.42, 110, 146.83, 174.6], t1 - t0 + .3, 700), t0, .7 * g)
    music.add(boom(min(2.5, t1 - t0), 45) * .5, t0, .6 * g)

# intro under the hook: mallet + pad, no drums
groove(0.0, L['found'], drums=False, bass=False, padg=.5, gain=.8, hats=False)
groove(L['found'], L['problem1'], padg=.25)
dark(L['problem1'], L['thrust'])
groove(L['thrust'], L['thick'], chords=DARK, arp=False, padg=.3, hats=True, gain=.8)
groove(L['thick'], L['problem2'], padg=.25)
dark(L['problem2'], L['oculus'], .9)
# oculus: rising swell into a bright chord when the light comes in
sw = C('oculus', 3) + .5 - L['oculus']
music.add(pad([146.83, 220, 293.66, 369.99], sw, 500) * np.linspace(0, 1, int(SR * sw)) ** 2, L['oculus'], .7)
groove(C('oculus', 3) + .5, L['rain'], drums=False, padg=.45, hats=True)
# rain: soft, no kick
groove(L['rain'], L['finish'], drums=False, bass=True, arp=True, padg=.3, gain=.6)
# finish: build with a snare roll into the finale
groove(L['finish'], L['congrats2'], padg=.25, gain=.75)
t = C('finish', 4)
while t < L['congrats2']:
    u = (t - C('finish', 4)) / max(.1, L['congrats2'] - C('finish', 4)); music.add(clap() * .6, t, .08 + .2 * u); t += B / (4 if u < .5 else 8)
# finale: brass chords + drums, then the ending hit
fin = [(L['congrats2'], [146.83, 220, 293.66, 369.99]), (L['reveal'], [146.83, 220, 293.66, 440]),
       (L['legacy'], [123.47, 185, 246.94, 293.66]), (L['legacy'] + (L['outro'] - L['legacy']) / 2, [98, 146.83, 196, 246.94]),
       (L['outro'], [110, 164.81, 220, 277.18])]
for i, (t0, fr) in enumerate(fin):
    t1 = fin[i + 1][0] if i + 1 < len(fin) else END - 1.6
    music.add(brass(fr, t1 - t0 + .2), t0, .36)
    music.add(pad([f / 2 for f in fr], t1 - t0 + .3, 1200), t0, .28)
groove(L['reveal'], END - 1.6, padg=0, arp=True, gain=.7)
music.add(kick(1.2), L['congrats2'], .9); music.add(boom(2.0, 50), L['congrats2'], .4)
# last chord: D major, rings out to the end
lc = END - 1.6
music.add(brass([146.83, 220, 293.66, 369.99, 587.33], 1.65), lc, .6); music.add(boom(1.6, 45), lc, .7); music.add(kick(1.3), lc, .9)
music.add(shimmer(1.6, 1175), lc, .5)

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
