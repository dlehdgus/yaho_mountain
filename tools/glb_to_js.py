"""tools/glb_to_js.py — .glb 모델을 서버 없이(file://) 열리게 .js로 감싼다

왜: 브라우저는 파일로 연 페이지(file://)에서 fetch로 .glb를 못 읽는다.
    그래서 지형 자료처럼 base64로 담은 .js를 만들어 두면 game/common.js가 script로 읽는다.

쓰는 법 (프로젝트 폴더에서):
    python -I tools/glb_to_js.py assets/models/sue.glb
    → assets/models/sue.glb.js  (window.YAHO_MODELS['assets/models/sue.glb'] = '...base64...')

모델(.glb)을 바꾸면 이 명령을 다시 돌려 .js도 새로 만든다. .js는 .glb보다 약 1.33배 크다.
"""
import base64
import json
import os
import sys


def main():
    if len(sys.argv) < 2:
        print('사용법: python -I tools/glb_to_js.py <모델.glb>')
        sys.exit(1)
    src = sys.argv[1]
    with open(src, 'rb') as f:
        data = f.read()
    if data[:4] != b'glTF':
        print('이 파일은 .glb(glTF 바이너리)가 아니에요: ' + src)
        sys.exit(1)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    key = os.path.relpath(os.path.abspath(src), root).replace(os.sep, '/')
    out = src + '.js'
    b64 = base64.b64encode(data).decode('ascii')
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('/* ' + key + ' — tools/glb_to_js.py로 만듦. 서버 없이(file://) 열 때 game/common.js가 읽는다 */\n')
        f.write('window.YAHO_MODELS = window.YAHO_MODELS || {};\n')
        f.write('window.YAHO_MODELS[' + json.dumps(key) + '] = "' + b64 + '";\n')
    print('만듦: %s (%d KB, 키 %s)' % (out, os.path.getsize(out) // 1024, key))


if __name__ == '__main__':
    main()
