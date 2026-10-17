"""잘라 낸 그림들을 자홍색 바탕에 한 장으로 모아 확인용 이미지를 만든다. 프로젝트 폴더에서 실행."""
import sys, subprocess, glob, os
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_contact.png')
files = sorted(glob.glob('assets/characters/poses/*.png')) + sorted(glob.glob('assets/characters/climb/*.png'))
args = ['ffmpeg', '-v', 'error', '-y']
for f in files:
    args += ['-i', f]
parts = []
for i, _ in enumerate(files):
    parts.append(f'color=c=0xFF00FF:s=230x260:d=1[bg{i}];[{i}]format=rgba,scale=230:260:force_original_aspect_ratio=decrease[s{i}];'
                 f'[bg{i}][s{i}]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24[t{i}]')
layout = '|'.join(f'{(i % 6) * 230}_{(i // 6) * 260}' for i in range(len(files)))
fc = ';'.join(parts) + ';' + ''.join(f'[t{i}]' for i in range(len(files))) + f'xstack=inputs={len(files)}:layout={layout}'
subprocess.run(args + ['-filter_complex', fc, '-frames:v', '1', out], check=True, stdin=subprocess.DEVNULL)
print('ok', len(files))
