"""Score + sound design for the José Sánchez del Río short (all synthesized), mixed with the narration.
Dignified palette: nylon-guitar arpeggios, string pads, soft choir, church bells, frame drum; restrained SFX.
Output: build/mix.wav (48 kHz stereo, loudness-normalized later by ffmpeg)."""
import json, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
tl = json.load(open('src/timeline_out.json'))
DUR = tl['duration']; N = int(SR * DUR)
rng = np.random.default_rng(11)
CARDS = tl['cards']
def C(i, n=0): return [c for c in CARDS if c['id'] == i][n]['start']

def T(sec): return np.arange(int(SR * sec)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def noise(sec): return rng.standard_normal(int(SR * sec))
def saw(f, t): return 2 * ((f * t) % 1) - 1
def nf(n): return 440 * 2 ** ((n - 69) / 12)   # midi -> Hz

class Bus:
    def __init__(s): s.L = np.zeros(N); s.R = np.zeros(N)
    def add(s, x, at, gain=1.0, pan=0.0):
        i = int(at * SR)
        if i >= N or len(x) == 0: return
        if i < 0: x = x[-i:]; i = 0
        x = x[: N - i] * gain
        s.L[i:i + len(x)] += x * np.sqrt(.5 * (1 - pan)); s.R[i:i + len(x)] += x * np.sqrt(.5 * (1 + pan))
    def st(s): return np.stack([s.L, s.R], 1)
music, sfx, amb = Bus(), Bus(), Bus()

# ------------------------------------------------------------------ instruments
def guitar(f, dur=2.2, bright=1.0):
    t = T(dur); x = np.zeros(len(t)); pos = .18
    for k in range(1, 14):
        a = abs(np.sin(np.pi * k * pos)) / k ** (1.25 - .25 * bright)
        x += a * np.sin(2 * np.pi * f * k * t * (1 + .0004 * k * k)) * np.exp(-t * (1.1 + .55 * k ** 1.25))
    att = lp(noise(.03), 4000) * np.exp(-T(.03) * 160) * .15; x[:len(att)] += att
    return x * np.minimum(1, t * 900) * .32
def pad(freqs, dur, cutoff=1400, det=.004, a=1.2):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        for d in (-det, 0, det): x += saw(f * (1 + d), t + rng.uniform(0, 1))
    x = lp(x / (len(freqs) * 3), cutoff, 2)
    a = min(a, dur / 3); e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
    return x * e
def strings(freqs, dur, a=1.5):   # warmer ensemble: pad + gentle vibrato via 2 detuned layers
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        for d, ph in ((-.003, 0), (.0035, 1.3)):
            vib = 1 + .003 * np.sin(2 * np.pi * 5.2 * t + ph)
            x += saw(1, np.cumsum(f * (1 + d) * vib) / SR)
    x = lp(x / (len(freqs) * 2), 2200, 2); x = lp(x, 3200, 1)
    a = min(a, dur / 3); e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
    return x * e
def choir(freqs, dur, a=1.4):
    t = T(dur); x = np.zeros(len(t))
    for f in freqs:
        for d in (-.004, .004):
            vib = 1 + .005 * np.sin(2 * np.pi * 4.8 * t + rng.uniform(0, 6))
            ph = 2 * np.pi * np.cumsum(f * (1 + d) * vib) / SR
            src = sum(np.sin(k * ph) / k for k in range(1, 14))
            x += bp(src, 450, 1000) + .55 * bp(src, 1000, 1400) + .2 * bp(src, 2400, 3000)
    a = min(a, dur / 3); e = np.minimum(1, t / a) * np.minimum(1, (dur - t) / a)
    return x / len(freqs) * e
def bell(f=220, dur=7.0):
    t = T(dur); parts = [(.5, 1, .9), (1, .8, 1.2), (1.19, .55, 1.6), (1.5, .45, 1.9), (2, .5, 2.3), (2.51, .3, 2.9), (3.0, .25, 3.4), (4.07, .15, 4.5)]
    x = sum(a * np.sin(2 * np.pi * f * r * t + rng.uniform(0, 6)) * np.exp(-t * d * .55) for r, a, d in parts)
    return x * np.minimum(1, t * 400) * .35
def drum(f=70, dur=1.2, g=1.0):
    t = T(dur); fr = f + 40 * np.exp(-t * 25); x = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-t * 4.5)
    x += lp(noise(dur), 900) * np.exp(-t * 30) * .35
    return x * g
def reverb(x, sec=2.6, wet=.35, damp=3500):
    ir = lp(noise(sec), damp) * np.exp(-np.arange(int(SR * sec)) / SR * 6.9 / sec); ir /= np.sqrt(np.sum(ir ** 2))
    return x * (1 - wet) + fftconvolve(x, ir)[: len(x)] * wet

# chords (midi)
CH = {'Dm': [50, 57, 62, 65, 69], 'Bb': [46, 53, 58, 62, 65], 'F': [41, 53, 57, 60, 65], 'C': [48, 55, 60, 64, 67], 'A': [45, 52, 57, 61, 64], 'Gm': [43, 50, 55, 58, 62],
      'D': [50, 57, 62, 66, 69], 'G': [43, 50, 55, 59, 62], 'Bm': [47, 54, 59, 62, 66], 'Em': [40, 47, 52, 55, 59], 'A7': [45, 52, 55, 61, 64]}
PAT = [0, 2, 3, 4, 3, 2]   # arpeggio order (6 notes per bar)
def arp(chords, t0, bar=2.4, g=.5, pat=PAT, oct=0, pan=.15):
    for i, c in enumerate(chords):
        notes = CH[c]
        for j, p in enumerate(pat):
            music.add(guitar(nf(notes[p] + 12 * oct), 2.4), t0 + i * bar + j * bar / len(pat) + rng.uniform(-.008, .008), g * (1.15 if j == 0 else .85), pan * (1 if j % 2 else -1))
        music.add(guitar(nf(notes[0] - 12), 3.0) * .9, t0 + i * bar, g * .8, 0)
def padline(chords, t0, bar, g=.22, kind='strings', oct=0):
    for i, c in enumerate(chords):
        fr = [nf(n + 12 * oct) for n in CH[c][1:4]]
        x = strings(fr, bar + 1.2, .9) if kind == 'strings' else choir(fr, bar + 1.2, 1.0) if kind == 'choir' else pad(fr, bar + 1.2, 1200)
        music.add(x, t0 + i * bar - .2, g)

# ------------------------------------------------------------------ SCORE
b = 2.4
# A: hook (night) + title
padline(['Dm', 'Dm', 'Bb'], 0, 3.0, .18, 'pad')
music.add(guitar(nf(62), 3), .6, .45); music.add(guitar(nf(65), 3), 2.0, .35); music.add(guitar(nf(69), 3.5), 3.4, .32); music.add(guitar(nf(67), 3.5), 5.4, .3); music.add(guitar(nf(65), 4), 6.9, .3)
music.add(guitar(nf(62), 4), C('refused'), .42); music.add(guitar(nf(50), 4), C('refused'), .4)
padline(['Dm', 'F', 'C'], C('refused', 1) - .3, 1.3, .2, 'choir', 0)
for k, f in enumerate([146.8, 220.0]): music.add(bell(f, 8), C('refused', 1) + .2 + k * 1.6, .32, -.3 + k * .6)
# B: childhood (warm)
t0 = C('born'); arp(['F', 'C', 'Dm', 'Bb', 'F', 'C'], t0, b, .42); padline(['F', 'C', 'Dm', 'Bb', 'F', 'C'], t0, b, .12)
# C: persecution -> cristeros (darker, drum pulse)
t0 = C('changed'); arp(['Dm', 'A', 'Dm', 'Gm', 'Dm', 'A', 'Bb', 'A'], t0, b, .34); padline(['Dm', 'A', 'Dm', 'Gm', 'Dm', 'A', 'Bb', 'A'], t0, b, .2, 'pad')
for k in range(int((C('mother') - t0) / (b / 2))): sfx.add(drum(62, 1.2, .5 if k % 2 == 0 else .3), t0 + k * b / 2)
padline(['Dm', 'Bb', 'A'], C('cristeros', 2) - .4, 1.3, .28, 'choir', 0)
# D: mother, heaven, flag, campfire (tender)
t0 = C('mother'); arp(['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'A', 'Dm', 'Gm', 'C', 'F', 'Bb', 'A', 'Dm', 'Dm'], t0, b * .9, .38)
padline(['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'A'], t0, b * .9 * 2, .14, 'strings')
padline(['F', 'C', 'Bb', 'F'], C('heaven', 1) - .2, 1.0, .2, 'choir', 0)
# E: battle (pulse, tension, swell at the sacrifice)
t0 = C('battle'); te = C('letter')
for k in range(int((C('horse') - t0) / .42)): sfx.add(drum(58 if k % 4 == 0 else 74, .9, .55 if k % 4 == 0 else .3), t0 + k * .42)
padline(['Dm', 'Dm', 'Bb', 'A'], t0, 1.75, .3, 'strings')
padline(['Bb', 'F', 'Gm', 'Dm'], C('horse'), 2.05, .32, 'strings')
padline(['Bb', 'F', 'A'], C('horse', 1), 1.9, .22, 'choir')
music.add(strings([nf(57), nf(62), nf(65)], te - C('captured') + 1.5, .6), C('captured'), .25)
# F: prison, letter, offers (solo guitar, sparse)
t0 = C('letter'); arp(['Dm', 'Bb', 'F', 'A', 'Dm', 'Gm', 'Dm', 'A', 'Bb', 'Gm', 'A', 'A'], t0, b * 1.05, .3, pat=[0, 3, 4, 3])
padline(['Dm', 'Bb', 'F', 'A', 'Dm', 'Gm', 'Dm', 'A', 'Bb', 'Gm', 'A', 'A'], t0, b * 1.05, .12, 'strings')
padline(['F', 'C', 'Dm'], C('letter2') - .2, 1.3, .16, 'choir')
music.add(guitar(nf(50), 5), C('no') + .4, .5); music.add(strings([nf(50), nf(57)], 2.2, .5), C('no'), .2)
# G: the walk + cemetery (slow pulse, strings rising, choir swells)
t0 = C('night'); tc = C('fourteen')
for k in range(int((C('answer', 1) - t0) / 1.3)): sfx.add(drum(52, 1.6, .38), t0 + k * 1.3)
padline(['Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'A', 'A'], t0, 1.9, .26, 'strings')
padline(['Dm', 'Bb', 'C', 'A'], C('cried', 1) - .3, 1.0, .34, 'choir', 0)
padline(['Gm', 'A'], C('last'), 2.7, .24, 'strings')
padline(['Bb', 'A', 'D'], C('answer', 1) - .2, .7, .42, 'choir', 0)
music.add(bell(110, 9), C('answer', 1) + 1.7, .5)
# H: dawn, grave, beatification (solemn -> radiant, D major)
t0 = C('fourteen'); padline(['D', 'Bm', 'G', 'A'], t0, 1.6, .22, 'choir')
arp(['D', 'Bm', 'G', 'A', 'D', 'G', 'A', 'D'], C('grave'), b * .85, .34)
padline(['D', 'Bm', 'G', 'A'], C('grave'), b * .85 * 2, .14, 'strings')
for k in range(14): music.add(bell([293.7, 220, 246.9, 196][k % 4], 6), C('blessed') + k * .62, .2, [-.5, .5, -.2, .3][k % 4])
padline(['D', 'G', 'A', 'D'], C('blessed'), 2.1, .3, 'choir')
for k in range(10): music.add(bell([293.7, 370, 440, 293.7, 246.9][k % 5], 6), C('blessed', 1) + k * .55, .2, [-.4, .4, 0, -.2, .2][k % 5])
# I: relics + ending (warm resolution)
t0 = C('remains'); arp(['G', 'D', 'Em', 'A', 'G', 'D', 'G', 'A7', 'D'], t0, b * .85, .34)
padline(['G', 'D', 'Em', 'A', 'G', 'D', 'G', 'A', 'D'], t0, b * .85, .2, 'strings'); padline(['G', 'D', 'A', 'D'], C('end'), 1.7, .32, 'choir')
music.add(choir([nf(62), nf(66), nf(69), nf(74)], DUR - C('end', 1) + .2, 1.2), C('end', 1) + .4, .36)
music.add(bell(146.8, 8), tl['end'] + .3, .35); music.add(guitar(nf(50), 6), tl['end'] + .3, .45); music.add(guitar(nf(62), 6), tl['end'] + .32, .35)

# ------------------------------------------------------------------ SFX
def crickets(dur):
    t = T(dur); x = np.sin(2 * np.pi * 4400 * t) * (np.sin(2 * np.pi * 28 * t) > .2) * ((t * 1.6) % 1 < .32)
    return lp(x, 6000) * .06 + hp(noise(dur), 5000) * .004
def wind(dur, g=1.0):
    n = noise(dur); t = T(dur); x = bp(n, 150, 700) * (1 + .5 * np.sin(2 * np.pi * .13 * t)) * .05
    return x * np.minimum(1, t / 1.5) * np.minimum(1, (dur - t) / 1.5) * g
def step(soft=False):
    d = .14; t = T(d); x = lp(noise(d), 700 if soft else 1600) * np.exp(-t * 45) + np.sin(2 * np.pi * 90 * t) * np.exp(-t * 30) * .4
    return x * (.5 if soft else 1)
def hoof(): d = .12; t = T(d); return lp(noise(d), 1400) * np.exp(-t * 55) + np.sin(2 * np.pi * 140 * t) * np.exp(-t * 40) * .6
def gallop(at, dur, g=.5, pan=0):
    k = 0.0
    while k < dur:
        for j, o in enumerate((0, .07, .17, .24)): sfx.add(hoof(), at + k + o + rng.uniform(-.01, .01), g * (.8 + .2 * (j == 0)), pan)
        k += .42
def walkhooves(at, dur, g=.35, pan=0):
    k = 0.0
    while k < dur: sfx.add(hoof(), at + k, g, pan); k += .3 + rng.uniform(-.03, .03)
def shot_far(g=.35):
    d = 1.6; t = T(d); x = lp(noise(d), 900) * np.exp(-t * 7) + np.sin(2 * np.pi * 60 * t) * np.exp(-t * 9) * .4
    return reverb(x, 2.0, .6, 2000) * g
def crackle(dur):
    x = np.zeros(int(SR * dur));
    for _ in range(int(dur * 14)): i = rng.integers(0, len(x) - 600); x[i:i + 300] += hp(noise(300 / SR), 1500) * np.exp(-T(300 / SR) * 300) * rng.uniform(.2, 1)
    return x * .25 + lp(noise(dur), 400) * .03
def murmur(dur, g=1):
    t = T(dur); return bp(noise(dur), 250, 1400) * (1 + .4 * np.sin(2 * np.pi * .9 * t)) * .05 * g * np.minimum(1, t / 1) * np.minimum(1, (dur - t) / 1)
def chain():
    out = np.zeros(int(SR * .8))
    for k in range(7): i = int(SR * (k * .09 + rng.uniform(0, .02))); c = sum(np.sin(2 * np.pi * f * T(.25)) for f in (2300, 3400, 5100)) * np.exp(-T(.25) * 30) * .2; out[i:i + len(c)] += c[: len(out) - i]
    return out
def knock(): d = .2; t = T(d); return lp(noise(d), 600) * np.exp(-t * 40) + np.sin(2 * np.pi * 110 * t) * np.exp(-t * 30)
def scratch(dur): t = T(dur); return bp(noise(dur), 2500, 6000) * (np.sin(2 * np.pi * 5 * t) > 0) * .03
def thud(): d = .8; t = T(d); return lp(noise(d), 300) * np.exp(-t * 8) + np.sin(2 * np.pi * 45 * t) * np.exp(-t * 6)

# ambience by scene
amb.add(crickets(C('refused', 1)), 0, .8); amb.add(wind(C('refused', 1), .6), 0)
amb.add(wind(C('changed') - C('born'), .8), C('born')); amb.add(murmur(C('grew') - C('born', 1)), C('born', 1), .8)
amb.add(wind(C('cristeros') - C('changed'), .7), C('changed'))
amb.add(crickets(C('cristeros') - C('changed', 2)), C('changed', 2), .7)
for k in range(10): sfx.add(step(), C('changed') + k * .46, .35, -.1); sfx.add(step(), C('changed') + k * .46 + .05, .3, .1)
sfx.add(chain(), C('changed', 1) + .3, .4)
for k in range(3): sfx.add(knock(), C('changed', 2) + 1.4 + k * .28, .45, -.3)
amb.add(wind(C('nick') - C('cristeros'), 1.0), C('cristeros'))
for k in range(int(2.0 / .5)): sfx.add(step(), C('cristeros') + k * .5, .22)
walkhooves(C('cristeros', 1), 3.3, .3); walkhooves(C('mother'), 3.5, .25, .2)
amb.add(crackle(C('battle') - C('nick')), C('nick'), .9); amb.add(crickets(C('battle') - C('nick')), C('nick'), .4)
amb.add(wind(C('letter') - C('battle'), 1.3), C('battle'))
gallop(C('battle'), C('battle', 1) - C('battle'), .38)
for k in range(9): sfx.add(shot_far(.3), C('battle') + .5 + k * .78 + rng.uniform(0, .3), 1, rng.uniform(-.6, .6))
sfx.add(thud(), C('battle', 1) + .55, .6)
gallop(C('captured'), 1.4, .32, -.2)
for k in range(6): sfx.add(step(), C('captured', 1) + .2 + k * .32, .2, rng.uniform(-.5, .5))
amb.add(crickets(C('offers') - C('letter')), C('letter'), .35); amb.add(scratch(5.0), C('letter') + .3, 1)
amb.add(crickets(C('grave') - C('church')), C('church'), .5)
k = 0.0
while C('night') + k < C('last') - .3: sfx.add(step(True), C('night') + k, .22); sfx.add(step(), C('night') + k + .35, .18, .3); sfx.add(step(), C('night') + k + .6, .16, -.3); k += 1.05
amb.add(wind(C('blessed') - C('fourteen'), .7), C('fourteen'))
amb.add(murmur(C('remains') - C('blessed'), 1.6), C('blessed'))

# ------------------------------------------------------------------ mix
vo, vsr = sf.read('build/vo_N.wav'); vo = resample_poly(vo, SR, vsr)[:N]; vo = np.pad(vo, (0, N - len(vo)))
env = np.abs(vo); env = lp(env, 4); env = np.convolve(env, np.ones(int(SR * .25)) / int(SR * .25), 'same')
duck = 1 - .5 * np.clip(env / (env.max() * .2 + 1e-9), 0, 1)
mus = music.st(); mus[:, 0] = reverb(mus[:, 0], 2.8, .32); mus[:, 1] = reverb(mus[:, 1], 2.9, .32)
fxs = sfx.st(); fxs[:, 0] = reverb(fxs[:, 0], 1.6, .2); fxs[:, 1] = reverb(fxs[:, 1], 1.7, .2)
bed = mus * .55 * duck[:, None] + fxs * .55 * duck[:, None] ** .5 + amb.st() * .8
mix = bed + np.stack([vo, vo], 1) * 1.0
mix /= np.max(np.abs(mix)) / .9
sf.write('build/mix.wav', mix, SR)
# voice-vs-bed check per 4 s window
for s0 in np.arange(0, DUR - 4, 4):
    a, bb = int(s0 * SR), int((s0 + 4) * SR); v = np.sqrt(np.mean(vo[a:bb] ** 2)) + 1e-9; m = np.sqrt(np.mean(bed[a:bb] ** 2)) + 1e-9
    if v > 1e-3 and 20 * np.log10(v / m) < 6: print(f'{s0:6.1f}s voice/bed {20 * np.log10(v / m):5.1f} dB')
print('ok', DUR)
