"""Master build/mix.wav to -15 LUFS with a transparent look-ahead peak limiter
(true-peak ceiling -1.5 dBFS via 4x oversampled peak detection). Writes build/final_audio.wav."""
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d
x, sr = sf.read('build/mix.wav', dtype='float64')
meter = pyln.Meter(sr)
x = x * 10 ** ((-15.0 - meter.integrated_loudness(x)) / 20)
ceil = 10 ** (-1.5 / 20)
for _ in range(3):
    up = resample_poly(x, 4, 1, axis=0); pk = np.abs(up).max(1).reshape(-1, 4).max(1)[: len(x)]
    need = np.minimum(1.0, ceil / np.maximum(pk, 1e-9))
    la = int(sr * .004); g = minimum_filter1d(need, la * 2 + 1)          # look-ahead 4 ms
    g = uniform_filter1d(g, int(sr * .006)); g = np.minimum(g, minimum_filter1d(need, 3))
    rel = np.exp(-1 / (sr * .12)); out = g.copy()                         # 120 ms release
    for i in range(1, len(out)): out[i] = min(g[i], out[i - 1] * rel + (1 - rel)) if out[i - 1] < 1 else g[i]
    x = x * out[:, None]
    print('limited samples', int((out < .999).sum()), 'max GR dB', round(20 * np.log10(out.min()), 2))
print('final LUFS', round(meter.integrated_loudness(x), 2), 'peak dBFS', round(20 * np.log10(np.abs(x).max()), 2))
sf.write('build/final_audio.wav', x.astype(np.float32), sr, subtype='FLOAT')
