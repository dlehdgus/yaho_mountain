"""assets/sound/keycap/press*.wav -> assets/sound/keycap.js (base64, file://로 열어도 읽히게)

사용: python -I tools/sound_to_js.py < /dev/null   (저장소 맨 위 폴더에서)
game/climb.js가 window.YAHO_SOUNDS.keycap(base64 wav 목록)을 읽어 AudioBuffer로 바꾼다.
출처·자르는 법은 docs/sound-credits.md
"""
import base64
import glob
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = sorted(glob.glob(os.path.join(ROOT, 'assets', 'sound', 'keycap', 'press*.wav')))
if not files:
    raise SystemExit('press*.wav 없음')
out = os.path.join(ROOT, 'assets', 'sound', 'keycap.js')
lines = [
    '/* assets/sound/keycap.js — tools/sound_to_js.py로 만듦 (손대지 말고 다시 만들기)',
    ' * 청축 키 누르는 소리 %d개 (Freesound 489424, CC0, docs/sound-credits.md). game/climb.js가 읽는다 */' % len(files),
    'window.YAHO_SOUNDS = window.YAHO_SOUNDS || {};',
    'window.YAHO_SOUNDS.keycap = [',
]
for i, f in enumerate(files):
    with open(f, 'rb') as fh:
        b = base64.b64encode(fh.read()).decode('ascii')
    lines.append('  "%s"%s' % (b, ',' if i < len(files) - 1 else ''))
lines.append('];')
with open(out, 'w', encoding='utf-8', newline='\n') as fh:
    fh.write('\n'.join(lines) + '\n')
print(out, len(files), os.path.getsize(out))
