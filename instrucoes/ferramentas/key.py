import cv2,numpy as np
from concurrent.futures import ProcessPoolExecutor
N=96; BG=np.array([254,0,255],np.float32)
def key(f):
    f=f.astype(np.float32); b,g,r=cv2.split(f)
    k=np.clip((np.minimum(r,b)-g)/254,0,1)
    a=np.clip(1-(k-.06)/.80,0,1)
    fg=(k<.45).astype(np.uint8)
    n,l,s,_=cv2.connectedComponentsWithStats(fg); fg=(l==1+np.argmax(s[1:,4])).astype(np.uint8)
    core=cv2.erode(fg,np.ones((13,13),np.uint8)); near=cv2.dilate(fg,np.ones((7,7),np.uint8))
    a=np.where(core==1,1,a*near)
    e=(core==0)
    F=(f-(1-a[...,None])*BG)/np.maximum(a[...,None],.05); F=np.clip(F,0,255)
    lim=F[...,1]+10
    for c in(0,2): F[...,c]=np.where(e,np.minimum(F[...,c],np.maximum(lim,0)+(45 if c==0 else 6)),F[...,c])
    F=np.where(core[...,None]==1,f,F)
    a=np.clip((cv2.erode(a.astype(np.float32),np.ones((3,3)))-.1)/.85,0,1)
    return F,a
def rs(F,a,z):
    p=cv2.resize(F*a[...,None],(z,z),interpolation=cv2.INTER_AREA); A=cv2.resize(a,(z,z),interpolation=cv2.INTER_AREA)
    return np.dstack([np.clip(p/np.maximum(A[...,None],1e-3),0,255)*(A[...,None]>0),A*255]).astype(np.uint8)
def go(n):
    c=cv2.VideoCapture(f'n{n}.mp4'); w={round(i*300/N):i for i in range(N)}; k=0; first=last=prev=None
    while True:
        ok,f=c.read()
        if not ok: break
        if k==0:first=f
        if k==1:prev=f
        last=f
        if k in w:
            F,a=key(f); cv2.imwrite(f'q3/{n}-{w[k]:02d}.png',rs(F,a,720))
            if k==0: cv2.imwrite(f'q3/f{n}.png',rs(F,a,1000))
        k+=1
    return n,'emenda',float(np.abs(first.astype(int)-last).mean()),'passo',float(np.abs(first.astype(int)-prev).mean())
if __name__=='__main__':
    with ProcessPoolExecutor(2) as e: print(*e.map(go,(1,2)))
