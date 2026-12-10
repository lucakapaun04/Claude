"""Standard narrator voice for all shorts.
User feedback history: pitch-shifting (ffmpeg rubberband, then R3) sounded tinny / vibrating.
So: NO phase-vocoder pitch shifting at all. Kokoro-82M fp32 'am_adam' speaks SLOWER by the
factor r, then the audio is resampled (played back faster by r): normal tempo, pitch AND
formants raised by PITCH_ST semitones (younger, higher voice), zero vocoder artifacts.
Gentle clean EQ, NO reverb. Whole sentences per call for natural intonation."""
import os, subprocess, tempfile, numpy as np, soundfile as sf
from scipy.signal import resample_poly

SR = 24000
VOICE = (('am_adam', .55), ('af_sky', .45))   # user's choice "B" (reference-matched, ~190 Hz)
PITCH_ST = 5.5
SPEED = 1.25
EQ = 'highpass=f=80,equalizer=f=220:t=q:w=1:g=1.5,equalizer=f=6500:t=q:w=1.5:g=-2,lowpass=f=11000'

def narrate(k, text, speed=SPEED, pitch_st=None, voice=None, eq=None):
    r = 2 ** ((PITCH_ST if pitch_st is None else pitch_st) / 12)
    v = VOICE if voice is None else voice
    st = v if isinstance(v, str) else sum(k.get_voice_style(n) * w for n, w in v)
    s, _ = k.create(text, voice=st, speed=speed / r, lang='en-us')
    a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 300): idx[-1] + 900]
    s = resample_poly(s, 1000, int(round(1000 * r))).astype(np.float32)   # play back r x faster
    d = tempfile.mkdtemp(); fi, fo = os.path.join(d, 'i.wav'), os.path.join(d, 'o.wav')
    sf.write(fi, s, SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fi, '-af', eq or EQ, fo], check=True)
    return sf.read(fo, dtype='float32')[0]
