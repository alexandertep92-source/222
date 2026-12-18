// Baut web/js/vendor/three-addons.js: GLTFLoader, SkeletonUtils und MeshoptDecoder aus three.js r158
// als gewöhnliches Skript (ohne Module), das das globale THREE aus three.min.js nutzt.
// Aufruf: cd spiel/tools && npm install && node build-vendor.mjs
import { build } from 'esbuild';
import { fileURLToPath } from 'url';
import path from 'path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '../web/js/vendor/three-addons.js');

// „three“ nicht mitbündeln, sondern auf das globale THREE umleiten
const globalThree = {
  name: 'global-three',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'global-three' }));
    b.onLoad({ filter: /.*/, namespace: 'global-three' }, () => ({ contents: 'module.exports = window.THREE;', loader: 'js' }));
  },
};

await build({
  stdin: {
    contents: `
      import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
      import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
      import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
      window.THREE_ADDONS = { GLTFLoader, SkeletonUtils, MeshoptDecoder };
    `,
    resolveDir: here,
    loader: 'js',
  },
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  legalComments: 'none',
  banner: { js: '/* three.js r158 – GLTFLoader, SkeletonUtils (MIT-Lizenz, https://github.com/mrdoob/three.js) und MeshoptDecoder (MIT-Lizenz, https://github.com/zeux/meshoptimizer). Erzeugt von spiel/tools/build-vendor.mjs – nicht von Hand ändern. */' },
  plugins: [globalThree],
  outfile: out,
  logLevel: 'info',
});
