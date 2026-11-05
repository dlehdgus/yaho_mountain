"""오픈스트리트맵(Overpass API)에서 산마다 등산로·봉우리·이름 붙은 곳을 받는다.

사용: python -I tools/terrain/fetch_osm.py [산 id ...]   (없으면 10곳 전부)
결과: tools/terrain/raw/osm/<산 id>.json (이미 있으면 건너뜀, --force 로 다시 받기)
"""
import json, os, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, 'raw', 'osm')
URL = 'https://overpass-api.de/api/interpreter'
UA = 'yaho-sanakhoe-student-project/1.0 (terrain prep)'


def bbox(m):
    """정상·들머리를 다 덮는 남,서,북,동 (여유 1.5km)."""
    lats = [m['summit'][0], m['trailhead'][0]]
    lons = [m['summit'][1], m['trailhead'][1]]
    pad = m.get('pad_m', 1500)
    dlat = pad / 110540.0
    dlon = pad / (111320.0 * 0.8)
    return (min(lats) - dlat, min(lons) - dlon, max(lats) + dlat, max(lons) + dlon)


def query(m):
    s, w, n, e = bbox(m)
    b = '%.5f,%.5f,%.5f,%.5f' % (s, w, n, e)
    return f"""[out:json][timeout:120];
(
  way["highway"~"^(path|footway|steps|track|bridleway|service|unclassified|residential|living_street|tertiary)$"]({b});
);
out geom;
(
  node["natural"~"^(peak|saddle)$"]({b});
  nwr["name"]["tourism"]({b});
  nwr["name"]["amenity"~"^(parking|place_of_worship|toilets|ranger_station)$"]({b});
  nwr["name"]["highway"="bus_stop"]({b});
  nwr["name"]["historic"]({b});
);
out center;
"""


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    force = '--force' in sys.argv
    cfg = json.load(open(os.path.join(HERE, 'mountains.json'), encoding='utf-8'))
    os.makedirs(RAW, exist_ok=True)
    for mid, m in cfg.items():
        if args and mid not in args:
            continue
        out = os.path.join(RAW, mid + '.json')
        if os.path.exists(out) and not force:
            print(mid, '이미 있음')
            continue
        data = urllib.parse.urlencode({'data': query(m)}).encode()
        req = urllib.request.Request(URL, data=data, headers={'User-Agent': UA})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=180) as r:
                    body = r.read()
                break
            except Exception as ex:  # 서버가 바쁘면 잠깐 쉬고 다시
                print(mid, '다시 시도', ex)
                time.sleep(45)
        else:
            raise SystemExit(mid + ' 받기 못함')
        json.loads(body)  # 깨진 응답이면 여기서 멈춤
        open(out, 'wb').write(body)
        print(mid, len(body) // 1024, 'KB')
        time.sleep(5)


if __name__ == '__main__':
    main()
