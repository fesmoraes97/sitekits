import cv2
from key import key,rs
for n in (1,2):
    c=cv2.VideoCapture(f'n{n}.mp4'); w={round(i*6*300/96):i for i in range(16)}; k=0
    while True:
        ok,f=c.read()
        if not ok: break
        if k in w: F,a=key(f); cv2.imwrite(f'q3/z{n}-{w[k]}.png',rs(F,a,1800))
        k+=1
