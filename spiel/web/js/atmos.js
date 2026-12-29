'use strict';
// Arschhero – Luft und Bild: Bodennebel mit Höhe und Sonnenschein, Lichtstrahlen, Leuchten (Bloom) und die
// Abstimmung des ACES-Bildes. Läuft nur auf Mittel und Hoch und nur mit WebGL2; auf Niedrig bleibt alles beim Alten.
//
//   Dunst     Nebel, der in den Senken liegt, in Schwaden zieht und zur Sonne hin leuchtet (Mittel und Hoch)
//   Strahlen  Lichtstrahlen im Dunst: Die Schatten der Bäume und Wolken schneiden durch die Luft (nur Hoch)
//   Leuchten  Bloom aus fünf Stufen: Was selbst leuchtet, bekommt einen weichen Schein (nur Hoch)
//   Bildton   ACES-Filmkurve (Belichtung je Karte) mit Kontrast, Sättigung und Wärme je Karte (nur Hoch)
//
// Es entstehen keine Programme während einer Runde: Alles Schaltbare sind Uniforms oder ganze Durchläufe.

// ---------- Dunst ----------
// three.js kennt nur Nebel nach Entfernung. Hier kommt die Höhe dazu: Die Dichte fällt nach oben exponentiell ab;
// das Wegstück Kamera → Ecke lässt sich dafür geschlossen ausrechnen (kein Abtasten nötig). Gerechnet wird je Ecke,
// das kostet auch auf dem Handy fast nichts. Alle Materialien mit Nebel machen mit, auch die eigenen Shader.
// uDunst: [0] Grundhöhe, Abfall nach oben (1/m), Dichte am Grund (1/m), höchster Anteil
//         [1] Schwaden: Maßstab (1/m), Stärke, Versatz x/z · [2] Richtung zur Sonne, Stärke des Sonnenscheins
//         [3] Farbe des Dunsts zur Sonne hin, Bündelung · [4] Wasserhöhe, Zeit, Dunsthöhe am Himmel
const Dunst = {
  an: false,
  w: new Float32Array(20),
  farbe: new THREE.Color(), sonne: new THREE.Color(),
  // Aus setupRenderer, vor dem ersten Material. Passt ein Anker nicht (andere Fassung von three.js), bleibt es beim
  // einfachen Nebel.
  aufbau(renderer) {
    const C = THREE.ShaderChunk;
    if (!GFX.hq || !renderer.capabilities.isWebGL2) return;
    const a = 'varying float vFogDepth;', b = 'vFogDepth = - mvPosition.z;', c = 'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );';
    if (!C.fog_pars_vertex.includes(a) || !C.fog_pars_fragment.includes(a) || !C.fog_vertex.includes(b) || !C.fog_fragment.includes(c)) return;
    C.fog_pars_vertex = C.fog_pars_vertex.replace(a, a + '\n  varying vec2 vDunst;\n  uniform vec4 uDunst[ 5 ];' + DUNST_KERN);
    C.fog_vertex = C.fog_vertex.replace(b, b + '\n  vDunst = dunst( mvPosition.xyz * mat3( viewMatrix ) );');
    C.fog_pars_fragment = C.fog_pars_fragment.replace(a, a + '\n  varying vec2 vDunst;\n  uniform vec4 uDunst[ 5 ];');
    C.fog_fragment = C.fog_fragment.replace(c, `fogFactor = 1.0 - ( 1.0 - fogFactor ) * ( 1.0 - vDunst.x );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( fogColor, uDunst[ 3 ].rgb, vDunst.y ), fogFactor );`);
    // Feld statt Vektoren: Uniform-Listen werden je Material kopiert, Felder aber geteilt – ein Satz Werte für alle
    THREE.UniformsLib.fog.uDunst = { value: this.w };
    for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogNear) u.uDunst = { value: this.w }; }
    this.an = true;
  },
  // Aus applyLook: Werte der Karte (MAP_LOOKS.*.haze)
  karte(L) {
    if (!this.an) return;
    const h = L.haze, w = this.w, d = GFX.sunDir;
    w[0] = CONFIG.WATER_LEVEL; w[1] = h.fall; w[2] = h.density; w[3] = h.max;
    w[4] = h.scale; w[5] = h.patch;
    w[8] = d.x; w[9] = d.y; w[10] = d.z; w[11] = h.sun[3];
    if (L.sky.moon) { const m = L.sky.moon, l = Math.hypot(m[0], m[1], m[2]); w[8] = m[0] / l; w[9] = m[1] / l; w[10] = m[2] / l; }
    // Auf Mittel kommt der Nebel erst nach Filmkurve und Farbraum dazu (three.js rechnet seine Farbe dafür um)
    this.sonne.setRGB(h.sun[0], h.sun[1], h.sun[2]);
    if (!GFX.bloom) this.sonne.convertLinearToSRGB();
    w[12] = this.sonne.r; w[13] = this.sonne.g; w[14] = this.sonne.b; w[15] = h.focus;
    w[16] = CONFIG.WATER_LEVEL; w[18] = h.horizon;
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
