/* tools/vendor/build-gltfloader.mjs — three r160의 GLTFLoader를 일반 script 한 파일로 묶는다
 *
 * 왜: three r160은 GLTFLoader를 모듈(import)로만 준다. 모듈은 file://에서 안 열리니
 *     전역 THREE를 쓰는 일반 script(IIFE)로 묶어 assets/vendor/GLTFLoader.js 에 둔다.
 *     three 자체는 묶지 않는다(이미 assets/vendor/three.min.js가 window.THREE를 만든다).
 *
 * 쓰는 법 (프로젝트 폴더에 node_modules를 남기지 않게, 다른 빈 폴더에서 받는다)
 *   1) 빈 폴더에서:  npm init -y  &&  npm i three@0.160.0 esbuild@0.24.0
 *   2) 프로젝트 폴더에서:  node tools/vendor/build-gltfloader.mjs <그 빈 폴더 경로>
 *   → assets/vendor/GLTFLoader.js (+ three.LICENSE는 이미 있음, GLTFLoader도 같은 MIT)
 *
 * 결과: 페이지에서 three.min.js 다음에 읽으면 THREE.GLTFLoader 를 쓸 수 있다.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dep = process.argv[2];
if (!dep) { console.error('사용법: node tools/vendor/build-gltfloader.mjs <three·esbuild를 받은 폴더>'); process.exit(1); }
const req = createRequire(path.join(path.resolve(dep), 'package.json'));
const esbuild = req('esbuild');
const threeDir = path.join(path.resolve(dep), 'node_modules', 'three');
const threePkg = JSON.parse(fs.readFileSync(path.join(threeDir, 'package.json'), 'utf8'));
if (threePkg.version !== '0.160.0') console.warn('주의: three ' + threePkg.version + ' (게임은 0.160.0을 씀)');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = path.join(root, 'assets', 'vendor', 'GLTFLoader.js');
const loaderPath = path.join(threeDir, 'examples', 'jsm', 'loaders', 'GLTFLoader.js');

/* 'three'를 가져오는 곳은 전부 전역 window.THREE로 바꾼다 */
const globalThree = {
  name: 'global-three',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'global-three' }));
    b.onLoad({ filter: /.*/, namespace: 'global-three' }, () => ({ contents: 'module.exports = window.THREE;', loader: 'js' }));
  }
};

await esbuild.build({
  stdin: {
    contents: [
      "import { GLTFLoader } from " + JSON.stringify(loaderPath.replace(/\\/g, '/')) + ";",
      "try { window.THREE.GLTFLoader = GLTFLoader; } catch (e) {}",
      "window.YAHO_GLTFLoader = GLTFLoader;"
    ].join('\n'),
    resolveDir: path.resolve(dep),
    loader: 'js'
  },
  bundle: true, format: 'iife', target: 'es2018', minify: true, legalComments: 'none',
  plugins: [globalThree], outfile: out,
  banner: { js: '/* GLTFLoader (three.js r' + threePkg.version.split('.')[1] + ', MIT, three.LICENSE 참고) — tools/vendor/build-gltfloader.mjs로 묶음. 전역 THREE 필요 */' }
});
console.log('만듦:', path.relative(root, out), fs.statSync(out).size + ' bytes');
