"""밝고 채도 낮은 바탕(흰 모눈 종이)을 가장자리에서부터 지워 캐릭터만 남긴다.
사용: python cut_bg.py <입력.png> <crop w:h:x:y> <출력.png> <미리보기.png>"""
import subprocess, sys
from collections import deque

src, crop, dst, preview = sys.argv[1:5]
w, h, cx, cy = map(int, crop.split(':'))
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-vf', f'format=rgba,crop={w}:{h}:{cx}:{cy}', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
                     capture_output=True, check=True).stdout
px = bytearray(raw)
N = w * h

def rgb(i):
    o = i * 4
    return px[o], px[o + 1], px[o + 2]

def bg_like(r, g, b):
    # 흰 바탕·모눈 선·연회색 바닥 그림자 (검정 외곽선 안쪽은 닿지 않으므로 흰 레그워머는 안전)
    return (min(r, g, b) > 185 and max(r, g, b) - min(r, g, b) < 45) or (min(r, g, b) > 135 and max(r, g, b) - min(r, g, b) < 28)

removed = bytearray(N)
q = deque()
# 추가 시작점(바탕이 외곽선에 둘러싸인 곳): 5번째 인자 'x,y;x,y'
for sp in (sys.argv[5].split(';') if len(sys.argv) > 5 else []):
    sx, sy = map(int, sp.split(','))
    i = sy * w + sx
    if bg_like(*rgb(i)):
        removed[i] = 1; q.append(i)
for x in range(w):
    for y in (0, h - 1):
        i = y * w + x
        if bg_like(*rgb(i)) and not removed[i]:
            removed[i] = 1; q.append(i)
for y in range(h):
    for x in (0, w - 1):
        i = y * w + x
        if bg_like(*rgb(i)) and not removed[i]:
            removed[i] = 1; q.append(i)
while q:
    i = q.popleft()
    x, y = i % w, i // w
    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
        if 0 <= nx < w and 0 <= ny < h:
            j = ny * w + nx
            if not removed[j] and bg_like(*rgb(j)):
                removed[j] = 1; q.append(j)

# 바탕과 맞닿은 밝은 번짐 한 겹 더 정리
extra = []
for i in range(N):
    if removed[i]:
        continue
    r, g, b = rgb(i)
    if min(r, g, b) > 160 and max(r, g, b) - min(r, g, b) < 60:
        x, y = i % w, i // w
        if any(0 <= nx < w and 0 <= ny < h and removed[ny * w + nx] for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1))):
            extra.append(i)
for i in extra:
    removed[i] = 1

# 작은 떨어진 조각(모눈 선 찌꺼기) 지우기: 남은 픽셀을 덩어리로 묶어 가장 큰 덩어리만 남긴다
label = [0] * N
best, best_id, cur = 0, 0, 0
for i in range(N):
    if removed[i] or label[i]:
        continue
    cur += 1
    cnt = 0
    dq = deque([i]); label[i] = cur
    while dq:
        k = dq.popleft(); cnt += 1
        x, y = k % w, k // w
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                j = ny * w + nx
                if not removed[j] and not label[j]:
                    label[j] = cur; dq.append(j)
    if cnt > best:
        best, best_id = cnt, cur
for i in range(N):
    if not removed[i] and label[i] != best_id:
        removed[i] = 1

out, prev = bytearray(px), bytearray(px)
for i in range(N):
    if removed[i]:
        out[i * 4 + 3] = 0
        prev[i * 4:i * 4 + 4] = bytes((255, 0, 255, 255))
ys = [i // w for i in range(N) if not removed[i]]
xs = [i % w for i in range(N) if not removed[i]]
print('bbox', min(xs), min(ys), max(xs), max(ys))

def write(buf, path):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{w}x{h}', '-i', '-', path], input=bytes(buf), check=True)
write(out, dst)
write(prev, preview)

# 여백 없이 다듬기 (사방 4px 여유)
pad = 4
x0, y0 = max(0, min(xs) - pad), max(0, min(ys) - pad)
x1, y1 = min(w - 1, max(xs) + pad), min(h - 1, max(ys) + pad)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', dst, '-vf', f'crop={x1 - x0 + 1}:{y1 - y0 + 1}:{x0}:{y0}', dst + '.tmp.png'], check=True)
import os
os.replace(dst + '.tmp.png', dst)
