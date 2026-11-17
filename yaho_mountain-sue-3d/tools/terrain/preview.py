"""확인용 미리보기: 높이 그림(음영 + 높이 색) 위에 등산로를 그리고, 산 이름표를 달아 한 장으로 모은다.

사용: python -I tools/terrain/preview.py <출력 폴더>
결과: <출력 폴더>/<id>.ppm (산마다), <출력 폴더>/terrain-preview.png (모음, ffmpeg 필요)
"""
import json, math, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pngio  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
TER = os.path.join(ROOT, 'assets', 'terrain')
S = 2   # 256 → 512
FONT = "C\\:/Windows/Fonts/malgun.ttf"


def load(mid):
    info = json.load(open(os.path.join(TER, mid + '.json'), encoding='utf-8'))
    w, h, ch, rows = pngio.read(os.path.join(TER, mid + '.png'))
    g = [[r[i] * 256 + r[i + 1] + r[i + 2] / 256 - 32768 for i in range(0, w * ch, ch)] for r in rows]
    return info, g


def render(info, g):
    n = info['grid']
    lo, hi = info['min_h'], info['max_h']
    cell = info['size_m'] / (n - 1)
    img = bytearray(n * S * n * S * 3)

    def put(x, y, c):
        if 0 <= x < n * S and 0 <= y < n * S:
            k = (y * n * S + x) * 3
            img[k:k + 3] = bytes(c)
    for j in range(n):
        for i in range(n):
            dx = g[j][min(n - 1, i + 1)] - g[j][max(0, i - 1)]
            dz = g[min(n - 1, j + 1)][i] - g[max(0, j - 1)][i]
            shade = max(0.0, min(1.0, 0.65 - (dx - dz) / (4 * cell)))   # 북서쪽 빛
            t = (g[j][i] - lo) / max(1, hi - lo)
            base = (60 + 150 * t, 120 + 90 * t, 70 + 120 * t)            # 낮으면 초록, 높으면 밝게
            c = [int(max(0, min(255, b * (0.45 + 0.75 * shade)))) for b in base]
            for yy in range(S):
                for xx in range(S):
                    put(i * S + xx, j * S + yy, c)

    def px(x, z):
        return ((x / info['size_m'] + 0.5) * (n - 1) * S, (z / info['size_m'] + 0.5) * (n - 1) * S)
    tr = info['trail']
    for a, b in zip(tr, tr[1:]):
        (ax, ay), (bx, by) = px(a[0], a[1]), px(b[0], b[1])
        steps = int(max(abs(bx - ax), abs(by - ay))) + 1
        for s in range(steps + 1):
            x = ax + (bx - ax) * s / steps
            y = ay + (by - ay) * s / steps
            for ox in (-1, 0, 1):
                for oy in (-1, 0, 1):
                    put(int(x) + ox, int(y) + oy, (214, 36, 127))
    for p, c in ((info['start'], (255, 255, 255)), (info['summit'], (255, 220, 0))):
        cx, cy = px(*p)
        for oy in range(-7, 8):
            for ox in range(-7, 8):
                d = math.hypot(ox, oy)
                if d <= 7:
                    put(int(cx) + ox, int(cy) + oy, (26, 26, 26) if d > 5 else c)
    return bytes(img), n * S


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    cfg = json.load(open(os.path.join(HERE, 'mountains.json'), encoding='utf-8'))
    ids = [m for m in cfg if os.path.exists(os.path.join(TER, m + '.json'))]
    inputs, filt = [], []
    for k, mid in enumerate(ids):
        info, g = load(mid)
        img, size = render(info, g)
        p = os.path.join(out, mid + '.ppm')
        open(p, 'wb').write(b'P6 %d %d 255\n' % (size, size) + img)
        lab = '%s %s · %s  %.0f→%.0fm  길 %.1fkm · 범위 %.1fkm' % (
            cfg[mid]['name'], cfg[mid]['peak'], info['course'], info['trail'][0][2], info['trail'][-1][2],
            info['trail_len_m'] / 1000, info['size_m'] / 1000)
        lp = os.path.join(out, mid + '.txt')
        open(lp, 'w', encoding='utf-8').write(lab)
        inputs += ['-i', p]
        lpf = lp.replace('\\', '/').replace(':', '\\:')
        filt.append("[%d:v]pad=512:552:0:40:color=0x1A1A1A,drawtext=fontfile='%s':textfile='%s':"
                    "fontcolor=white:fontsize=14:x=10:y=11[v%d]" % (k, FONT, lpf, k))
    cols = 5
    layout = '|'.join('%d_%d' % ((k % cols) * 512, (k // cols) * 552) for k in range(len(ids)))
    filt.append(''.join('[v%d]' % k for k in range(len(ids))) + 'xstack=inputs=%d:layout=%s:fill=0x1A1A1A' % (len(ids), layout))
    fp = os.path.join(out, 'filter.txt')
    open(fp, 'w', encoding='utf-8').write(';\n'.join(filt))
    dst = os.path.join(out, 'terrain-preview.png')
    subprocess.run(['ffmpeg', '-y', '-v', 'error'] + inputs + ['-filter_complex_script', fp, '-frames:v', '1', dst], check=True)
    print(dst)


if __name__ == '__main__':
    main()
