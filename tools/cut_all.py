"""슈갤 포즈·등반 그림 18장을 한 번에 잘라 낸다. 프로젝트 폴더에서 실행."""
import subprocess, sys, os
S = os.path.dirname(os.path.abspath(__file__))  # tools 폴더
R, P, C = 'assets/reference/sue-src', 'assets/characters/poses', 'assets/characters/climb'
JOBS = [
    (f'{R}/pose-sheet.webp', '245:410:38:15', f'{P}/pose-1.png', ''),
    (f'{R}/pose-sheet.webp', '265:415:290:160', f'{P}/pose-2.png', ''),
    (f'{R}/pose-sheet.webp', '300:455:562:25', f'{P}/pose-3.png', ''),
    (f'{R}/pose-sheet.webp', '275:390:600:553', f'{P}/pose-4.png', ''),
    (f'{R}/pose-sheet.webp', '290:460:312:560', f'{P}/pose-5.png', ''),
    (f'{R}/pose-sheet.webp', '265:415:38:460', f'{P}/pose-6.png', ''),
    (f'{R}/walk-left.webp', '765:1024:0:0', f'{C}/walk-left.png', ''),
    (f'{R}/walk-right.webp', '1024:1024:0:0', f'{C}/walk-right.png', ''),
    (f'{R}/stand.webp', '506:1024:0:0', f'{C}/stand.png', ''),
    (f'{R}/rest-selfie.png', '1024:572:0:0', f'{C}/rest-selfie.png', ''),
    (f'{R}/rest-drink.webp', '765:1024:0:0', f'{C}/rest-drink.png', ''),
    (f'{R}/stretch-1.webp', '506:1024:0:0', f'{C}/stretch-1.png', ''),
    (f'{R}/stretch-sheet.webp', '235:385:330:115', f'{C}/stretch-2.png', ''),
    (f'{R}/stretch-sheet.webp', '240:350:605:150', f'{C}/stretch-3.png', ''),
    (f'{R}/stretch-sheet.webp', '235:310:55:605', f'{C}/stretch-4.png', ''),
    (f'{R}/stretch-sheet.webp', '235:345:330:570', f'{C}/stretch-5.png', ''),
    (f'{R}/stretch-sheet.webp', '240:310:605:605', f'{C}/stretch-6.png', ''),
    (f'{R}/jump.webp', '687:1024:0:0', f'{C}/jump.png', '240,150;270,180;300,210;210,180;330,180;240,210;180,210;360,150;300,120'),
]
only = sys.argv[1:]
for src, crop, dst, seeds in JOBS:
    if only and os.path.basename(dst) not in only:
        continue
    args = [sys.executable, '-I', os.path.join(S, 'cut_bg.py'), src, crop, dst, os.path.join(S, '_preview_' + os.path.basename(dst))]
    if seeds:
        args.append(seeds)
    r = subprocess.run(args, capture_output=True, text=True, stdin=subprocess.DEVNULL)
    print(os.path.basename(dst), (r.stdout.strip().splitlines() or ['?'])[-1], r.stderr.strip()[-200:], flush=True)
