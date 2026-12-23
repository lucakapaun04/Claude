# Synthesised soundtrack (no samples). Cue times are cut start + local frame. usage: sound.py info.json out.wav
import sys,json,numpy as np
from scipy.signal import butter,sosfilt
from scipy.io import wavfile
SR=48000;info=json.load(open(sys.argv[1]));N=int(info['TOTAL']/24*SR);st={c['id']:c['start'] for c in info['cuts']}
rng=np.random.default_rng(7);L=np.zeros(N);Rr=np.zeros(N)
at=lambda c,f:(st[c]+f)/24
def filt(x,lo,hi):return sosfilt(butter(2,[lo,hi],'band',fs=SR,output='sos'),x)
def put(x,t,g=1,pan=0):
    i=int(t*SR)
    if i<0:x=x[-i:];i=0
    x=x[:N-i]
    if len(x):L[i:i+len(x)]+=x*g*min(1,1-pan);Rr[i:i+len(x)]+=x*g*min(1,1+pan)
T=lambda d:np.arange(int(d*SR))/SR
noise=lambda d:rng.standard_normal(int(d*SR))
def curve(pts):return np.interp(np.arange(N)/SR,[p[0] for p in pts],[p[1] for p in pts])
# rain + wind + sea
e=curve([(0,0),(.6,1),(at('08b',30),1),(at('08b',54),0),(N/SR,0)])
for ch,s in((L,0),(Rr,1)):ch+=filt(noise(N/SR),900,9000)[:N]*.045*e+filt(noise(N/SR),60,400)[:N]*.05*e
sea=curve([(0,0),(at('09',10),0),(at('09',95),1),(at('10',84),1.2),(at('10',92),0),(at('11',20),.12),(N/SR,.0)])
lfo=.75+.25*np.sin(np.arange(N)/SR*2*np.pi*.3)
L+=filt(noise(N/SR),50,900)[:N]*.32*sea*lfo;Rr+=filt(noise(N/SR),50,900)[:N]*.32*sea*lfo
def whoosh(d=.28,f=900):
    t=T(d);x=noise(d);return (filt(x,f*.5,f*2.2)*np.sin(np.pi*t/d)**2)
def boom(d=1.2,f=62,n=.5):
    t=T(d);p=2*np.pi*np.cumsum(f*(1+2.2*np.exp(-t*26)))/SR
    return np.tanh(1.7*np.sin(p)*np.exp(-t*4.2/d)+n*filt(noise(d),120,3500)*np.exp(-t*15))
def hiss(d=1.1):
    t=T(d);return filt(noise(d),3000,12000)*np.exp(-t*3.2)*np.minimum(1,t*40)
def fire(d=.8):
    t=T(d);return filt(noise(d),90,1400)*np.exp(-t*4)*np.minimum(1,t*50)*(.7+.3*np.sign(np.sin(t*2*np.pi*31)))
def drum(f=88):
    t=T(.55);return np.sin(2*np.pi*np.cumsum(f*(1+.7*np.exp(-t*30)))/SR)*np.exp(-t*8)+.25*filt(noise(.55),400,2500)*np.exp(-t*45)
def bell(f,d=3):
    t=T(d);return sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t*k) for m,a,k in((1,1,1.4),(2.01,.45,2.4),(2.76,.3,3.4),(5.4,.12,6)))
def pad(fs,d):
    t=T(d);x=sum(np.sin(2*np.pi*f*q*t+rng.random()*6)/(1+3*(h-1))for f in fs for h in(1,2,3)for q in(h*.997,h*1.003));return x*np.minimum(1,t/1.2)*np.minimum(1,(d-t)/1.2)/len(fs)
# score: original, D minor, sparse then driving
D2=73.42;hz=lambda n:D2*2**(n/12)
put(pad([hz(0),hz(7)],7.5),0,.045);put(pad([hz(-2),hz(5),hz(12)],4),at('03',0),.04)
b0,b1=at('05',4),at('08a',0);beat=60/150;k=0;t=b0
while t<b1-.1:
    s=k%8;
    if s in(0,3,6):put(drum(74),t,.30)
    if s in(2,5,7):put(drum(128),t,.13,.25 if s==5 else -.25)
    if k%2==0:
        n=[0,0,3,5,0,0,-2,3][(k//2)%8];tt=T(.32);put(np.tanh(2.2*sum(np.sin(2*np.pi*hz(n)*h*tt)/h for h in(1,2,3,4)))*np.exp(-tt*6),t,.10)
    k+=1;t+=beat/2
for f,n in((4,12),(20,15),(36,10)):put(bell(hz(n+12),2.5),at('08a',f),.045)
put(bell(hz(24),4),at('08b',60),.13);put(bell(hz(31),4),at('08b',62),.07)
put(pad([hz(0),hz(7),hz(12),hz(15)],8),at('09',4),.075);put(pad([hz(3),hz(10),hz(19),hz(24)],4.6),at('09',70),.075)
t=at('09',50);g=.12
while t<at('10',36):put(drum(74),t,g);t+=beat;g=min(.4,g*1.13)
for i,ch in enumerate(([5,12,17,21],[3,10,15,19],[0,7,12,16])):put(pad([hz(n) for n in ch],[2.6,2.6,4.2][i]),at('11',10)+i*2.0,.06)
for i,n in enumerate((28,24,31,28,36)):put(bell(hz(n),3),at('11',22)+i*.72,.04,(-1)**i*.3)
# effects
put(fire(1.4),at('02',18),.35);put(boom(1.2,48,.2),at('02',18),.3)
put(fire(1.2),at('04',20),.9);put(boom(1,70),at('04',20),.55);put(hiss(1.4),at('04',22),.25)
for c,f,g,q in(('05',9,.6,700),('05',19,.7,1000),('05',33,.7,1000),('05',47,.8,1200),('05',71,.8,800),('05',99,.7,1400),('06',28,.7,900),('06',46,.7,900),('06',63,.8,600),('07',27,1,500),('07',57,.8,700),('10',26,1,600),('10',30,1,900)):put(whoosh(.32,q),at(c,f)-.1,g*.55)
for i in range(13):put(whoosh(.16,3200),at('06',4+i*4.6),.22,rng.uniform(-.6,.6))
for c,f,fr,g in(('05',73,66,.75),('05',101,80,.8),('06',30,95,.6),('06',48,95,.6),('07',32,58,.85),('07',57,44,1.05),('10',37,40,1.1),('10',82,34,1.2)):put(boom(1.5,fr,.7),at(c,f),g)
for c,f in(('05',74),('06',31),('06',49),('07',34),('07',58),('10',38)):put(hiss(1.2),at(c,f),.3)
for i in range(5):put(hiss(.6),at('10',44+i*8),.2)
d=38/24;tt=T(d);put(filt(noise(d),200,3000)*(tt/d)**2,at('10',44),.5);put(np.sin(2*np.pi*np.cumsum(90+260*(tt/d)**2)/SR)*(tt/d)**2,at('10',44),.16)
put(filt(noise(2.2),700,9000)*np.exp(-T(2.2)*2),at('10',84),.4)
# duck to silence right before the eyes open and before the last blow
m=curve([(0,1),(at('08b',50),1),(at('08b',56),.05),(at('08b',59.5),.05),(at('08b',60),1),(at('10',33),1),(at('10',35),.15),(at('10',36.9),.15),(at('10',37),1),(N/SR-.5,1),(N/SR,0)])
x=np.stack([L,Rr],1)*m[:,None]
for dl,gn in((.043,.22),(.071,.17),(.113,.12),(.181,.08)):
    q=int(dl*SR);x[q:]+=x[:-q,::-1]*gn*.7
x=np.tanh(x*1.15);x*=.89/np.abs(x).max();wavfile.write(sys.argv[2],SR,(x*32767).astype(np.int16))
