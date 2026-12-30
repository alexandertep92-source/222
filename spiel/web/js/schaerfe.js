'use strict';
// ---------- Hochrechnung (Super Resolution) ----------
// Die 3D-Welt wird etwas kleiner gezeichnet als das Bild auf der Anzeige und dann scharf vergrößert. Einfaches
// Strecken macht Kanten weich und treppig. Hier schaut sich jeder Bildpunkt seine zwölf Nachbarn an: Läuft dort
// eine Kante, werden die Nachbarn entlang der Kante gemittelt und quer dazu getrennt gehalten. Welches Gewicht
// welcher Nachbar bekommt, ist aus Bildpaaren des Spiels gelernt (klein gezeichnet gegen vierfach fein gezeichnet,
// tools/schaerfe.py) und steht in einer kleinen Tabelle: Stärke, Eindeutigkeit und Winkel der Kante, Lage im Raster.
// Flächen ohne Kante (fünf von sechs Bildpunkten) nehmen den kurzen Weg mit vier Nachbarn.
// Nur Mittel und Hoch, und nur, wenn die Anzeige feiner ist als das gezeichnete Bild.
const Schaerfe = {
  an: false, ziel: 1, rt: null, w: 0, h: 0,
  // Vor dem Renderer: Mit Hochrechnung braucht die Zeichenfläche selbst keine Kantenglättung
  waehlen() {
    const q = QUALITY[Settings.quality], dpr = window.devicePixelRatio || 1;
    this.an = GFX.hq && typeof SCHARF_KERN !== 'undefined' && typeof WebGL2RenderingContext !== 'undefined' && Math.min(dpr, q.scharf || 0) > q.pixelRatio * 1.1;
    this.ziel = this.an ? Math.min(dpr, q.scharf) : 0;
    return this.an;
  },
  aufbau(renderer) {
    if (!this.an) return;
    if (!renderer.capabilities.isWebGL2) { this.an = false; return; }
    const s = atob(SCHARF_KERN), d = new Uint8Array(s.length);
    for (let i = 0; i < d.length; i++) d[i] = s.charCodeAt(i);
    const t = this.tafel = new THREE.DataTexture(d, 48, d.length / 192, THREE.RGBAFormat);
    t.needsUpdate = true;
    // Auf Mittel landet das Bild gleich fertig (Filmkurve, sRGB) im Zwischenbild, wie sonst auf der Zeichenfläche;
    // auf Hoch schreibt Post.comp hinein, dort sind die Kanten schon geglättet
    const rt = this.rt = new THREE.WebGLRenderTarget(4, 4, { samples: GFX.bloom ? 0 : 4, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace, depthBuffer: !GFX.bloom });
    rt.isXRRenderTarget = true;
    if (!GFX.bloom) this.tiefeSparen(renderer.getContext());
    this.m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tex: { value: rt.texture }, tafel: { value: t }, uGr: { value: new THREE.Vector2(4, 4) }, uKante: { value: 0.05 }, uLut: Farbton.uLut },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: Farbton.inSchaerfe ? FARBTON_GLSL + SCHARF_BILD.replace('vec4(aus, 1.0)', 'vec4(farbton(aus), 1.0)') : SCHARF_BILD,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m);
    this.quad.frustumCulled = false;
    this.szene = new THREE.Scene(); this.szene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  },
  // Die Tiefe des geglätteten Bilds braucht nach dem Zeichnen niemand mehr: Handys müssen sie dann nicht in den Speicher schreiben
  tiefeSparen(gl) {
    const alt = gl.blitFramebuffer, weg = [gl.DEPTH_ATTACHMENT];
    gl.blitFramebuffer = function (...a) { if (!(a[8] & gl.DEPTH_BUFFER_BIT)) gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, weg); return alt.apply(gl, a); };
  },
  groesse(w, h, pr, vergroessern) {
    if (!this.an) return;
    this.w = Math.max(4, Math.floor(w * pr)); this.h = Math.max(4, Math.floor(h * pr));
    this.rt.setSize(this.w, this.h); this.m.uniforms.uGr.value.set(this.w, this.h);
    this.m.uniforms.uKante.value = vergroessern ? 0.05 : 9; // gleich groß (Retro-Pixel-Look): unverändert durchreichen
  },
  zeichnen() { const r = W.renderer; r.setRenderTarget(null); r.render(this.szene, this.cam); },
};
const SCHARF_BILD = `
  uniform sampler2D tex; uniform sampler2D tafel; uniform vec2 uGr; uniform float uKante; varying vec2 vUv;
  #define P(x, y) textureLodOffset(tex, m, 0.0, ivec2(x, y)).rgb
  float hell(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  void main() {
    vec2 p = vUv * uGr - 0.5, f = fract(p), m = (floor(p) + 0.5) / uGr;
    vec3 c = P(0, 0), d = P(1, 0), g = P(0, 1), h = P(1, 1);
    vec4 b = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec3 aus = c * b.x + d * b.y + g * b.z + h * b.w;
    float lc = hell(c), ld = hell(d), lg = hell(g), lh = hell(h);
    if (max(max(lc, ld), max(lg, lh)) - min(min(lc, ld), min(lg, lh)) > uKante) {
      vec3 n0 = P(0, -1), n1 = P(1, -1), w0 = P(-1, 0), e0 = P(2, 0), w1 = P(-1, 1), e1 = P(2, 1), s0 = P(0, 2), s1 = P(1, 2);
      // Struktur: Wechsel nach rechts und nach unten an den vier mittleren Punkten, gewichtet nach Nähe
      vec4 gx = vec4(ld - hell(w0), hell(e0) - lc, lh - hell(w1), hell(e1) - lg);
      vec4 gy = vec4(lg - hell(n0), lh - hell(n1), hell(s0) - lc, hell(s1) - ld);
      float xx = dot(b, gx * gx), yy = dot(b, gy * gy), xy = dot(b, gx * gy);
      float D = sqrt((xx - yy) * (xx - yy) + 4.0 * xy * xy), s = sqrt((xx + yy + D) * 0.5);
      if (s > 0.05) {
        float art = step(0.1, s) + step(0.2, s) + step(0.36, s);
        float a = min(floor((atan(2.0 * xy, xx - yy) * 0.15915494 + 0.5) * 16.0), 15.0);
        ivec2 z = ivec2(floor(f.x * 4.0) + 4.0 * floor(f.y * 4.0), (art * 2.0 + step(0.8 * (xx + yy), D)) * 16.0 + a);
        vec4 k0 = texelFetch(tafel, ivec2(z.x * 3, z.y), 0), k1 = texelFetch(tafel, ivec2(z.x * 3 + 1, z.y), 0), k2 = texelFetch(tafel, ivec2(z.x * 3 + 2, z.y), 0);
        k0 = k0 * 2.55 - 1.28; k1 = k1 * 2.55 - 1.28; k2 = k2 * 2.55 - 1.28;
        float rest = (dot(k0, vec4(1.0)) + dot(k1, vec4(1.0)) + dot(k2, vec4(1.0))) * 0.25; // Rundung der Tabelle: Summe bleibt 0
        aus += n0 * k0.x + n1 * k0.y + w0 * k0.z + c * (k0.w - rest) + d * (k1.x - rest) + e0 * k1.y + w1 * k1.z + g * (k1.w - rest) + h * (k2.x - rest) + e1 * k2.y + s0 * k2.z + s1 * k2.w;
        aus = clamp(aus, min(min(c, d), min(g, h)), max(max(c, d), max(g, h))); // kein Überschwingen
      }
    }
    gl_FragColor = vec4(aus, 1.0);
  }`;
