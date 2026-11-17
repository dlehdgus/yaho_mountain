"""받은 OSM 자료에서 봉우리·이름 붙은 곳을 보여 준다(들머리·정상 좌표 고를 때 씀).

사용: python -I tools/terrain/inspect_osm.py <산 id> [이름에 들어갈 글자]
"""
import json, math, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def dist(a, b):
    dy = (a[0] - b[0]) * 110540
    dx = (a[1] - b[1]) * 111320 * math.cos(math.radians(a[0]))
    return math.hypot(dx, dy)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    mid = sys.argv[1]
    word = sys.argv[2] if len(sys.argv) > 2 else None
    cfg = json.load(open(os.path.join(HERE, 'mountains.json'), encoding='utf-8'))[mid]
    data = json.load(open(os.path.join(HERE, 'raw', 'osm', mid + '.json'), encoding='utf-8'))
    ways = [e for e in data['elements'] if e['type'] == 'way' and 'geometry' in e]
    print('길', len(ways), '개')
    rows = []
    for e in data['elements']:
        t = e.get('tags', {})
        name = t.get('name')
        if not name or (e['type'] == 'way' and 'geometry' in e):
            continue
        if word and word not in name:
            continue
        p = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
        kind = t.get('natural') or t.get('tourism') or t.get('amenity') or t.get('highway') or t.get('historic')
        rows.append((dist(p, cfg['summit']), dist(p, cfg['trailhead']), name, kind, t.get('ele', ''), p))
    rows.sort(key=lambda r: min(r[0], r[1]))
    for r in rows[:60]:
        print('정상%5dm 들머리%5dm  %s [%s] ele=%s  %.5f,%.5f' % (r[0], r[1], r[2], r[3], r[4], r[5][0], r[5][1]))


if __name__ == '__main__':
    main()
