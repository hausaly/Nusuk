import numpy as np, wave
SR=44100; DUR=29.0; N=int(SR*DUR); BPM=96; beat=60/BPM; bar=beat*4
t=np.arange(N)/SR
out=np.zeros(N)
def hz(m): return 440*2**((m-69)/12)
def add(sig,start):
    i=int(start*SR); j=min(N,i+len(sig))
    if i<N: out[i:j]+=sig[:j-i]
def env(n,a,r_tau):
    x=np.arange(n)/SR; e=np.minimum(1,x/a)*np.exp(-x/r_tau); return e
chords=[(48,[60,64,67]),(43,[59,62,67]),(45,[60,64,69]),(41,[60,65,69])]  # C G Am F
nbars=int(np.ceil(DUR/bar))
for b in range(nbars):
    root,notes=chords[b%4]; s=b*bar
    # pad (soft, overlapping)
    L=int((bar+0.8)*SR); x=np.arange(L)/SR
    e=np.minimum(1,x/0.6)*np.minimum(1,(bar+0.8-x)/0.8)
    pad=sum(np.sin(2*np.pi*hz(n)*x)+0.4*np.sin(2*np.pi*hz(n)*2*x)*0.5+0.5*np.sin(2*np.pi*hz(n)*x*1.003) for n in notes)*e*0.05
    add(pad,s)
    # bass on beats 1 and 3 (from 3.4s)
    if s>=3.4:
        for k in (0,2):
            n=int(beat*2*SR); x=np.arange(n)/SR
            add(np.sin(2*np.pi*hz(root)*x)*env(n,0.01,0.5)*0.28,s+k*beat)
    # arpeggio plucks (eighths)
    arp=[notes[0],notes[1],notes[2],notes[1]+12,notes[2],notes[1],notes[0]+12,notes[1]]
    for k in range(8):
        st=s+k*beat/2
        if st>=1.0:
            n=int(0.9*SR); x=np.arange(n)/SR; m=arp[k]+(12 if st>=24.2 else 0)
            tone=np.sin(2*np.pi*hz(m)*x)+0.3*np.sin(2*np.pi*hz(m)*2*x)
            add(tone*env(n,0.004,0.22)*0.11,st)
    # kick on every beat, hats on offbeats, from walkthrough start
    for k in range(4):
        st=s+k*beat
        if 6.4<=st<24.2 or st>=24.2:
            n=int(0.3*SR); x=np.arange(n)/SR
            f=50+90*np.exp(-x*30); kick=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*12)
            add(kick*0.35,st)
            h=int(0.06*SR); hx=np.arange(h)/SR
            rng=np.random.default_rng(b*4+k)
            add(rng.standard_normal(h)*np.exp(-hx*80)*0.05,st+beat/2)
# riser into CTA (23.2 -> 24.2) and hit
r0,r1=22.9,24.2; m=(t>=r0)&(t<r1); x=(t[m]-r0)/(r1-r0)
rng=np.random.default_rng(1)
out[m]+=rng.standard_normal(m.sum())*x**2*0.06
n=int(1.6*SR); x=np.arange(n)/SR
add((np.sin(2*np.pi*hz(48)*x)+np.sin(2*np.pi*hz(60)*x)*.6+np.sin(2*np.pi*hz(67)*x)*.4)*np.exp(-x*2.2)*0.14,24.2)
# simple reverb: feedback delays
for d,g in ((0.23,0.32),(0.37,0.24),(0.51,0.16)):
    k=int(d*SR); wet=np.zeros(N); wet[k:]=out[:-k]*g; out+=wet
# fades & normalise
out*=np.minimum(1,t/0.8)*np.minimum(1,(DUR-t)/2.5)
out=out/np.max(np.abs(out))*0.85
pcm=(out*32767).astype('<i2')
st=np.stack([pcm,pcm],1)
with wave.open('music.wav','wb') as w:
    w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes(st.tobytes())
