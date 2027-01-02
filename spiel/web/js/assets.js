'use strict';
// Arschhero – Laden der Bewegungen und Requisiten (KayKit, CC0, Kay Lousberg) und der Gegner einer Karte (formen_<karte>,
// eigene Modelle, siehe formen.js).
//
// Sie liegen als Base64 in assets/*.js (erzeugt von spiel/tools/build-assets.mjs) und werden über <script>-Tags geladen –
// das klappt auch in der Android-App unter file:///android_asset/, wo fetch() auf Dateien nicht geht.
//
//   await Assets.load(['anim_held', 'props_world'], (done, total) => …); // done/total nach Gewicht
//   Assets.has('props_world')       // true, wenn geladen und benutzbar
//   Assets.clips.anim_held.Idle     // Bewegung (AnimationClip)
// Schlägt das Laden fehl, bleibt Assets.has() false und das Spiel nutzt die einfachen Formen-Modelle aus models.js.

const Assets = {
  // Beim Start geladen (Ladebalken auf dem Startbildschirm)
  PRELOAD: ['anim_held', 'anim_skel', 'props_world', 'formen_kopf'],
  gltf: {},        // Name -> { scene, animations }
  clips: {},       // Animationspaket -> { Clipname: AnimationClip }
  failed: {},      // Name -> Fehlertext
  pending: {},     // Name -> Promise
  loader: null,

  has(name) { return !!(this.gltf[name] || this.clips[name] || (name.startsWith('formen_') && Formen.pakete[name])); },

  // Lädt die Pakete; löst nie mit Fehler aus. Fortschritt nach ungefährer Dateigröße
  load(names, onProgress) {
    const weight = (n) => (n.startsWith('anim_') ? 0.3 : 1), total = names.reduce((s, n) => s + weight(n), 0);
    let done = 0;
    return Promise.all(names.map((n) => { const t = () => { done += weight(n); if (onProgress) onProgress(done, total); }; return this.loadOne(n).then(t, t); })).then(() => names.every((n) => this.has(n)));
  },

  loadOne(name) {
    if (this.has(name)) return Promise.resolve();
    if (this.pending[name]) return this.pending[name];
    const p = this.script(name)
      .then(() => {
        const store = window.RUMMS_ASSETS || {};
        const b64 = store[name];
        if (!b64) throw new Error('leer');
        delete store[name]; // Base64-Text freigeben
        if (name.startsWith('formen_')) { Formen.pakete[name] = b64; return null; }
        return name.startsWith('anim_') ? { animations: this.animAuspacken(b64) } : this.parse(b64);
      })
      .then((gltf) => {
        if (!gltf) return;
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
  // Dasselbe in Stücken von 48 kB (für Strom, strom.js)
  * bytesNach(b64) {
    const n = b64.length, buf = new Uint8Array((n / 4) * 3 - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0));
    for (let i = 0, o = 0; i < n; i += 65536) {
      const bin = atob(b64.slice(i, i + 65536));
      for (let k = 0; k < bin.length; k++) buf[o++] = bin.charCodeAt(k);
      yield;
    }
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
};
