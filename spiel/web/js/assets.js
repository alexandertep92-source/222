'use strict';
// Arschhero – Laden der 3D-Modelle (KayKit-Figuren, CC0, Kay Lousberg).
//
// Die Modelle liegen als Base64-GLB in assets/*.js (erzeugt von spiel/tools/build-assets.mjs)
// und werden über <script>-Tags geladen – das klappt auch in der Android-App unter
// file:///android_asset/, wo fetch() auf .glb-Dateien nicht geht.
//
// Benutzung:
//   await Assets.load(['hero_knight', 'skel_minion'], (done, total) => …); // done/total nach Gewicht
//   const fig = Assets.instance('hero_knight');   // { root, mixer, actions, clips, bones, parts }
//   Assets.has('hero_knight')                      // true, wenn geladen und benutzbar
// Schlägt das Laden fehl, bleibt Assets.has() false und das Spiel nutzt die eingebauten
// Formen-Modelle aus models.js.

const Assets = {
  // Beim Start geladen (Ladebalken auf dem Startbildschirm)
  PRELOAD: ['hero_knight', 'hero_archer', 'hero_mage', 'hero_ninja', 'hero_dwarf', 'skel_minion', 'skel_warrior', 'skel_rogue', 'skel_mage', 'props_world'],
  gltf: {},        // Name -> { scene, animations }
  clips: {},       // Animationspaket -> { Clipname: AnimationClip }
  failed: {},      // Name -> Fehlertext
  pending: {},     // Name -> Promise
  loader: null,

  has(name) { return !!this.gltf[name]; },

  // Lädt die Pakete (samt der nötigen Animationspakete); löst nie mit Fehler aus.
  load(names, onProgress) {
    const anims = window.RUMMS_ASSET_ANIMS || {};
    const all = [];
    for (const n of names) { if (anims[n] && !all.includes(anims[n])) all.push(anims[n]); if (!all.includes(n)) all.push(n); }
    // Fortschritt nach ungefährer Dateigröße: Animationspakete sind etwa halb so groß wie eine Figur
    const weight = (n) => (n.startsWith('anim_') ? 0.5 : 1);
    let done = 0, total = 0;
    for (const n of all) total += weight(n);
    const tick = (n) => () => { done += weight(n); if (onProgress) onProgress(done, total); };
    return Promise.all(all.map((n) => { const t = tick(n); return this.loadOne(n).then(t, t); })).then(() => names.every((n) => this.has(n)));
  },

  loadOne(name) {
    if (this.gltf[name] || this.clips[name]) return Promise.resolve();
    if (this.pending[name]) return this.pending[name];
    const p = this.script(name)
      .then(() => {
        const store = window.RUMMS_ASSETS || {};
        const b64 = store[name];
        if (!b64) throw new Error('leer');
        delete store[name]; // Base64-Text freigeben
        return name.startsWith('anim_') ? { animations: this.animAuspacken(b64) } : this.parse(b64);
      })
      .then((gltf) => {
        if (name.startsWith('anim_')) {
          const map = {};
          for (const c of gltf.animations) map[c.name] = c;
          this.clips[name] = map;
        } else {
          gltf.scene.traverse((o) => {
            if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; }
          });
          this.gltf[name] = gltf;
        }
      })
      .catch((e) => { this.failed[name] = String(e && e.message || e); console.warn('Modell nicht geladen:', name, this.failed[name]); })
      .finally(() => { delete this.pending[name]; });
    this.pending[name] = p;
    return p;
  },

  script(name) {
    return new Promise((resolve, reject) => {
      if (window.RUMMS_ASSETS && window.RUMMS_ASSETS[name]) { resolve(); return; }
      const s = document.createElement('script');
      s.src = `assets/${name}.js`;
      s.async = true;
      s.onload = () => { s.remove(); resolve(); };
      s.onerror = () => { s.remove(); reject(new Error('Datei fehlt')); };
      document.head.appendChild(s);
    });
  },

  parse(b64) {
    const A = window.THREE_ADDONS;
    if (!A) return Promise.reject(new Error('three-addons fehlt'));
    if (!this.loader) {
      this.loader = new A.GLTFLoader();
      this.loader.setMeshoptDecoder(A.MeshoptDecoder);
    }
    return new Promise((resolve, reject) => this.loader.parse(this.bytes(b64).buffer, '', resolve, reject));
  },
  bytes(b64) {
    const bin = atob(b64), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    return buf;
  },

  // Animationspaket -> AnimationClips. Das Format erzeugt (und erklärt) tools/anim-packen.mjs: nur sichtbare Knochen,
  // nur nötige Schlüsselbilder, Drehungen mit 6 statt 16 Bytes.
  animAuspacken(b64) {
    const D = this.bytes(b64), dv = new DataView(D.buffer);
    let o = 4;
    const text = () => { const n = D[o++]; o += n; return String.fromCharCode(...D.subarray(o - n, o)); };
    if (String.fromCharCode(...D.subarray(0, 4)) !== 'ANI1') throw new Error('Animationspaket unbekannt');
    const namen = [], C = [];
    let bilder = 0;
    for (let n = D[o++]; n > 0; n--) namen.push(text());
    for (let n = D[o++]; n > 0; n--) {
      const L = { name: text(), dauer: dv.getFloat32(o, true), spuren: [] };
      o += 4;
      for (let k = D[o++]; k > 0; k--) { const z = dv.getUint16(o + 2, true); L.spuren.push([namen[D[o]], D[o + 1], z]); o += 4; bilder += z; }
      C.push(L);
    }
    let t = o, u = o + bilder, h = u + bilder * 3;
    return C.map((L) => new THREE.AnimationClip(L.name, L.dauer, L.spuren.map(([bone, lage, n]) => {
      const T = new Float32Array(n), V = new Float32Array(n * (lage ? 3 : 4)), z = [0, 0, 0], q = [0, 0, 0, 0];
      let bild = 0;
      for (let i = 0; i < n; i++) {
        T[i] = (bild += D[t++]) / 30;
        for (let k = 0; k < 3; k++) { const d = D[u++] | (D[h++] << 8); z[k] = ((z[k] + ((d >>> 1) ^ -(d & 1))) << 16) >> 16; }
        if (lage) { for (let k = 0; k < 3; k++) V[i * 3 + k] = z[k] / 8192; continue; }
        const m = (z[0] & 1) | ((z[1] & 1) << 1); // diese Zahl fehlt: Sie ist die größte und ergibt sich aus der Länge 1
        let s = 1, vor = 0;
        for (let k = 0, j = 0; k < 4; k++) if (k !== m) { const x = (z[j++] >> 1) / 23168.98; q[k] = x; s -= x * x; }
        q[m] = Math.sqrt(Math.max(0, s));
        if (i) for (let k = 0; k < 4; k++) vor += q[k] * V[i * 4 - 4 + k];
        for (let k = 0; k < 4; k++) V[i * 4 + k] = vor < 0 ? -q[k] : q[k];
      }
      return lage ? new THREE.VectorKeyframeTrack(bone + '.position', T, V) : new THREE.QuaternionKeyframeTrack(bone + '.quaternion', T, V);
    })));
  },

  // Animationen einer Figur (aus ihrem Animationspaket)
  clipsFor(name) {
    const anims = window.RUMMS_ASSET_ANIMS || {};
    return this.clips[anims[name]] || {};
  },

  // Eigenständige Kopie einer Figur mit eigenem Skelett und AnimationMixer.
  // parts: Meshes nach Namen (z. B. 'Knight_Helmet'), bones: Knochen nach Namen (z. B. 'head', 'handslot.r').
  instance(name) {
    const g = this.gltf[name];
    if (!g) return null;
    const root = window.THREE_ADDONS.SkeletonUtils.clone(g.scene);
    const parts = {}, bones = {};
    root.traverse((o) => {
      if (o.isBone) bones[o.name] = o;
      else if (o.isMesh) parts[o.name] = o;
    });
    const mixer = new THREE.AnimationMixer(root);
    const clips = this.clipsFor(name), actions = {};
    for (const k in clips) actions[k] = mixer.clipAction(clips[k]);
    return { root, mixer, actions, clips, bones, parts };
  },
};
