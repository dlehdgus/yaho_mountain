"""산마다 높이 그림(Terrarium PNG) + 등산로 json(+ 서버 없이 열 때 쓰는 .js)을 만든다.

사용: python -I tools/terrain/build.py [산 id ...]   (없으면 10곳 전부)
먼저 fetch_osm.py 로 등산로를 받아 둔다. 높이 타일은 없으면 여기서 받는다(raw/tiles/에 저장).
결과: assets/terrain/<id>.png · <id>.json · <id>.js, 미리보기용 tools/terrain/raw/../preview 는 preview.py
"""
import base64, heapq, json, math, os, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pngio  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, 'assets', 'terrain')
RAW = os.path.join(HERE, 'raw')
TILE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
UA = 'yaho-sanakhoe-student-project/1.0 (terrain prep)'
GRID = 256
STEP_M = 10.0
GAP_M = 25.0          # 이 거리 안의 끊긴 길은 이어 줌
SUMMIT_PAD_M = 800.0  # 정상 둘레로 꼭 들어올 거리
EDGE_M = 300.0        # 길·정상 둘레 밖으로 더 두는 여유
MAX_ZOOM = 13          # 한국은 SRTM 약 30m라 이보다 촘촘해도 나아지지 않음
CREDIT = ('높이: Mapzen Terrain Tiles (AWS Open Data, SRTM·GMTED 등 기반) · '
          '등산로: © OpenStreetMap contributors (ODbL)')
M_LAT = 110540.0
M_LON = 111320.0


# ---------- 좌표: 가운데를 0으로 한 미터 (x 동쪽 +, z 남쪽 +) ----------
class Local:
    def __init__(self, lat0, lon0):
        self.lat0, self.lon0 = lat0, lon0
        self.kx = M_LON * math.cos(math.radians(lat0))

    def to_xz(self, lat, lon):
        return ((lon - self.lon0) * self.kx, (self.lat0 - lat) * M_LAT)

    def to_ll(self, x, z):
        return (self.lat0 - z / M_LAT, self.lon0 + x / self.kx)


def dist_ll(a, b):
    dy = (a[0] - b[0]) * M_LAT
    dx = (a[1] - b[1]) * M_LON * math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot(dx, dy)


# ---------- 등산로: OSM 길 그물에서 들머리 → (거쳐 갈 곳) → 정상 최단 길 ----------
def load_graph(mid):
    data = json.load(open(os.path.join(RAW, 'osm', mid + '.json'), encoding='utf-8'))
    pos, adj = {}, {}
    for e in data['elements']:
        if e['type'] != 'way' or 'geometry' not in e:
            continue
        t = e.get('tags', {})
        cost = 1.0
        if t.get('highway') == 'track':
            cost = 1.3                      # 임도보다 등산로를 먼저 고름
        elif t.get('highway') not in ('path', 'footway', 'steps', 'bridleway'):
            cost = 1.6                      # 들머리까지 이어 주는 작은 찻길
        if t.get('access') in ('no', 'private') or t.get('foot') == 'no':
            cost = 20.0                     # 통제 구간은 거의 안 지나게
        ids = e['nodes']
        for nid, g in zip(ids, e['geometry']):
            pos[nid] = (g['lat'], g['lon'])
        for a, b in zip(ids, ids[1:]):
            d = dist_ll(pos[a], pos[b]) * cost
            adj.setdefault(a, []).append((b, d))
            adj.setdefault(b, []).append((a, d))
    # OSM에서 길끼리 점이 안 붙은 곳이 있다 → GAP_M 안의 다른 점끼리 이어 준다(조금 비싸게)
    cells = {}
    for n in adj:
        la, lo = pos[n]
        cells.setdefault((int(la * M_LAT // GAP_M), int(lo * M_LON * 0.8 // GAP_M)), []).append(n)
    linked = {n: {m for m, _ in adj[n]} for n in adj}
    for (cy, cx), ns in cells.items():
        near = [m for dy in (-1, 0, 1) for dx in (-1, 0, 1) for m in cells.get((cy + dy, cx + dx), [])]
        for a in ns:
            for b in near:
                if a < b and b not in linked[a]:
                    d = dist_ll(pos[a], pos[b])
                    if d <= GAP_M:
                        adj[a].append((b, d * 3 + 5))
                        adj[b].append((a, d * 3 + 5))
                        linked[a].add(b)
                        linked[b].add(a)
    return pos, adj


def nearest(pos, adj, p):
    best = min(adj, key=lambda n: dist_ll(pos[n], p))
    return best, dist_ll(pos[best], p)


def dijkstra(adj, s, t):
    dist, prev, q = {s: 0.0}, {}, [(0.0, s)]
    while q:
        d, n = heapq.heappop(q)
        if n == t:
            break
        if d > dist.get(n, 1e18):
            continue
        for m, w in adj[n]:
            nd = d + w
            if nd < dist.get(m, 1e18):
                dist[m], prev[m] = nd, n
                heapq.heappush(q, (nd, m))
    if t not in dist:
        raise SystemExit('길이 이어지지 않음 (들머리·거쳐 갈 곳·정상 좌표를 확인)')
    path = [t]
    while path[-1] != s:
        path.append(prev[path[-1]])
    return path[::-1]


def route(mid, m):
    pos, adj = load_graph(mid)
    stops = [m['trailhead']] + m.get('via', []) + [m['summit']]
    snaps, nodes = [], []
    for p in stops:
        n, d = nearest(pos, adj, p)
        snaps.append(round(d))
        nodes.append(n)
    path = [nodes[0]]
    for a, b in zip(nodes, nodes[1:]):
        path += dijkstra(adj, a, b)[1:]
    return [pos[n] for n in path], snaps


def resample(pts, step):
    out = [pts[0]]
    carry = 0.0
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        seg = math.hypot(bx - ax, bz - az)
        if seg == 0:
            continue
        d = step - carry
        while d <= seg:
            t = d / seg
            out.append((ax + (bx - ax) * t, az + (bz - az) * t))
            d += step
        carry = seg - (d - step)
    if math.hypot(out[-1][0] - pts[-1][0], out[-1][1] - pts[-1][1]) > 0.5:
        out.append(pts[-1])
    else:
        out[-1] = pts[-1]
    return out


# ---------- 높이 타일 ----------
def tile_xy(lat, lon, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return x, y


def get_tile(z, x, y):
    path = os.path.join(RAW, 'tiles', str(z), str(x), '%d.png' % y)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(TILE_URL.format(z=z, x=x, y=y), headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read()
        open(path, 'wb').write(body)
        time.sleep(0.2)
    w, h, ch, rows = pngio.read(path)
    hs = []
    for row in rows:
        hs.append([row[i] * 256 + row[i + 1] + row[i + 2] / 256.0 - 32768 for i in range(0, w * ch, ch)])
    return hs


class Elevation:
    def __init__(self, z):
        self.z, self.cache = z, {}

    def at(self, lat, lon):
        fx, fy = tile_xy(lat, lon, self.z)
        px, py = fx * 256 - 0.5, fy * 256 - 0.5
        x0, y0 = math.floor(px), math.floor(py)
        tx, ty = px - x0, py - y0

        def v(X, Y):
            key = (X // 256, Y // 256)
            if key not in self.cache:
                self.cache[key] = get_tile(self.z, key[0], key[1])
            return self.cache[key][Y % 256][X % 256]
        a = v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx
        b = v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx
        return a * (1 - ty) + b * ty


def sample_grid(grid, size, x, z):
    """높이 그림(grid)에서 미터 좌표의 높이를 읽는다. 픽셀 i ↔ x = (i/(GRID-1) − 0.5)·size."""
    fi = (x / size + 0.5) * (GRID - 1)
    fj = (z / size + 0.5) * (GRID - 1)
    i0 = max(0, min(GRID - 2, int(math.floor(fi))))
    j0 = max(0, min(GRID - 2, int(math.floor(fj))))
    ti, tj = fi - i0, fj - j0
    a = grid[j0][i0] * (1 - ti) + grid[j0][i0 + 1] * ti
    b = grid[j0 + 1][i0] * (1 - ti) + grid[j0 + 1][i0 + 1] * ti
    return a * (1 - tj) + b * tj


# ---------- 산 하나 만들기 ----------
def build(mid, m):
    ll, snaps = route(mid, m)
    # 1) 길 전체 + 정상 둘레 SUMMIT_PAD_M(정상에서 둘러볼 풍경)이 들어가는 범위의 가운데를 중심으로
    L = Local(*ll[0])
    pts = [L.to_xz(*p) for p in ll]
    sx, sz = pts[-1]
    box = pts + [(sx - SUMMIT_PAD_M, sz - SUMMIT_PAD_M), (sx + SUMMIT_PAD_M, sz + SUMMIT_PAD_M)]
    x0, x1 = min(p[0] for p in box), max(p[0] for p in box)
    z0, z1 = min(p[1] for p in box), max(p[1] for p in box)
    lat_c, lon_c = L.to_ll((x0 + x1) / 2, (z0 + z1) / 2)
    L = Local(lat_c, lon_c)
    pts = [L.to_xz(*p) for p in ll]
    size = math.ceil((max(x1 - x0, z1 - z0) + 2 * EDGE_M) / 100.0) * 100   # 가장자리 여유
    trail = resample(pts, STEP_M)
    # 2) 높이 그림
    res = size / (GRID - 1)
    z = MAX_ZOOM
    while z > 8 and 156543.03 * math.cos(math.radians(lat_c)) / 2 ** (z - 1) <= res:
        z -= 1
    E = Elevation(z)
    grid = []
    for j in range(GRID):
        zz = (j / (GRID - 1) - 0.5) * size
        row = []
        for i in range(GRID):
            xx = (i / (GRID - 1) - 0.5) * size
            row.append(E.at(*L.to_ll(xx, zz)))
        grid.append(row)
    pix = bytearray()
    q = []   # 저장된 값(1/256m 단위로 반올림)으로 다시 읽어야 브라우저와 똑같다
    for row in grid:
        qrow = []
        for h in row:
            v = max(0, min(65535 * 256 + 255, int(round((h + 32768) * 256))))
            pix += bytes((v >> 16, (v >> 8) & 255, v & 255))
            qrow.append(v / 256.0 - 32768)
        q.append(qrow)
    os.makedirs(OUT, exist_ok=True)
    png_path = os.path.join(OUT, mid + '.png')
    pngio.write_rgb(png_path, GRID, GRID, bytes(pix))
    # 3) json
    tr = [[round(x, 1), round(zz, 1), round(sample_grid(q, size, x, zz), 1)] for x, zz in trail]
    length = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(trail, trail[1:]))
    info = {
        'id': mid, 'size_m': size, 'grid': GRID,
        'min_h': round(min(min(r) for r in q), 1), 'max_h': round(max(max(r) for r in q), 1),
        'center': [round(lon_c, 6), round(lat_c, 6)],
        'trail': tr, 'start': tr[0][:2], 'summit': tr[-1][:2],
        'course': m['course'], 'trailhead': m['trailhead_name'], 'peak': m['peak'],
        'trail_len_m': round(length), 'tile_zoom': z,
        'credit': CREDIT,
    }
    js = json.dumps(info, ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(OUT, mid + '.json'), 'w', encoding='utf-8').write(js)
    b64 = base64.b64encode(open(png_path, 'rb').read()).decode()
    open(os.path.join(OUT, mid + '.js'), 'w', encoding='utf-8').write(
        'window.YAHO_TERRAIN = window.YAHO_TERRAIN || {};\n'
        'YAHO_TERRAIN.%s = { json: %s, heightmap: \'data:image/png;base64,%s\' };\n' % (mid, js, b64))
    return {
        'id': mid, 'name': m['name'], 'course': m['course'], 'trailhead': m['trailhead_name'],
        'start_h': tr[0][2], 'summit_h': tr[-1][2], 'brand_h': m['h'], 'diff': round(tr[-1][2] - m['h'], 1),
        'len_m': round(length), 'size_m': size, 'zoom': z, 'points': len(tr), 'snap_m': snaps,
        'png_kb': round(os.path.getsize(png_path) / 1024, 1),
        'json_kb': round(os.path.getsize(os.path.join(OUT, mid + '.json')) / 1024, 1),
        'js_kb': round(os.path.getsize(os.path.join(OUT, mid + '.js')) / 1024, 1),
    }


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    args = sys.argv[1:]
    cfg = json.load(open(os.path.join(HERE, 'mountains.json'), encoding='utf-8'))
    report_path = os.path.join(HERE, 'report.json')
    report = json.load(open(report_path, encoding='utf-8')) if os.path.exists(report_path) else {}
    for mid, m in cfg.items():
        if args and mid not in args:
            continue
        r = build(mid, m)
        report[mid] = r
        flag = '  ← 정상 높이 ±30m 넘음' if abs(r['diff']) > 30 else ''
        print('%-9s %s 들머리 %.0fm → 정상 %.0fm (기준 %d, 차이 %+.0f) 길 %dm 범위 %dm z%d 붙이기 %s  png %.0fKB%s' % (
            mid, r['course'], r['start_h'], r['summit_h'], r['brand_h'], r['diff'], r['len_m'],
            r['size_m'], r['zoom'], r['snap_m'], r['png_kb'], flag))
    json.dump(report, open(report_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
