'use strict';
// Arschhero – Luft und Bild: Bodennebel mit Höhe und Sonnenschein, Lichtstrahlen, Leuchten (Bloom) und die
// Abstimmung des ACES-Bildes. Läuft nur auf Mittel und Hoch und nur mit WebGL2; auf Niedrig bleibt alles beim Alten.
//
//   Dunst     Nebel, der in den Senken liegt, in Schwaden zieht und zur Sonne hin leuchtet (Mittel und Hoch)
//   Strahlen  Lichtstrahlen im Dunst: Die Schatten der Bäume und Wolken schneiden durch die Luft (nur Hoch)
//   Schacht   Lichtbahnen durch die Baumkronen, vorgetäuscht mit weichen Flächen (Mittel und Hoch)
//   Leuchten  Bloom aus fünf Stufen: Was selbst leuchtet, bekommt einen weichen Schein (nur Hoch)
//   Bildton   ACES-Filmkurve (Belichtung je Karte) mit Kontrast, Sättigung und Wärme je Karte (Mittel und Hoch)
//
// Es entstehen keine Programme während einer Runde: Alles Schaltbare sind Uniforms oder ganze Durchläufe.

// ---------- Dunst ----------
// three.js kennt nur Nebel nach Entfernung. Hier kommt die Höhe dazu: Die Dichte fällt nach oben exponentiell ab;
// das Wegstück Kamera → Ecke lässt sich dafür geschlossen ausrechnen (kein Abtasten nötig). Gerechnet wird je Ecke,
// das kostet auch auf dem Handy fast nichts. Alle Materialien mit Nebel machen mit, auch die eigenen Shader.
// uDunst: [0] Grundhöhe, Abfall nach oben (1/m), Dichte am Grund (1/m), höchster Anteil
//         [1] Schwaden: Maßstab (1/m), Stärke, Versatz x/z · [2] Richtung zur Sonne, Stärke des Sonnenscheins
//         [3] Farbe des Dunsts zur Sonne hin, Bündelung · [4] Wasserhöhe, Zeit, Dunsthöhe am Himmel
//         [5] Kontrast, Sättigung, –, wie stark ein Schein den Untergrund abdeckt · [6], [7] Farbstich Schatten/Lichter
const Dunst = {
  an: false,
  w: new Float32Array(32),
  farbe: new THREE.Color(), sonne: new THREE.Color(),
  // Aus setupRenderer, vor dem ersten Material. Passt ein Anker nicht (andere Fassung von three.js), bleibt es beim
  // einfachen Nebel.
  aufbau(renderer) {
    const C = THREE.ShaderChunk;
    if (!GFX.hq || !renderer.capabilities.isWebGL2) return;
    const a = 'varying float vFogDepth;', b = 'vFogDepth = - mvPosition.z;', c = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
    if (!C.fog_pars_vertex.includes(a) || !C.fog_pars_fragment.includes(a) || !C.fog_vertex.includes(b) || !C.fog_fragment.includes(c)) return;
    C.fog_pars_vertex = C.fog_pars_vertex.replace(a, a + '\n  varying vec2 vDunst;\n  uniform vec4 uDunst[ 8 ];' + DUNST_KERN);
    C.fog_vertex = C.fog_vertex.replace(b, b + '\n  vDunst = dunst( mvPosition.xyz * mat3( viewMatrix ) );');
    C.fog_pars_fragment = C.fog_pars_fragment.replace(a, a + '\n  varying vec2 vDunst;\n  uniform vec4 uDunst[ 8 ];' + (GFX.bloom ? '' : BILDTON_MITTEL));
    C.fog_fragment = C.fog_fragment.replace(c, `fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - vDunst.x );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, uDunst[ 3 ].rgb, vDunst.y ), fogFactor );
      ${GFX.bloom ? '' : 'gl_FragColor.rgb = bildton( gl_FragColor.rgb );'}
      ${GFX.bloom ? `#ifdef OPAQUE
        gl_FragColor.a += fogFactor; // so viel Nebel liegt davor: den dunkelt die Umgebungsverdeckung nicht ab (Post.comp)
      #endif` : ''}`);
    // Feld statt Vektoren: Uniform-Listen werden je Material kopiert, Felder aber geteilt – ein Satz Werte für alle
    THREE.UniformsLib.fog.uDunst = { value: this.w };
    for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogNear) u.uDunst = { value: this.w }; }
    this.an = true;
  },
  // Aus applyLook: Werte der Karte (MAP_LOOKS.*.haze)
  karte(L) {
    if (!this.an) return;
    const h = L.haze, w = this.w, d = GFX.sunDir;
    // Auf Hoch wird der Nebel vor der Filmkurve gemischt: Dieselbe Menge sieht dort dichter aus, darum weniger
    const k = GFX.bloom ? 0.62 : 1;
    w[0] = CONFIG.WATER_LEVEL; w[1] = h.fall; w[2] = h.density * k; w[3] = h.max * (GFX.bloom ? 0.85 : 1);
    w[4] = h.scale; w[5] = h.patch;
    w[8] = d.x; w[9] = d.y; w[10] = d.z; w[11] = h.sun[3];
    if (L.sky.moon) { const m = L.sky.moon, l = Math.hypot(m[0], m[1], m[2]); w[8] = m[0] / l; w[9] = m[1] / l; w[10] = m[2] / l; }
    // Auf Mittel kommt der Nebel erst nach Filmkurve und Farbraum dazu (three.js rechnet seine Farbe dafür um)
    this.sonne.setRGB(h.sun[0], h.sun[1], h.sun[2]);
    if (!GFX.bloom) this.sonne.convertLinearToSRGB();
    w[12] = this.sonne.r; w[13] = this.sonne.g; w[14] = this.sonne.b; w[15] = h.focus;
    w[16] = CONFIG.WATER_LEVEL; w[18] = h.horizon;
    const g = L.grade; w[20] = g.contrast; w[21] = g.sat; w[23] = L.bloom.cover;
    for (let i = 0; i < 3; i++) { w[24 + i] = g.low[i]; w[28 + i] = g.high[i]; }
    this.zug = h.wind;
  },
  zug: 0,
  // Je Bild: Schwaden ziehen langsam über das Land
  jeBild(t) {
    if (!this.an) return;
    const w = this.w;
    w[6] = t * this.zug * 0.8; w[7] = t * this.zug * -0.45; w[17] = t;
  },
};
// r: Strahl von der Kamera zur Ecke (Weltrichtung, m) → Anteil des Dunsts, Sonnenschein darin
const DUNST_KERN = `
  float dunstWeg( float a, float b, float l ) { // Dichte entlang eines Wegs der Länge l von Höhe a nach b
    float d = uDunst[ 0 ].y * ( b - a );
    float f = abs( d ) < 0.02 ? 1.0 - d * 0.5 : ( 1.0 - exp( - d ) ) / d;
    return uDunst[ 0 ].z * l * exp( - uDunst[ 0 ].y * max( a - uDunst[ 0 ].x, 0.0 ) ) * f;
  }
  float dunstSonne( vec3 dir ) { return pow( max( dot( dir, uDunst[ 2 ].xyz ), 0.0 ), uDunst[ 3 ].w ) * uDunst[ 2 ].w; }
  vec2 dunst( vec3 r ) {
    float l = max( length( r ), 0.001 ), a = cameraPosition.y, b = a + r.y, wl = uDunst[ 4 ].x, t;
    // Spiegelbild der Seen: Die Kamera steht unter der Wasserfläche – ihr Weg dorthin wird nach oben geklappt
    if ( a < wl ) {
      a = 2.0 * wl - a; b = max( b, wl );
      float k = l / max( a + b - 2.0 * wl, 0.01 );
      t = dunstWeg( wl, a, ( a - wl ) * k ) + dunstWeg( wl, b, ( b - wl ) * k );
    } else t = b > a ? dunstWeg( a, b, l ) : dunstWeg( b, a, l );
    // Schwaden: zwei sanft verbogene Wellen, am Ziel und auf halbem Weg
    vec2 p = ( cameraPosition.xz + r.xz ) * uDunst[ 1 ].x + uDunst[ 1 ].zw, q = p - r.xz * uDunst[ 1 ].x * 0.45;
    float n = sin( p.x + 1.7 * sin( p.y * 0.71 + 0.8 ) ) * sin( p.y * 0.93 + 1.3 * sin( p.x * 0.57 ) );
    n = n * 0.6 + 0.4 * sin( q.x * 1.31 + 1.1 * sin( q.y * 0.83 ) ) * sin( q.y * 1.17 + 0.6 );
    t *= 1.0 + uDunst[ 1 ].y * n;
    return vec2( min( 1.0 - exp( - t ), uDunst[ 0 ].w ), dunstSonne( r / l ) );
  }
`;

// ---------- Strahlen: Sonnenlicht im Dunst (nur Hoch) ----------
// Volumetrisches Licht: In Viertelauflösung wandert je Bildpunkt ein Strahl von der Kamera bis zum ersten Ding im
// Bild und fragt unterwegs die Schattenkarte der Sonne, die Wolken und die Schwaden ab. Wo die Luft im Licht liegt,
// leuchtet sie, hinter Bäumen, Ruinen und Wolken bleibt sie dunkel – so entstehen sichtbare Lichtbahnen. Der Start
// jedes Strahls ist verrauscht, danach wird zweimal tiefenbewusst geglättet und beim Zusammensetzen (Post.comp)
// tiefenbewusst hochgerechnet, damit Figuren scharfe Ränder behalten.
const Strahlen = {
  an: false, aus: false, rtA: null, rtB: null, m: null, glatt: null,
  uP: { value: new THREE.Vector4() }, uZ: { value: new THREE.Vector4() }, uKam: { value: new THREE.Matrix4() },
  uStrahl: { value: new THREE.Vector4(0.02, 0.12, 48, 0) }, // Dichte (1/m), Abfall nach oben (1/m), Reichweite (m), Höhe des Bodens am Helden
  uZug: { value: new THREE.Vector4() },                     // Schwaden: Versatz x/z, Streuung zur Sonne hin, Grundhelligkeit
  uLicht: { value: new THREE.Vector4(1, 1, 1, 0) },         // Farbe der Strahlen, w: Stärke (0 = aus)
  tStrahl: { value: null }, uMass: { value: new THREE.Vector4(1, 1, 1, 1) },
  tTiefe: { value: null },
  boden: 0, kraft: 0,
  werte() { return this.an ? { tStrahl: this.tStrahl, uStrahlMass: this.uMass, uStrahlLicht: this.uLicht } : {}; }, // für Post.comp
  aufbau(vs) {
    if (!Sonne.an) return;
    this.an = true;
    const o = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.rtA = new THREE.WebGLRenderTarget(4, 4, o);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, o);
    this.m = new THREE.ShaderMaterial({
      uniforms: Object.assign({ tTiefe: this.tTiefe, uP: this.uP, uZ: this.uZ, uKam: this.uKam, uStrahl: this.uStrahl, uZug: this.uZug, uDunst: { value: Dunst.w } }, Sonne.werte(true)),
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform highp sampler2D tTiefe; uniform vec4 uP; uniform vec4 uZ; uniform mat4 uKam; uniform vec4 uStrahl; uniform vec4 uZug;
        uniform mat4 uSonneM; uniform vec4 uDunst[8]; varying vec2 vUv;
        ${SONNE_WOLKEN}
        ${SONNE_KERN}
        const int N = 16;
        void main(){
          float z = uZ.x / (uZ.y - textureLod(tTiefe, vUv, 0.0).x);
          vec3 r = mat3(uKam) * vec3((vUv * 2.0 - 1.0 + uP.zw) * uP.xy, -1.0), o = uKam[3].xyz;
          float l = length(r), a = 0.0, b = min(z * l, uStrahl.z);
          r /= l;
          // nur durch die Luftschicht, in der überhaupt Dunst liegt
          float oben = uStrahl.w + 16.0;
          if (r.y < -0.01) a = max(a, (oben - o.y) / r.y); else if (r.y > 0.01) b = min(b, max((oben - o.y) / r.y, 0.0));
          float ds = max(b - a, 0.0) / float(N), hell = 0.0, voll = 0.0, tr = 1.0;
          float t = a + ds * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          // Ort in der Schattenkarte ändert sich entlang des Strahls gleichmäßig: einmal rechnen, dann nur addieren
          vec3 s = (uSonneM * vec4(o + r * t, 1.0)).xyz, si = (uSonneM * vec4(r, 0.0)).xyz * ds;
          for (int i = 0; i < N; i++) {
            vec3 p = o + r * t;
            float n = textureLod(uWolkeTex, p.xz * 0.043 + uZug.xy + p.y * 0.021, 0.0).r;
            float d = tr * uStrahl.x * ds * exp(-uStrahl.y * max(p.y - uStrahl.w, 0.0));
            float rand = sonneRand(s.xy), h = 1.0;
            if (rand < 1.0 && s.z < 1.0) h = mix(sonneAb(s.xy, s.z), 1.0, rand);
            hell += d * h * wolkenLicht(s.xy) * (0.4 + 1.2 * n); voll += d;
            tr = max(tr - d, 0.0);
            t += ds; s += si;
          }
          // zur Sonne hin streut der Dunst am stärksten
          float mu = max(dot(r, uDunst[2].xyz), 0.0);
          gl_FragColor = vec4(vec2(hell, voll) * (uZug.w + uZug.z * mu * mu * mu), min(z, 1000.0), 1.0);
        }`,
    });
    this.glatt = new THREE.ShaderMaterial({
      uniforms: { tex: { value: null }, uRicht: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tex; uniform vec2 uRicht; varying vec2 vUv;
        void main(){
          vec4 m = textureLod(tex, vUv, 0.0);
          float g = 0.24, tol = 1.0 / (0.6 + m.z * 0.08);
          vec2 s = m.xy * 0.24;
          for (int i = 1; i < 4; i++) {
            float w = i == 1 ? 0.2 : i == 2 ? 0.12 : 0.06;
            vec4 a = textureLod(tex, vUv + uRicht * float(i), 0.0), b = textureLod(tex, vUv - uRicht * float(i), 0.0);
            float wa = w * max(0.0, 1.0 - abs(a.z - m.z) * tol), wb = w * max(0.0, 1.0 - abs(b.z - m.z) * tol);
            s += a.xy * wa + b.xy * wb; g += wa + wb;
          }
          gl_FragColor = vec4(s / g, m.z, 1.0);
        }`,
    });
    this.tStrahl.value = this.rtA.texture;
  },
  groesse(w, h) {
    if (!this.an) return;
    const a = Math.max(4, w >> 2), b = Math.max(4, h >> 2);
    this.rtA.setSize(a, b); this.rtB.setSize(a, b);
    this.uMass.value.set(a, b, 1 / a, 1 / b);
  },
  karte(L) {
    if (!this.an) return;
    const r = L.rays, l = this.uLicht.value;
    this.kraft = r.power; l.set(r.color[0], r.color[1], r.color[2], r.power);
    this.uStrahl.value.set(r.density, r.fall, 52, 0);
    this.uZug.value.z = r.sun; this.uZug.value.w = r.base;
    this.boden = 1e9;
  },
  // Aus Post.render, nach dem Bild
  jeBild(cam, tiefe) {
    if (!this.an) return;
    this.uLicht.value.w = this.aus ? 0 : this.kraft;
    if (this.aus || !this.kraft) return;
    const P = cam.projectionMatrix.elements, f = GFX.focusUniform.value, z = this.uZug.value, t = GFX.time;
    // Die Dunstschicht liegt auf dem Boden rund um den Helden und zieht weich mit (kein Sprung an Kanten)
    this.boden = Math.abs(f.y - this.boden) > 20 ? f.y : this.boden + (f.y - this.boden) * 0.04;
    this.uStrahl.value.w = this.boden;
    z.x = t * 0.011 % 1; z.y = -t * 0.006 % 1;
    this.uP.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    this.uZ.value.set(-P[14] / 2, (1 - P[10]) / 2, 0, 0);
    this.uKam.value.copy(cam.matrixWorld);
    this.tTiefe.value = tiefe;
    Post.pass(this.m, this.rtA);
    const g = this.glatt.uniforms, m = this.uMass.value;
    g.tex.value = this.rtA.texture; g.uRicht.value.set(m.z, 0); Post.pass(this.glatt, this.rtB);
    g.tex.value = this.rtB.texture; g.uRicht.value.set(0, m.w); Post.pass(this.glatt, this.rtA);
  },
};
// Für Post.comp: Wert zwischen den vier nächsten Punkten des kleinen Bilds, gewichtet nach Entfernung
const STRAHLEN_MISCHEN = `
  uniform sampler2D tStrahl; uniform vec4 uStrahlMass; uniform vec4 uStrahlLicht;
  // c: Bildfarbe, z: Entfernung (m). Gezeigt wird der Unterschied zu gleichmäßig beleuchteter Luft: Lichtbahnen
  // hellen auf, Schattenbahnen dunkeln ab – das Bild behält seine Farben und seinen Kontrast
  vec3 strahlen(vec3 c, vec2 uv, float z) {
    vec2 q = uv * uStrahlMass.xy - 0.5, b = floor(q), f = q - b;
    ivec2 e = ivec2(uStrahlMass.xy) - 1, i = clamp(ivec2(b), ivec2(0), e), j = clamp(ivec2(b) + 1, ivec2(0), e);
    vec3 v0 = texelFetch(tStrahl, i, 0).xyz, v1 = texelFetch(tStrahl, ivec2(j.x, i.y), 0).xyz;
    vec3 v2 = texelFetch(tStrahl, ivec2(i.x, j.y), 0).xyz, v3 = texelFetch(tStrahl, j, 0).xyz;
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 dz = abs(vec4(v0.z, v1.z, v2.z, v3.z) - z);
    w = (w + 0.01) * max(vec4(0.002), 1.0 - dz / (0.4 + z * 0.06));
    vec2 s = (v0.xy * w.x + v1.xy * w.y + v2.xy * w.z + v3.xy * w.w) / (w.x + w.y + w.z + w.w);
    float d = (s.x - 0.84 * s.y) * uStrahlLicht.w;
    return d > 0.0 ? c + uStrahlLicht.rgb * d : c * (1.0 - min(-d * 0.7, 0.45));
  }
`;

// ---------- Schacht: vorgetäuschte Lichtbahnen (Fake Volumetric Lighting, Mittel und Hoch) ----------
// Neben den Kronen der Bäume und an Säulen fällt Licht in schrägen Bahnen auf den Boden, in der Ferne auch durch
// Lücken in den Wolken. Jede Bahn ist eine einzige weiche Fläche, die entlang der Sonne liegt und sich um diese Achse
// zur Kamera dreht – fast geschenkt im Vergleich zu den echten Strahlen oben, die es nur auf Hoch gibt. Zieht eine
// Wolke darüber, geht die Bahn aus; dicht vor der Kamera verblasst sie, damit sie nie das Spielfeld verschleiert.
const Schacht = {
  mesh: null, m: null, aus: false, sonne: new THREE.Vector3(0, 1, 0),
  uFarbe: { value: new THREE.Vector4(1, 1, 1, 0) }, // Farbe, Stärke
  karte(L) {
    const r = L.rays, c = _schachtF.setRGB(r.color[0], r.color[1], r.color[2]);
    if (!GFX.bloom) c.convertLinearToSRGB(); // auf Mittel wird erst nach der Filmkurve gemischt
    this.uFarbe.value.set(c.r, c.g, c.b, r.fake * (GFX.bloom ? 1.5 : 1));
    this.sonne.fromArray(L.sun.dir).normalize();
  },
  material() {
    return this.m || (this.m = new THREE.ShaderMaterial(Object.assign({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: Object.assign({}, THREE.UniformsLib.fog, Sonne.werte(true), { uFarbe: this.uFarbe, uAchse: { value: this.sonne }, uTime: GFX.timeUniform }),
      vertexShader: `attribute vec4 aFuss; attribute vec4 aBahn; uniform vec4 uFarbe; uniform vec3 uAchse; uniform mat4 uSonneM;
        varying vec3 vB; varying float vA;
        #include <fog_pars_vertex>
        ${SONNE_WOLKEN}
        void main(){
          // aFuss: Fußpunkt, Breite · aBahn: Länge, Zufall, Stärke, fern (1: Bahn durch die Wolken)
          vec3 k = cameraPosition - aFuss.xyz, q = k - uAchse * clamp(dot(k, uAchse), 0.0, aBahn.x);
          float d = length(q), fern = aBahn.w;
          vA = aBahn.z * uFarbe.w * smoothstep(mix(4.0, 26.0, fern), mix(10.0, 48.0, fern), d) * (1.0 - smoothstep(mix(40.0, 100.0, fern), mix(62.0, 150.0, fern), d));
          vA *= smoothstep(0.45, 0.95, wolkenLicht((uSonneM * vec4(aFuss.xyz, 1.0)).xy));
          vec3 r = normalize(k);
          vA *= 0.75 + 0.7 * pow(max(-dot(r, uAchse), 0.0), 2.0);
          vB = vec3(uv.x * 2.0 - 1.0, uv.y, aBahn.y);
          vec3 p = aFuss.xyz + uAchse * (aBahn.x * uv.y) + normalize(cross(uAchse, r)) * (vB.x * aFuss.w * (1.0 - 0.25 * uv.y));
          vec4 mvPosition = viewMatrix * vec4(p, 1.0);
          gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec4 uFarbe; uniform float uTime; varying vec3 vB; varying float vA;
        #include <fog_pars_fragment>
        void main(){
          float s = 1.0 - vB.x * vB.x, x = vB.x * 5.0 + vB.z * 40.0;
          s *= s * (0.62 + 0.38 * sin(x + uTime * 0.31) * sin(x * 2.3 - uTime * 0.23)); // Schlieren ziehen quer durch die Bahn
          s *= smoothstep(0.0, 0.25, vB.y) * (1.0 - smoothstep(0.5, 1.0, vB.y));
          gl_FragColor = vec4(uFarbe.rgb, s * vA);
          ${SCHEIN_ENDE}
        }`,
    }, SCHEIN_MISCHUNG)));
  },
  // Aus finalizeDeco: Bahnen an die Bäume und Säulen der Karte hängen (ohne den Zufall des Spiels)
  bauen() {
    if (!Dunst.an || !Sonne.an) return;
    const F = [], B = [], S = this.sonne, qx = -S.z / Math.hypot(S.x, S.z), qz = S.x / Math.hypot(S.x, S.z);
    const zz = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
    const bahn = (x, y, z, breite, ueber, zufall, kraft, fern) => { // durch den Punkt (x, y, z), bis zum Boden hinunter
      let t = (y - groundHeight(x, z)) / S.y;
      for (let i = 0; i < 3; i++) t = (y - groundHeight(x - S.x * t, z - S.z * t)) / S.y;
      if (!(t > 1) || t > 80) return;
      F.push(x - S.x * t, y - S.y * t, z - S.z * t, breite); B.push(t + ueber, zufall, kraft, fern);
    };
    for (const t of Deco.types) {
      if (!t.shadow) continue;
      const bb = t.geo.boundingBox, rad = Math.max(bb.max.x, bb.max.z);
      for (const it of t.items) {
        const h = bb.max.y * it.sy, z0 = zz(it.x, it.z);
        if (h < 3 || z0 > 0.62 || F.length > 2800) continue;
        for (let i = 0; i < 2; i++) {
          const a = zz(it.x + i * 3.1, it.z - 7), b = zz(it.z, it.x + i * 5.7), o = (i ? -1 : 1) * rad * it.sx * (0.55 + 0.7 * a);
          if (i && a > 0.6) continue;
          bahn(it.x + qx * o, it.y + h * (0.55 + 0.3 * b), it.z + qz * o, 0.6 + 1.0 * b, 5 + 4 * a, a, 0.65 + 0.35 * b, 0);
        }
      }
    }
    // große Bahnen durch die Wolken, rundum verteilt
    for (let i = 0; i < 16; i++) {
      const w = (i + zz(i, 3) * 0.8) / 16 * TAU, d = 34 + 58 * zz(i, 9), x = Math.cos(w) * d, z = Math.sin(w) * d;
      bahn(x, groundHeight(x, z) + 26, z, 3 + 4 * zz(i, 5), 12, zz(i, 1), 0.4 + 0.3 * zz(i, 2), 1);
    }
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    g.deleteAttribute('normal');
    g.setAttribute('aFuss', new THREE.InstancedBufferAttribute(new Float32Array(F), 4));
    g.setAttribute('aBahn', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
    g.instanceCount = F.length / 4;
    const m = this.mesh = new THREE.Mesh(g, this.material());
    m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 6; m.visible = !this.aus;
    W.scene.add(m);
  },
  weg() { if (this.mesh) { W.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; } },
  schalten(aus) { if (!this.mesh || this.aus === aus) return false; this.aus = aus; this.mesh.visible = !aus; return true; },
};
const _schachtF = new THREE.Color();

// ---------- Leuchten: Bloom aus fünf Stufen (nur Hoch) ----------
// Was heller als Weiß ist – Kristalle, Augen, Feuer, Magie, Mond und Sonne –, strahlt weich in die Umgebung. Das Bild
// wird fünfmal halbiert und beim Hochrechnen wieder aufaddiert: enger Kern und sehr weiter, ruhiger Schein für weniger
// Rechenarbeit als eine einzige breite Unschärfe. Ab welcher Helligkeit es leuchtet, steht je Karte in MAP_LOOKS.bloom.
const Leuchten = {
  STUFEN: 5, ab: [], auf: [], hell: null, runter: null, hoch: null,
  uHell: { value: new THREE.Vector3(1.1, 0.5, 0.5) }, // Schwelle, weicher Übergang, Stärke
  aufbau(vs, type) {
    const o = { type, depthBuffer: false };
    for (let i = 0; i < this.STUFEN; i++) {
      this.ab.push(new THREE.WebGLRenderTarget(4, 4, o));
      if (i < this.STUFEN - 1) this.auf.push(new THREE.WebGLRenderTarget(4, 4, o));
    }
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader });
    // 1. Schritt: 4 × 4 Bildpunkte zu einem; einzelne sehr helle Punkte zählen weniger (sonst flackert es)
    this.hell = mat({ tex: { value: null }, uPx: { value: new THREE.Vector2() }, uHell: this.uHell }, `uniform sampler2D tex; uniform vec2 uPx; uniform vec3 uHell; varying vec2 vUv;
        vec4 hol(vec2 d) {
          vec3 c = min(texture2D(tex, vUv + d * uPx).rgb, vec3(24.0));
          float l = max(max(c.r, c.g), c.b), k = clamp(l - uHell.x + uHell.y, 0.0, 2.0 * uHell.y);
          c *= max(k * k / (4.0 * uHell.y + 0.0001), l - uHell.x) / max(l, 0.0001);
          return vec4(c, 1.0) / (1.0 + max(max(c.r, c.g), c.b));
        }
        void main(){ vec4 s = hol(vec2(-1.0)) + hol(vec2(1.0, -1.0)) + hol(vec2(-1.0, 1.0)) + hol(vec2(1.0)); gl_FragColor = vec4(s.rgb / s.a, 1.0); }`);
    this.runter = mat({ tex: { value: null }, uPx: { value: new THREE.Vector2() } }, `uniform sampler2D tex; uniform vec2 uPx; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tex, vUv).rgb * 4.0;
          c += texture2D(tex, vUv + uPx).rgb + texture2D(tex, vUv - uPx).rgb + texture2D(tex, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tex, vUv + vec2(-uPx.x, uPx.y)).rgb;
          gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.hoch = mat({ tex: { value: null }, tex2: { value: null }, uPx: { value: new THREE.Vector2() }, uAnteil: { value: new THREE.Vector2(1, 1) } }, `uniform sampler2D tex; uniform sampler2D tex2; uniform vec2 uPx; uniform vec2 uAnteil; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tex, vUv + vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tex, vUv - vec2(uPx.x * 2.0, 0.0)).rgb + texture2D(tex, vUv + vec2(0.0, uPx.y * 2.0)).rgb + texture2D(tex, vUv - vec2(0.0, uPx.y * 2.0)).rgb;
          c += 2.0 * (texture2D(tex, vUv + uPx).rgb + texture2D(tex, vUv - uPx).rgb + texture2D(tex, vUv + vec2(uPx.x, -uPx.y)).rgb + texture2D(tex, vUv + vec2(-uPx.x, uPx.y)).rgb);
          gl_FragColor = vec4(texture2D(tex2, vUv).rgb * uAnteil.x + c / 12.0 * uAnteil.y, 1.0); }`);
  },
  groesse(w, h) {
    this.w = w; this.h = h;
    for (let i = 0; i < this.ab.length; i++) {
      const a = Math.max(2, w >> (i + 2)), b = Math.max(2, h >> (i + 2));
      this.ab[i].setSize(a, b); if (this.auf[i]) this.auf[i].setSize(a, b);
    }
  },
  karte(L) { const b = L.bloom; this.uHell.value.set(b.from, b.knee, b.power); },
  // Liefert die Textur mit dem fertigen Schein
  jeBild(bild) {
    const A = this.ab, H = this.auf, n = A.length;
    let u = this.hell.uniforms;
    u.tex.value = bild; u.uPx.value.set(1 / this.w, 1 / this.h);
    Post.pass(this.hell, A[0]);
    u = this.runter.uniforms;
    for (let i = 1; i < n; i++) { u.tex.value = A[i - 1].texture; u.uPx.value.set(1 / A[i - 1].width, 1 / A[i - 1].height); Post.pass(this.runter, A[i]); }
    u = this.hoch.uniforms;
    for (let i = n - 2; i >= 0; i--) {
      const q = i === n - 2 ? A[i + 1] : H[i + 1];
      u.tex.value = q.texture; u.tex2.value = A[i].texture; u.uPx.value.set(0.5 / q.width, 0.5 / q.height);
      u.uAnteil.value.set(0.42, 0.72);
      Post.pass(this.hoch, H[i]);
    }
    return H[0].texture;
  },
};

// ---------- Bildton: ACES und Farbstimmung (Mittel und Hoch) ----------
// Die Filmkurve (ACES) läuft auf allen Stufen, mit der Belichtung der Karte. Danach kommt die Farbstimmung dazu:
// Kontrast, Sättigung und je ein Farbstich für Schatten und Lichter, wie bei einem Film – alles je Karte
// (MAP_LOOKS.grade). Auf Hoch läuft sie einmal über das fertige Bild, auf Mittel gleich im Material nach dem Nebel und
// im Himmel (BILDTON_MITTEL). Ein Hauch Rauschen verhindert Farbstufen im Himmel.
const Bildton = {
  uTon: { value: new THREE.Vector4(1, 1, 0.55, 0) }, // Kontrast, Sättigung, Randabdunklung, frei
  uTief: { value: new THREE.Vector3(1, 1, 1) }, uHoch: { value: new THREE.Vector3(1, 1, 1) },
  werte() { return { uTon: this.uTon, uTief: this.uTief, uHoch: this.uHoch }; },
  karte(L) {
    const g = L.grade;
    this.uTon.value.set(g.contrast, g.sat, g.edge, 0);
    this.uTief.value.fromArray(g.low); this.uHoch.value.fromArray(g.high);
  },
};
const BILDTON = `
  uniform vec4 uTon; uniform vec3 uTief; uniform vec3 uHoch;
  vec3 bildton(vec3 c) {
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c *= mix(uTief, uHoch, smoothstep(0.05, 0.75, l));
    c = mix(vec3(l), c, uTon.y);
    c = (c - 0.42) * uTon.x + 0.42;
    c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    return clamp(c, 0.0, 1.0);
  }
`;

const BILDTON_MITTEL = `
  vec3 bildton( vec3 c ) {
    float l = dot( c, vec3( 0.299, 0.587, 0.114 ) );
    c *= mix( uDunst[ 6 ].rgb, uDunst[ 7 ].rgb, smoothstep( 0.05, 0.75, l ) );
    return ( mix( vec3( l ), c, uDunst[ 5 ].y ) - 0.42 ) * uDunst[ 5 ].x + 0.42;
  }`;

// ---------- Weiche Teilchen und Lichter (Mittel und Hoch) ----------
// Schein mischen: Farbe dazu und den Untergrund je Karte etwas abdecken (MAP_LOOKS.bloom.cover) – rein additiv würde
// jeder Schein auf hellem Schnee weiß. SCHEIN_ENDE kommt nach Filmkurve und Farbraum; im Nebel verblasst der Schein.
const SCHEIN_MISCHUNG = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const SCHEIN_ENDE = `
  #ifdef USE_FOG
    gl_FragColor.a *= ( 1.0 - smoothstep( fogNear, fogFar, vFogDepth ) ) * ( 1.0 - vDunst.x * 0.7 );
    gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a, gl_FragColor.a * uDunst[ 5 ].w );
  #else
    gl_FragColor = vec4( gl_FragColor.rgb * gl_FragColor.a, 0.0 );
  #endif`;
// Bausteine für Rauch, Staub, Nebelschwaden und Schein (PointCloud in gfx.js). Rauch und Schwaden laufen am Boden
// weich aus, statt mit einer harten Kante im Hügel zu stecken: Die Ecke kennt Höhe und Gefälle des Bodens, der
// Bildpunkt rechnet daraus seinen Abstand. Große Schwaden bekommen dazu ein ziehendes Muster.
const WEICH_VERT = `
  varying vec4 vBoden; varying vec4 vWolk; uniform float uTime;
  void weich(vec3 p, float size) {
    vec3 X = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Y = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
    float r = size * 0.5, h = groundH(p.xz);
    vBoden = vec4(p.y - h, h - groundH(p.xz + X.xz * r), Y.y * r + h - groundH(p.xz + Y.xz * r), 1.0 / max(r * 0.45, 0.12));
    vWolk = vec4(p.xz * 0.05 + uTime * vec2(0.012, -0.007), size * 0.045, smoothstep(3.0, 5.0, size));
  }`;
const WEICH_FRAG = `
  varying vec4 vBoden; varying vec4 vWolk; uniform sampler2D uWolkeTex;
  float weich() {
    vec2 q = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
    float a = smoothstep(0.0, 1.0, (vBoden.x + vBoden.y * q.x + vBoden.z * q.y) * vBoden.w);
    return a * mix(1.0, smoothstep(0.25, 0.75, texture2D(uWolkeTex, vWolk.xy + q * vWolk.z).r) * 1.25, vWolk.w);
  }`;
// Dasselbe für großen Schein (Mündungsblitz, Explosion): Er verläuft am Boden, statt dort waagerecht abgeschnitten zu sein
const WEICH_SCHEIN = `
  varying vec4 vBoden; varying vec4 vWolk;
  float weich() {
    vec2 q = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * 2.0 - 1.0;
    return mix(1.0, smoothstep(0.0, 1.0, (vBoden.x + vBoden.y * q.x + vBoden.z * q.y) * vBoden.w), smoothstep(2.0, 4.0, vWolk.z * 22.0));
  }`;
// Lichtsäule über Truhen: unten hell, nach oben und zu den Rändern weich auslaufend, mit langsam ziehenden Schlieren.
// opacity stellt das Spiel ein (Puls, geöffnet = 0). Sie ist ein Wegweiser für die Ferne: Aus der Nähe wird sie schwach
// und lässt unten die Truhe frei; im Nebel verblasst sie, statt zum hellen Rechteck zu werden.
// aFarbe: Farbe und Deckkraft je Exemplar (alle Säulen in einem Zeichenaufruf, fund.js)
function saeulenMaterial() {
  const schein = Dunst.an;
  const m = new THREE.ShaderMaterial(Object.assign({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, { uTime: GFX.timeUniform }),
    vertexShader: `attribute vec4 aFarbe; varying vec4 vFarbe; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      #include <fog_pars_vertex>
      void main(){
        vUv = uv; vFarbe = aFarbe;
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalMatrix * normal; vV = -mvPosition.xyz; // ungedreht
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; varying vec4 vFarbe; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      #include <fog_pars_fragment>
      void main(){
        float k = abs(dot(normalize(vN), normalize(vV))), h = 1.0 - vUv.y;
        float s = 0.78 + 0.22 * sin(vUv.x * 37.699 + sin(vUv.y * 6.0 - uTime * 1.3) * 1.4 + uTime * 0.5);
        float fern = mix(0.22, 1.0, smoothstep(5.0, 18.0, length(vV))) * mix(0.3, 1.0, smoothstep(0.05, 0.3, vUv.y));
        gl_FragColor = vec4(vFarbe.rgb * (1.0 + h * h * ${schein ? '0.6' : '0.0'}), k * k * h * h * s * fern * vFarbe.a * ${schein ? '3.2' : '1.8'});
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${schein ? SCHEIN_ENDE : '#include <fog_fragment>'}
      }`,
  }, schein ? SCHEIN_MISCHUNG : { blending: THREE.AdditiveBlending }));
  return m;
}
// Lichtkreis unter Fackeln und Laternen: schmiegt sich an den Boden, flackert leicht, in der Mitte am hellsten
function kreisMaterial(staerke, weit) {
  return new THREE.ShaderMaterial(Object.assign({
    transparent: true, depthWrite: false, fog: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), {
      uAmount: { value: staerke }, uFade: { value: new THREE.Vector2(weit - 14, weit - 2) }, uColor: { value: new THREE.Vector3() }, uTime: GFX.timeUniform,
    }),
    vertexShader: `attribute float aStrength; uniform vec2 uFade; uniform float uTime; varying vec2 vUv; varying float vA;
      #include <fog_pars_vertex>
      ${GLSL_GROUND}
      void main(){
        vUv = position.xz;
        vec3 o = instanceMatrix[3].xyz; float ph = dot(o.xz, vec2(1.7, 2.3));
        vA = aStrength * (1.0 - smoothstep(uFade.x, uFade.y, distance(o.xz, cameraPosition.xz))) * (0.9 + 0.07 * sin(uTime * 9.0 + ph) + 0.05 * sin(uTime * 23.0 + ph * 3.0));
        vec4 wp = instanceMatrix * vec4(position, 1.0);
        wp.y = groundH(wp.xz) + 0.07;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uAmount; uniform vec3 uColor; varying vec2 vUv; varying float vA;
      #include <fog_pars_fragment>
      void main(){
        float d = max(1.0 - length(vUv), 0.0);
        gl_FragColor = vec4(uColor, d * d * (0.55 + 0.45 * d) * vA * uAmount);
        ${SCHEIN_ENDE}
      }`,
  }, SCHEIN_MISCHUNG));
}

// ---------- Zusammenspiel ----------
// Aus setupRenderer, vor dem ersten Material
function atmosAufbau(renderer) {
  Dunst.aufbau(renderer);
  // Auf Hoch strahlen Teile, die selbst kräftig leuchten (Kristalle, Augen, Glut, Magiekugeln), heller als Weiß und
  // lösen damit den Schein aus. Schwaches Leuchten (Trefferblitz, Wolken) bleibt, wie es ist.
  if (GFX.bloom) THREE.ShaderChunk.aomap_fragment += `
#ifdef STANDARD
  totalEmissiveRadiance *= 1.0 + 1.5 * smoothstep( 0.6, 1.2, max( max( totalEmissiveRadiance.r, totalEmissiveRadiance.g ), totalEmissiveRadiance.b ) );
#endif`;
  // Sparen bei Last (Licht.weniger/mehr in light.js): Lichtstrahlen aus, nach dem Spiegelbild und vor der Verdeckung
  Licht.stufen.splice(1, 0, {
    weniger() { return Strahlen.an && !Strahlen.aus && (Strahlen.aus = true); },
    mehr() { if (!Strahlen.aus) return false; Strahlen.aus = false; return true; },
  });
  Licht.stufen.push({ weniger() { return Schacht.schalten(true); }, mehr() { return Schacht.schalten(false); } });
}
// Aus applyLook: alle Werte der Karte
function atmosKarte(L) { Dunst.karte(L); if (Dunst.an) Schacht.karte(L); Strahlen.karte(L); Leuchten.karte(L); Bildton.karte(L); }
