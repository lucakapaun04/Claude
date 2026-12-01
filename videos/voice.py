"""Standard narrator voice for all shorts (user-approved "B, a bit higher, clean"):
Kokoro-82M fp32, style blend 62% am_adam + 38% af_sky (the model itself speaks ~2 st higher),
then only +2.0 st with Rubber Band's R3 engine and formant preservation, a gentle clean EQ
and NO reverb. Whole sentences are synthesized in one pass for natural intonation."""
import os, subprocess, tempfile, numpy as np, soundfile as sf

SR = 24000
BLEND = (('am_adam', .62), ('af_sky', .38))
PITCH_ST = 2.0
EQ = ('highpass=f=70,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.2:g=-1.5,'
      'equalizer=f=7000:t=q:w=1.5:g=-3,lowpass=f=11000')

def style(k):
    return sum(k.get_voice_style(n) * w for n, w in BLEND)

def narrate(k, text, speed=1.0):
    s, _ = k.create(text, voice=style(k), speed=speed, lang='en-us')
    a = np.abs(s); idx = np.where(a > 0.008)[0]; s = s[max(0, idx[0] - 240): idx[-1] + 720]
    d = tempfile.mkdtemp(); fi, fp, fo = (os.path.join(d, x) for x in ('i.wav', 'p.wav', 'o.wav'))
    sf.write(fi, s, SR)
    subprocess.run(['rubberband', '-3', '-F', '-q', '-p', str(PITCH_ST), fi, fp], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', fp, '-af', EQ, fo], check=True)
    return sf.read(fo, dtype='float32')[0]
