'use strict';
// Arschhero – Licht und Bild: weiche Sonnenschatten mit ziehenden Wolkenschatten, Umgebungsverdeckung (AO),
// Kontaktschatten und die Spiegelung der Seen. Läuft nur auf Mittel und Hoch und nur mit WebGL2; auf Niedrig
// (und ohne WebGL2) bleibt alles beim Alten.
//
//   Sonne     Schattenfilter für die Sonne (ersetzt den von three.js), Wolkenschatten
//   Spiegel   Seen spiegeln die Welt: eine gespiegelte Kamera zeichnet in eine kleine Textur
//   SchirmAO  Verdeckung aus der Tiefe des fertigen Bildes (nur Hoch, läuft in Post mit)
//   Kontakt   weiche Schatten unter Figuren, Truhen und Schreinen, schmiegen sich an den Boden
//   eckenAO   Verdeckung je Ecke der Requisiten, beim Laden in die Eckenfarben gerechnet
//   Licht     hält alles zusammen: Aufbau, je Karte, je Bild und Sparen bei Last
//
// Es entstehen keine Programme während einer Runde: Alles Schaltbare sind Uniforms oder ganze Durchläufe.

// ---------- Sonne: Schattenfilter und Wolkenschatten ----------
// Die Schattenkarte hat neben den gepackten Farben auch eine Tiefentextur mit eingebautem Vergleich
// (sampler2DShadow): Die Grafikkarte mischt je Abfrage 2×2 Texel, das ist schneller und glatter als von Hand.
// Mittel: rauschfreier 5×5-Zeltfilter aus 9 Abfragen. Hoch: erst eine kurze Suche nach dem Schattenwerfer,
// dann eine gedrehte Vogel-Scheibe, die mit dem Abstand zu ihm breiter wird – am Fuß eines Baums scharf, an
// der Krone weich. Figuren und Deko bekommen einen einfachen Filter mit Abstand zum eigenen Körper.
const Sonne = {
  an: false, karte: null, vgl: null, wolkeTex: null,
  breite: 64, tiefe: 190, // Kantenlänge der Schattenkarte und Tiefe der Schattenkamera (m), siehe setupLights
  abstand: 0.8,           // so nahe (m) werfen Teile auf Figuren und Deko noch keinen Schatten (kein Eigenschatten)
  halb: 0.075,            // Sonnengröße: Breite des Halbschattens je Meter Abstand zum Schattenwerfer
  wolke: new Float32Array(4),  // erste Wolkenlage: Maßstab, Versatz x/y, Stärke
  wolke2: new Float32Array(4), // zweite, feinere Lage: Maßstab, Versatz x/y
  tonGras: { value: new THREE.Vector3() }, // … für das Gras (hat keine Eigenfarbe im Schatten, darum weniger blau)
  bilder: 0,              // gezeichnete Bilder (vor dem ersten gibt es noch keine Schattenkarte)
  mx: 0, my: 0,           // Mitte der Schattenkarte im Lichtraum (m), siehe updateSun
  ton: { value: new THREE.Vector3(0.2, 0.3, 0.5) }, // so viel Licht bleibt im Schatten (Himmelslicht zu allem Licht)

  // Vor dem ersten Material: Schattenbausteine von three.js umbauen. Passt ein Anker nicht (andere Fassung von
  // three.js), bleibt der alte Filter.
  aufbau() {
    const C = THREE.ShaderChunk, f = C.shadowmap_pars_fragment;
    const a = f.indexOf('float getShadow('), b = f.indexOf('vec2 cubeToUV(');
    const vz = 'vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;';
    const vp = 'uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];';
    if (a < 0 || b < a || !C.shadowmap_vertex.includes(vz) || !C.shadowmap_pars_vertex.includes(vp)) return false;
    C.shadowmap_pars_fragment = f.slice(0, a) + SONNE_KERN + sonneFilter(GFX.bloom) + f.slice(b);
    C.shadowmap_pars_vertex = C.shadowmap_pars_vertex.replace(vp, vp + SONNE_WOLKEN);
    // .w ist bei der Sonne immer 1 und frei: Dort reist das Licht unter den Wolken mit (je Ecke, ist weich genug)
    C.shadowmap_vertex = C.shadowmap_vertex.replace(vz, vz + '\nvDirectionalShadowCoord[ i ].w = wolkenLicht( vDirectionalShadowCoord[ i ].xy );');
    this.wolkeTex = wolkenTextur();
    const n = this.groesse = GFX.bloom ? 2048 : 1024;
    const d = this.vgl = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    // Uniform-Listen werden je Material kopiert – alle sollen aber dieselbe Textur sehen
    d.clone = this.wolkeTex.clone = function () { return this; };
    for (const k of ['physical', 'standard', 'lambert', 'phong', 'toon']) if (THREE.ShaderLib[k]) Object.assign(THREE.ShaderLib[k].uniforms, this.werte());
    return (this.an = true);
  },
  // Uniforms für Materialien mit eigenem Shader (Wasser, Gras, Kontaktschatten); Werte sind überall dieselben
  werte(eigen) {
    const u = { uSonneVgl: { value: this.vgl }, uWolkeTex: { value: this.wolkeTex }, uWolke: { value: this.wolke }, uWolke2: { value: this.wolke2 } };
    if (eigen) u.uSonneM = { value: W.sun.shadow.matrix };
    return u;
  },
  // Aus setupLights: Ziel der Schattenkarte mit Vergleichstextur (three.js legt sonst selbst eines ohne an)
  licht(sun) {
    const n = this.groesse, rt = this.karte = new THREE.WebGLRenderTarget(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    rt.texture.name = 'sonne.schatten';
    rt.depthTexture = this.vgl;
    sun.shadow.mapSize.set(n, n);
    sun.shadow.map = rt;
    // Der Boden wirft keinen Schatten auf sich selbst und braucht keinen Vorhalt: Schatten sitzen genau am Fuß
    sun.shadow.bias = -this.abstand / this.tiefe;
    sun.shadow.normalBias = 0;
    sun.shadow.radius = (this.halb * this.tiefe) / this.breite;
    sun.shadow.camera.updateProjectionMatrix();
  },
  // Material, auf dem Figuren stehen (Gelände, Podest): voller Filter, Schatten bis an den Fuß
  boden(m) {
    if (!this.an || !m || (m.defines && m.defines.LICHT_BODEN)) return;
    m.defines = Object.assign({}, m.defines, { LICHT_BODEN: '' });
    m.needsUpdate = true;
  },
  // Gras rechnet sein Licht selbst: Schatten der Welt und der Wolken je Ecke eines Halms dazugeben
  gras(m) {
    const a = 'vec4 mvPosition = viewMatrix * vec4(world, 1.0);', b = '#include <tonemapping_fragment>';
    if (!this.an || !m || m.userData.sonne || !m.vertexShader.includes(a) || !m.fragmentShader.includes(b)) return;
    m.userData.sonne = true;
    Object.assign(m.uniforms, this.werte(true), { uSchattenTon: this.tonGras, uHalbton: Rampe.halb });
    m.vertexShader = 'uniform mat4 uSonneM; uniform vec3 uSchattenTon; uniform vec3 uHalbton; varying vec3 vGrasLicht;\n' + SONNE_WOLKEN + SONNE_KERN + m.vertexShader.replace(a, `{
          vec4 sp = uSonneM * vec4(world, 1.0);
          float sl = 1.0, rand = sonneRand(sp.xy);
          if (rand < 1.0 && sp.z < 1.0) sl = mix(${GFX.bloom ? `sonneZelt3(sp.xyz, ${this.groesse}.0)` : 'sonneAb(sp.xy, sp.z)'}, 1.0, rand);
          vGrasLicht = mix(uSchattenTon, vec3(1.0), sl * wolkenLicht(sp.xy)) * mix(vec3(1.0), uHalbton, sl * (1.0 - sl) * 2.0);
        }
        ` + a);
    m.fragmentShader = 'varying vec3 vGrasLicht;\n' + m.fragmentShader.replace(b, 'gl_FragColor.rgb *= vGrasLicht;\n        ' + b);
    m.needsUpdate = true;
  },
  // Je Bild (aus updateSun): Wolken ziehen über das Land. p (0…1 in der Schattenkarte) → Lichtraum → Wolkentextur
  jeBild(t) {
    const B = this.breite, w = this.wolke, v = this.wolke2, x = this.mx - B / 2, y = this.my - B / 2, K1 = 1 / 118, K2 = 1 / 67;
    const fr = (q) => q - Math.floor(q);
    w[0] = B * K1; w[1] = fr(x * K1 + t * 0.0062); w[2] = fr(y * K1 + t * 0.0034);
    v[0] = B * K2; v[1] = fr(x * K2 + t * 0.0087 + 0.37); v[2] = fr(y * K2 + t * 0.0021 + 0.61);
  },
};
const SONNE_WOLKEN = `
  uniform sampler2D uWolkeTex; uniform vec4 uWolke; uniform vec4 uWolke2;
  float wolkenLicht( vec2 p ) {
    if ( uWolke.w <= 0.0 ) return 1.0;
    float a = textureLod( uWolkeTex, p * uWolke.x + uWolke.yz, 0.0 ).r, b = textureLod( uWolkeTex, p * uWolke2.x + uWolke2.yz, 0.0 ).r;
    return 1.0 - uWolke.w * smoothstep( 0.47, 0.72, a * 0.64 + b * 0.36 );
  }
`;
// p: Ort in der Schattenkarte (x, y) und Tiefe (z), n: Kantenlänge der Karte in Texeln
const SONNE_KERN = `
  uniform highp sampler2DShadow uSonneVgl;
  float sonneAb( vec2 uv, float z ) { return textureLod( uSonneVgl, vec3( uv, z ), 0.0 ); }
  // 3×3-Zelt aus 4 Abfragen: genau zwischen die Texel gesetzt, glatt und ohne Rauschen
  float sonneZelt3( vec3 p, float n ) {
    vec2 uv = p.xy * n, b = floor( uv + 0.5 ), s = uv + 0.5 - b;
    b = ( b - 0.5 ) / n;
    vec2 w0 = 3.0 - 2.0 * s, w1 = 1.0 + 2.0 * s, o0 = b + ( ( 2.0 - s ) / w0 - 1.0 ) / n, o1 = b + ( s / w1 + 1.0 ) / n;
    return ( w0.x * ( w0.y * sonneAb( o0, p.z ) + w1.y * sonneAb( vec2( o0.x, o1.y ), p.z ) )
      + w1.x * ( w0.y * sonneAb( vec2( o1.x, o0.y ), p.z ) + w1.y * sonneAb( o1, p.z ) ) ) / 16.0;
  }
  // 0 in der Mitte, 1 am Rand der Schattenkarte: dort laufen die Schatten weich aus
  float sonneRand( vec2 p ) { vec2 q = abs( p - 0.5 ); return smoothstep( 0.42, 0.495, max( q.x, q.y ) ); }
`;
// getShadow mit derselben Signatur wie in three.js (shadowRadius < 0: grob, fürs Spiegelbild)
function sonneFilter(hoch) {
  // Der große Filter gilt nur dem Boden (LICHT_BODEN) und steht nur in dessen Programm
  return `
  #ifdef LICHT_BODEN
  ${hoch ? `float sonneWeich( sampler2D karte, vec3 p, float n, float halb ) {
    // gedrehte Vogel-Scheibe: Jeder Bildpunkt startet mit einem anderen Winkel (Interleaved Gradient Noise)
    const mat2 DREH = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 );
    float w = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
    vec2 d = vec2( cos( w ), sin( w ) );
    // Wie weit vor dem Boden liegt der Schattenwerfer? Die erste Probe sitzt genau in der Mitte, sonst übersähe
    // die Suche schmale Schatten (Zaunlatten, Fuß eines Steins) und ließe dort helle Punkte stehen
    float such = 0.0095, sum = 0.0, nah = 0.0;
    for ( int i = 0; i < 8; i ++ ) {
      float z = unpackRGBAToDepth( texture2D( karte, p.xy + d * ( sqrt( float( i ) / 8.0 ) * such ) ) );
      if ( z < p.z ) { sum += z; nah += 1.0; }
      d = DREH * d;
    }
    if ( nah < 0.5 ) return 1.0;
    float r = clamp( ( p.z - sum / nah ) * halb, 1.7 / n, such ), s = 0.0;
    for ( int i = 0; i < 16; i ++ ) {
      s += sonneAb( p.xy + d * ( sqrt( ( float( i ) + 0.5 ) / 16.0 ) * r ), p.z );
      d = DREH * d;
    }
    return s / 16.0;
  }` : `// 5×5-Zelt aus 9 Abfragen
  float sonneZelt5( vec3 p, float n ) {
    vec2 uv = p.xy * n, b = floor( uv + 0.5 ), s = uv + 0.5 - b;
    b = ( b - 0.5 ) / n;
    vec2 w0 = 4.0 - 3.0 * s, w2 = 1.0 + 3.0 * s;
    vec2 o0 = b + ( ( 3.0 - 2.0 * s ) / w0 - 2.0 ) / n, o1 = b + ( ( 3.0 + s ) / 7.0 ) / n, o2 = b + ( s / w2 + 2.0 ) / n;
    return ( w0.x * ( w0.y * sonneAb( o0, p.z ) + 7.0 * sonneAb( vec2( o0.x, o1.y ), p.z ) + w2.y * sonneAb( vec2( o0.x, o2.y ), p.z ) )
      + 7.0 * ( w0.y * sonneAb( vec2( o1.x, o0.y ), p.z ) + 7.0 * sonneAb( o1, p.z ) + w2.y * sonneAb( vec2( o1.x, o2.y ), p.z ) )
      + w2.x * ( w0.y * sonneAb( vec2( o2.x, o0.y ), p.z ) + 7.0 * sonneAb( vec2( o2.x, o1.y ), p.z ) + w2.y * sonneAb( o2, p.z ) ) ) / 144.0;
  }`}
  #endif
  float sonneS = 1.0; // Schatten allein, ohne die Wolken (für die Farbrampe in surface.js)
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 p = shadowCoord.xyz;
    float rand = sonneRand( p.xy ), s = 1.0;
    if ( rand < 1.0 && p.z < 1.0 ) {
      #ifdef LICHT_BODEN
        // In der Schattenkarte liegen Rückseiten: Die Unterseite eines Steins steckt mal knapp über, mal knapp unter
        // dem Boden. Alles bis 25 cm darunter wirft noch Schatten, sonst flimmert die Kante am Fuß (der Boden selbst
        // steht nicht in der Karte, er kann sich also nicht selbst beschatten).
        p.z += ${(0.25 / Sonne.tiefe).toFixed(6)};
        s = shadowRadius > 0.0 ? ${hoch ? 'sonneWeich( shadowMap, p, shadowMapSize.x, shadowRadius )' : 'sonneZelt5( p, shadowMapSize.x )'} : sonneAb( p.xy, p.z );
      #else
        p.z += shadowBias;
        s = shadowRadius > 0.0 ? sonneZelt3( p, shadowMapSize.x ) : sonneAb( p.xy, p.z );
        s = 0.22 + 0.78 * s; // Figuren und Deko versinken nie ganz im Schatten
      #endif
      s = mix( s, 1.0, rand );
    }
    sonneS = s;
    return s * shadowCoord.w;
  }
`;
}
// Kachelbares, sehr weiches Rauschen (vier Oktaven) für die Wolkenschatten
function wolkenTextur() {
  const n = 128, a = new Float32Array(n * n), rng = mulberry32(2024);
  let amp = 1;
  for (let per = 4; per <= 32; per *= 2, amp *= 0.5) {
    const g = Float32Array.from({ length: per * per }, () => rng()), k = per / n;
    for (let y = 0; y < n; y++) {
      const v = y * k, j = Math.floor(v), fy = v - j, sy = fy * fy * (3 - 2 * fy), j0 = (j % per) * per, j1 = ((j + 1) % per) * per;
      for (let x = 0; x < n; x++) {
        const u = x * k, i = Math.floor(u), fx = u - i, sx = fx * fx * (3 - 2 * fx), i0 = i % per, i1 = (i + 1) % per;
        const p = g[j0 + i0] + (g[j0 + i1] - g[j0 + i0]) * sx, q = g[j1 + i0] + (g[j1 + i1] - g[j1 + i0]) * sx;
        a[y * n + x] += (p + (q - p) * sy) * amp;
      }
    }
  }
  let lo = 1e9, hi = -1e9;
  for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = Uint8Array.from(a, (v) => ((v - lo) / (hi - lo)) * 255);
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- Spiegel: die Seen spiegeln Himmel, Berge, Bäume, Ruinen und Figuren ----------
// Alle Seen liegen auf derselben Höhe, darum genügt eine Spiegelebene. Eine zweite Kamera steht gespiegelt unter
// dem Wasser und zeichnet alles, was darüber liegt (schräge Schnittebene), in eine kleinere Textur – und davon
// nur den Ausschnitt, in dem wirklich Wasser zu sehen ist. Liegt kein See im Bild, kostet es nichts.
// Im Spiegelbild fehlen Gras, Umrisse, Kleinkram, Teilchen und ferne Gegner (siehe Licht.einordnen); die
// Schattenkarte des letzten Bildes wird weiterbenutzt. Der Wasser-Shader verzerrt es mit den Wellen, auf dem Eis
// ist es unscharf.
const SPIEGEL_EBENE = 2; // Ebene (three.js-Layer) aller Dinge, die sich in den Seen spiegeln
const Spiegel = {
  an: false, rt: null, cam: null, eis: false,
  teile: new Float32Array(0), // Wasserflächen in Stücken: Quader wie bei boxInView
  sicht: false,   // liegt gerade ein See im Bild (und nahe genug)?
  frei: true, q2: null, // … und ist davon auch etwas zu sehen? (Abfrage der Grafikkarte, siehe frage)
  kraft: 0,       // 0…1: blendet das Spiegelbild weich ein und aus
  alt: 1e9,       // Bilder seit dem letzten Zeichnen (1e9: noch nie)
  haeufig: 0,     // Anteil der Zeit mit einem See im Bild (geglättet über gut eine Sekunde), für Licht.weniger
  anteil: 0.5, jedes: 1, // Größe gegenüber dem Bild; nur jedes n-te Bild neu
  rw: 4, rh: 4, w: 0, h: 0, pr: 1,
  px: new Float32Array(4),    // Ausschnitt in der Textur (Pixel): x0, y0, x1, y1
  uTex: { value: null }, uM: { value: new THREE.Matrix4() }, uSp: { value: new Float32Array([0, 0.3, 0.6, 1]) }, uSpR: { value: new Float32Array([0, 0, 1, 1]) },
  uSpG: { value: new THREE.Vector2(1, 1) },

  aufbau() {
    this.an = true;
    this.anteil = GFX.bloom ? 0.5 : 0.36; this.jedes = GFX.bloom ? 1 : 2;
    const o = GFX.bloom ? { type: THREE.HalfFloatType } : { internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace };
    const rt = this.rt = new THREE.WebGLRenderTarget(4, 4, o);
    // Mittel zeichnet direkt auf den Schirm (Tonwertkurve und sRGB im Material). So gilt das auch für diese Textur:
    // dieselben Programme wie im Hauptbild, es muss nichts zusätzlich übersetzt werden.
    if (!GFX.bloom) rt.isXRRenderTarget = true;
    this.uTex.value = rt.texture;
    const c = this.cam = new THREE.PerspectiveCamera();
    c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
    c.layers.set(SPIEGEL_EBENE);
    this.fr = new THREE.Frustum(); this.voll = new THREE.Matrix4(); this.m = new THREE.Matrix4();
    this.pl = new THREE.Plane(); this.q = new THREE.Vector4(); this.cl = new THREE.Vector4(); this.fc = new THREE.Color();
    this.welle = wellenTextur(); this.netz = netzTextur(); this.netzRest = netzRechnen(this.netz);
  },
  // Fragt die Grafikkarte, ob vom Wasser wirklich ein Bildpunkt zu sehen ist (oft liegt der See hinter einem Hügel).
  // Die Antwort kommt ein, zwei Bilder später; bis dahin gilt die alte. Ohne Abfragen gilt: sichtbar.
  frage(m) {
    const gl = W.renderer.getContext(), Q = this.q2 || (this.q2 = { id: gl.createQuery(), offen: false, laeuft: false });
    m.onBeforeRender = (r, sc, cam) => { if (Q.id && !Q.offen && cam === W.camera) { gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, Q.id); Q.laeuft = true; } };
    m.onAfterRender = () => { if (Q.laeuft) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); Q.laeuft = false; Q.offen = true; } };
  },
  antwort() {
    const Q = this.q2;
    if (!Q || !Q.offen) return;
    const gl = W.renderer.getContext();
    if (!gl.getQueryParameter(Q.id, gl.QUERY_RESULT_AVAILABLE)) return;
    this.frei = !!gl.getQueryParameter(Q.id, gl.QUERY_RESULT); Q.offen = false;
  },
  // Je Karte: See in Stücke teilen (für „ist Wasser im Bild?“), Eis bekommt verkleinerte Stufen für die Unschärfe
  karte(L) {
    if (!this.an) return;
    this.sicht = false; this.kraft = 0; this.alt = 1e9; this.frei = true;
    this.eis = L.water.ice === 1;
    const t = this.rt.texture, mf = this.eis ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    if (t.minFilter !== mf) { t.minFilter = mf; t.generateMipmaps = this.eis; this.rt.dispose(); }
    const m = L.water.mirror || [0.3, 0.6, 1];
    this.uSp.value[1] = m[0]; this.uSp.value[2] = m[1]; this.uSp.value[3] = m[2];
    // Eis kommt vor den Figuren und dem Leuchtring des Helden (der liegt sonst darunter), zählt also zu den festen
    // Dingen und bekommt AO; Wasser liegt über allem und bekommt keine
    const wm = waterMaterial();
    wm.uniforms.uNetz.value.fromArray(L.water.caustics || [0, 0, 0]);
    wm.uniforms.uFoam.value.multiplyScalar(m[3] || 1);
    wm.transparent = !this.eis; wm.blendSrcAlpha = this.eis ? THREE.ZeroFactor : THREE.OneFactor;
    const g = W.water && W.water.geometry, B = [];
    if (g) {
      const P = g.attributes.position, D = g.attributes.depth, S = 14, map = new Map(), y = CONFIG.WATER_LEVEL;
      for (let i = 0; i < P.count; i++) {
        if (D.getX(i) < -0.4) continue; // Ecken weit am Ufer: dort ist kein Wasser zu sehen
        const x = P.getX(i), z = P.getZ(i), k = Math.floor(x / S) + ',' + Math.floor(z / S);
        let b = map.get(k);
        if (!b) map.set(k, (b = [x, y - 0.05, z, x, y + 0.05, z]));
        b[0] = Math.min(b[0], x - 0.8); b[2] = Math.min(b[2], z - 0.8); b[3] = Math.max(b[3], x + 0.8); b[5] = Math.max(b[5], z + 0.8);
      }
      for (const b of map.values()) B.push(...b);
    }
    this.teile = new Float32Array(B);
    if (W.water) this.frage(W.water);
  },
  groesse(w, h, pr) {
    if (!this.an) return;
    this.w = w; this.h = h; this.pr = pr;
    const k = pr * this.anteil * [1, 0.75, 0.6][Licht.sparS];
    const rw = Math.max(16, Math.round(w * k)), rh = Math.max(16, Math.round(h * k));
    if (rw === this.rw && rh === this.rh) return;
    this.rw = rw; this.rh = rh; this.rt.setSize(rw, rh); this.uSpG.value.set(rw, rh); this.alt = 1e9;
  },
  // Aus updateSun, wenn die Kamera steht und bevor die Welt ausgesiebt wird: Ist Wasser im Bild, und wo? Danach
  // kennt sieht() auch das Sichtfeld der Spiegelkamera.
  vorbereiten() {
    this.sicht = false;
    if (!this.an || Licht.ohneSpiegel) return;
    this.antwort();
    const B = this.teile, M = _cullM.elements, c = GFX.camPos, y = CONFIG.WATER_LEVEL, fern = 95;
    if (c.y < y + 0.3) return;
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1, nah = 1e9;
    for (let o = 0; o < B.length; o += 6) {
      const dx = Math.max(B[o] - c.x, 0, c.x - B[o + 3]), dz = Math.max(B[o + 2] - c.z, 0, c.z - B[o + 5]), d2 = dx * dx + dz * dz;
      if (d2 > fern * fern || !boxInView(B, o, 0)) continue;
      nah = Math.min(nah, d2);
      for (let e = 0; e < 4; e++) {
        const x = e & 1 ? B[o + 3] : B[o], z = e & 2 ? B[o + 5] : B[o + 2], w = M[3] * x + M[7] * y + M[11] * z + M[15];
        if (w < 0.5) { x0 = -1; x1 = 1; y0 = -1; continue; } // Ecke neben oder hinter der Kamera: bis an den Bildrand
        const u = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, v = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
        x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
      }
    }
    x0 = Math.max(x0, -1); x1 = Math.min(x1, 1); y0 = Math.max(y0, -1); y1 = Math.min(y1, 1);
    if (x1 - x0 < 0.02 || y1 - y0 < 0.015) return;
    if (!this.frei) return;
    this.sicht = true;
    this.kamera(x0, x1, y0, y1);
  },
  // Gespiegelte Kamera: Ort, Blick und oben an der Wasserebene gespiegelt. Ihr Bild ist seitenverkehrt (x → −x),
  // sonst deckungsgleich mit dem Hauptbild. Gezeichnet wird nur der Ausschnitt mit Wasser: Er füllt den
  // Ausgabebereich, darum siebt auch three.js alles daneben aus.
  kamera(x0, x1, y0, y1) {
    const c = this.cam, E = W.camera.matrixWorld.elements, P = W.camera.projectionMatrix.elements, WL = CONFIG.WATER_LEVEL, rw = this.rw, rh = this.rh, px = this.px;
    const rand = this.eis ? 18 : GFX.bloom ? 8 : 14; // Rand für Verzerrung, Unschärfe und (Mittel) das Bild dazwischen
    px[0] = Math.max(0, Math.floor((0.5 - x1 * 0.5) * rw) - rand); px[2] = Math.min(rw, Math.ceil((0.5 - x0 * 0.5) * rw) + rand);
    px[1] = Math.max(0, Math.floor((0.5 + y0 * 0.5) * rh) - rand); px[3] = Math.min(rh, Math.ceil((0.5 + y1 * 0.5) * rh) + rand);
    c.matrixWorld.set(-E[0], E[4], E[8], E[12], E[1], -E[5], -E[9], 2 * WL - E[13], -E[2], E[6], E[10], E[14], 0, 0, 0, 1);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    // ganzes Bild (für die Texturkoordinaten im Wasser)
    const V = this.voll.copy(W.camera.projectionMatrix).elements;
    V[8] = -P[8];
    // Ausschnitt
    const X0 = (px[0] / rw) * 2 - 1, X1 = (px[2] / rw) * 2 - 1, Y0 = (px[1] / rh) * 2 - 1, Y1 = (px[3] / rh) * 2 - 1;
    const sx = 2 / (X1 - X0), tx = -(X1 + X0) / (X1 - X0), sy = 2 / (Y1 - Y0), ty = -(Y1 + Y0) / (Y1 - Y0);
    const Q = c.projectionMatrix.copy(this.voll).elements;
    Q[0] = sx * V[0]; Q[8] = sx * V[8] - tx; Q[5] = sy * V[5]; Q[9] = sy * V[9] - ty;
    this.fr.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    // Schräge Schnittebene knapp unter der Wasserfläche (Lengyel): Was unter Wasser liegt, spiegelt sich nicht
    const pl = this.pl; pl.normal.set(0, 1, 0); pl.constant = -(WL - 0.04); pl.applyMatrix4(c.matrixWorldInverse);
    const k = this.cl.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = this.q;
    q.set((Math.sign(k.x) + Q[8]) / Q[0], (Math.sign(k.y) + Q[9]) / Q[5], -1, (1 + Q[10]) / Q[14]);
    k.multiplyScalar(2 / k.dot(q));
    Q[2] = k.x; Q[6] = k.y; Q[10] = k.z + 1; Q[14] = k.w;
  },
  // Quader im Spiegelbild? (wie boxInView, für Gelände, Deko, Orte und Wolken)
  sieht(b, o, margin) {
    if (!this.sicht || b[o + 4] < CONFIG.WATER_LEVEL) return false;
    const planes = this.fr.planes;
    for (let i = 0; i < 6; i++) {
      const p = planes[i], n = p.normal;
      const x = n.x > 0 ? b[o + 3] : b[o], y = n.y > 0 ? b[o + 4] : b[o + 1], z = n.z > 0 ? b[o + 5] : b[o + 2];
      if (n.x * x + n.y * y + n.z * z + p.constant < -margin) return false;
    }
    return true;
  },
  // Vor dem Hauptbild: Spiegelbild zeichnen, wenn eines gebraucht wird und an der Reihe ist
  jeBild(dt) {
    if (!this.an) return;
    // Lichtnetz fertig rechnen, höchstens 2 ms je Bild
    for (const bis = performance.now() + 2; this.netzRest && performance.now() < bis;) if (this.netzRest.next().done) this.netzRest = null;
    const u = this.uSp.value;
    this.kraft = clamp(this.kraft + (this.sicht ? dt : -dt) * 5, 0, 1);
    this.alt++;
    this.haeufig += ((this.sicht ? 1 : 0) - this.haeufig) * Math.min(1, dt * 0.7);
    if (this.sicht && this.alt >= this.jedes + Licht.sparS && Sonne.bilder > 1) this.zeichnen(); // erst mit fertiger Schattenkarte
    if (this.alt > 1e8) this.kraft = 0; // noch nie gezeichnet (oder neu angelegt): nichts zu zeigen
    u[0] = this.kraft;
  },
  zeichnen() {
    const R = W.renderer, S = W.scene, rt = this.rt, c = this.cam, px = this.px, sky = W.sky, sh = W.sun.shadow, F = GFX.focusUniform.value, E = c.matrixWorld.elements;
    rt.viewport.set(px[0], px[1], px[2] - px[0], px[3] - px[1]);
    rt.scissor.copy(rt.viewport); rt.scissorTest = true;
    // Himmel um die Spiegelkamera; Durchblick auf die Spielfigur aus (sie steht hier nicht im Weg)
    const sx = sky.position.x, sy = sky.position.y, sz = sky.position.z, fx = F.x, fy = F.y, fz = F.z;
    sky.position.set(E[12], E[13], E[14]); sky.updateMatrixWorld();
    F.set(E[12], E[13], E[14]);
    // Schattenkarte vom letzten Bild, einfacher Filter
    const auto = R.shadowMap.autoUpdate, rad = sh.radius;
    R.shadowMap.autoUpdate = false; sh.radius = -1;
    // Nebel: three.js rechnet seine Farbe nur für den Schirm nach sRGB um, nicht für Texturen. Auf Mittel mischen
    // die Materialien ihn aber auch hier in sRGB ein.
    const fog = S.fog.color, f = this.fc.copy(fog);
    if (!GFX.bloom) fog.copyLinearToSRGB(f);
    const gs = FX.glow && FX.glow.uniforms.scale, g0 = gs && gs.value;
    if (gs) gs.value = g0 * this.rh / Math.max(1, this.h * this.pr);
    R.setRenderTarget(rt);
    R.render(S, c);
    R.setRenderTarget(null);
    if (gs) gs.value = g0;
    fog.copy(f);
    R.shadowMap.autoUpdate = auto; sh.radius = rad;
    F.set(fx, fy, fz);
    sky.position.set(sx, sy, sz); sky.updateMatrixWorld();
    // Ort in der Welt → Texturkoordinate (ganzes Bild, ohne schräge Schnittebene)
    this.uM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.voll).multiply(c.matrixWorldInverse);
    const r = this.uSpR.value;
    r[0] = (px[0] + 0.5) / this.rw; r[1] = (px[1] + 0.5) / this.rh; r[2] = (px[2] - 0.5) / this.rw; r[3] = (px[3] - 0.5) / this.rh;
    this.alt = 0;
  },
  material() { return seeMaterial(this); },
};

// Wellen: kachelbare Summe von Wellen mit ganzen Wellenzahlen. rg: Neigung, b: Höhe (jeweils um 0,5)
function wellenTextur() {
  const n = 128, N = 26, rng = mulberry32(88), h = new Float32Array(n * n), sx = new Float32Array(n * n), sy = new Float32Array(n * n);
  const T = TAU / n, ca = new Float32Array(n), sa = new Float32Array(n);
  for (let w = 0; w < N; w++) {
    const k = 1.5 + Math.pow(rng(), 1.4) * 12, a = (rng() - 0.5) * 2.7 + 0.6; // überwiegend in Windrichtung
    const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = Math.hypot(kx, ky);
    if (l < 1) continue;
    const amp = 1 / Math.pow(l, 1.15), ph = rng() * TAU;
    for (let i = 0; i < n; i++) { ca[i] = Math.cos(kx * i * T + ph); sa[i] = Math.sin(kx * i * T + ph); }
    for (let y = 0; y < n; y++) {
      const cb = Math.cos(ky * y * T), sb = Math.sin(ky * y * T);
      for (let x = 0, o = y * n; x < n; x++, o++) {
        const s = sa[x] * cb + ca[x] * sb, c = (ca[x] * cb - sa[x] * sb) * amp;
        h[o] += s * amp; sx[o] += c * kx; sy[o] += c * ky;
      }
    }
  }
  let mh = 0, ms = 0;
  for (let o = 0; o < n * n; o++) { mh = Math.max(mh, Math.abs(h[o])); ms = Math.max(ms, Math.abs(sx[o]), Math.abs(sy[o])); }
  const d = new Uint8Array(n * n * 4);
  for (let o = 0; o < n * n; o++) {
    d[o * 4] = 127.5 + (sx[o] / ms) * 127; d[o * 4 + 1] = 127.5 + (sy[o] / ms) * 127; d[o * 4 + 2] = 127.5 + (h[o] / mh) * 127; d[o * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = GFX.bloom ? Math.min(2, W.maxAniso || 1) : 1; // mehr sieht man auf bewegtem Wasser nicht, kostet aber viel
  t.needsUpdate = true;
  return t;
}

// Lichtnetz auf dem Seegrund (Kaustik), kachelbar: Sonnenstrahlen treffen auf eine Wellenfläche, werden dort
// verschieden stark abgelenkt und sammeln sich auf dem Grund in hellen Linien. Die Textur ist zuerst schwarz;
// gerechnet wird sie nach dem Laden in kleinen Häppchen (Spiegel.jeBild), das spart Ladezeit.
function netzTextur() {
  const n = 256, t = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = GFX.bloom ? Math.min(2, W.maxAniso || 1) : 1;
  t.needsUpdate = true;
  return t;
}
function* netzRechnen(t) {
  const n = 256, rng = mulberry32(21), gx = new Float32Array(n * n), gy = new Float32Array(n * n), h = new Float32Array(n * n);
  const T = TAU / n, ca = new Float32Array(n), sa = new Float32Array(n);
  for (let w = 0; w < 20; w++) {
    const k = 3 + 4 * rng(), a = rng() * TAU, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), l = Math.hypot(kx, ky), ph = rng() * TAU;
    if (l < 1) continue;
    const ax = kx / Math.pow(l, 1.6), ay = ky / Math.pow(l, 1.6);
    for (let i = 0; i < n; i++) { ca[i] = Math.cos(kx * i * T + ph); sa[i] = Math.sin(kx * i * T + ph); }
    for (let y = 0, o = 0; y < n; y++) {
      const cb = Math.cos(ky * y * T), sb = Math.sin(ky * y * T);
      for (let x = 0; x < n; x++, o++) { const c = ca[x] * cb - sa[x] * sb; gx[o] += c * ax; gy[o] += c * ay; }
    }
    yield;
  }
  let q = 0;
  for (let o = 0; o < n * n; o++) q += gx[o] * gx[o] + gy[o] * gy[o];
  q = (0.024 * n) / Math.sqrt(q / (n * n)); // Brennweite: die Linien ziehen sich gerade eben zusammen
  // vier Strahlen je Punkt (Ablenkung dazwischen gemittelt), jeder verteilt sein Licht auf vier Nachbarn
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const o = y * n + x, r = y * n + ((x + 1) & 255), u = ((y + 1) & 255) * n + x, d = ((y + 1) & 255) * n + ((x + 1) & 255);
      for (let k = 0; k < 4; k++) {
        const s = (k & 1) * 0.5, t = (k >> 1) * 0.5, a = (1 - s) * (1 - t), b = s * (1 - t), c = (1 - s) * t, e = s * t;
        const px = x + s + (gx[o] * a + gx[r] * b + gx[u] * c + gx[d] * e) * q + 1024, py = y + t + (gy[o] * a + gy[r] * b + gy[u] * c + gy[d] * e) * q + 1024;
        const i = Math.floor(px), j = Math.floor(py), fx = px - i, fy = py - j, i0 = i & 255, i1 = (i + 1) & 255, j0 = (j & 255) * n, j1 = ((j + 1) & 255) * n;
        h[j0 + i0] += (1 - fx) * (1 - fy); h[j0 + i1] += fx * (1 - fy); h[j1 + i0] += (1 - fx) * fy; h[j1 + i1] += fx * fy;
      }
    }
    if ((y & 15) === 15) yield;
  }
  const ton = new Uint8Array(1025), px = t.image.data;
  for (let i = 0; i <= 1024; i++) ton[i] = 255 * Math.pow(i / 1024, 0.8);
  for (let o = 0; o < n * n; o++) px[o] = ton[Math.max(0, Math.min(1024, (h[o] - 2) * 80 + 0.5)) | 0]; // (h / 4 − 0,5) / 3,2
  t.needsUpdate = true;
}

// Wasser und Eis (Mittel und Hoch; auf Niedrig gilt waterMaterial in world.js). Tiefe färbt, Schaum am Ufer und
// Glitzern wie bisher; dazu Wellen aus zwei wandernden Lagen, das Spiegelbild und die Schatten der Welt.
function seeMaterial(Sp) {
  const hoch = GFX.bloom;
  const v3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, Sonne.werte(true), {
      uTime: GFX.timeUniform, sunDir: { value: GFX.sunDir },
      uShallow: v3(0.12, 0.62, 0.62), uDeep: v3(0.02, 0.17, 0.34), uSkyC: v3(0.42, 0.66, 0.9),
      uSpec: v3(1.0, 0.92, 0.75), uFoam: v3(0.95, 0.98, 1.0), uWat: v3(0.55, 0.9, 0),
      uTon: Sonne.ton, uNetz: v3(0, 0, 0), uWelle: { value: Sp.welle }, uNetzTex: { value: Sp.netz }, uSpTex: Sp.uTex, uSpM: Sp.uM, uSp: Sp.uSp, uSpR: Sp.uSpR, uSpG: Sp.uSpG,
    }),
    vertexShader: `attribute float depth; varying float vDepth; varying vec3 vWorld; varying vec4 vSp; varying vec4 vSonne;
      uniform mat4 uSpM; uniform mat4 uSonneM;
      ${SONNE_WOLKEN}
      #include <fog_pars_vertex>
      void main(){ vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
        vSp = uSpM * wp; vSonne = uSonneM * wp; vSonne.w = wolkenLicht(vSonne.xy);
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec3 sunDir; varying float vDepth; varying vec3 vWorld; varying vec4 vSp; varying vec4 vSonne;
      uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSkyC; uniform vec3 uSpec; uniform vec3 uFoam; uniform vec3 uWat; uniform vec3 uTon; uniform vec3 uNetz;
      uniform sampler2D uWelle; uniform sampler2D uNetzTex; uniform sampler2D uSpTex; uniform vec4 uSp; uniform vec4 uSpR; uniform vec2 uSpG;
      ${SONNE_KERN}
      #include <fog_pars_fragment>
      ${LAVA_GLSL}
      // unscharf: ein paar versetzte Abfragen in einer verkleinerten Stufe – weich und ohne Kästchen
      vec3 spiegelWeich(vec2 uv, float stufe) {
        vec2 t = 0.8 * exp2(stufe) / uSpG;
        ${hoch ? `vec3 s = textureLod(uSpTex, uv, stufe).rgb * 0.28;
        s += textureLod(uSpTex, clamp(uv + vec2(t.x, t.y * 0.4), uSpR.xy, uSpR.zw), stufe).rgb * 0.18;
        s += textureLod(uSpTex, clamp(uv + vec2(-t.x * 0.4, t.y), uSpR.xy, uSpR.zw), stufe).rgb * 0.18;
        s += textureLod(uSpTex, clamp(uv - vec2(t.x, t.y * 0.4), uSpR.xy, uSpR.zw), stufe).rgb * 0.18;
        s += textureLod(uSpTex, clamp(uv - vec2(-t.x * 0.4, t.y), uSpR.xy, uSpR.zw), stufe).rgb * 0.18;
        return s;` : `return (textureLod(uSpTex, clamp(uv + vec2(t.x * 0.7, t.y * 0.5), uSpR.xy, uSpR.zw), stufe).rgb + textureLod(uSpTex, clamp(uv + vec2(-t.x * 0.7, t.y * 0.5), uSpR.xy, uSpR.zw), stufe).rgb
          + textureLod(uSpTex, clamp(uv - vec2(0.0, t.y * 0.8), uSpR.xy, uSpR.zw), stufe).rgb) / 3.0;`}
      }
      void main(){
        float d = vDepth;
        if (d < -0.02) discard;
        vec3 v = cameraPosition - vWorld;
        float dist = length(v);
        v /= dist;
        float sonne = 1.0, rand = sonneRand(vSonne.xy);
        if (rand < 1.0 && vSonne.z < 1.0) sonne = mix(sonneZelt3(vSonne.xyz, ${Sonne.groesse}.0), 1.0, rand);
        sonne *= vSonne.w;
        vec2 q = vWorld.xz;
        vec3 c;
        float a, k; // Deckkraft; Anteil des Spiegelbilds
        vec2 neig;  // Neigung der Oberfläche (verzerrt das Spiegelbild)
        vec3 netz = vec3(0.0); // Licht auf dem Grund, kommt am Ende dazu
        if (uWat.z > 1.5) { vec4 L = lava(q, d, uTime); c = L.rgb; a = L.a; k = 0.0; neig = vec2(0.0); } // Lava
        else if (uWat.z > 0.5) {
          // Eis: glatte Fläche mit trüben Einschlüssen, Risse an der Oberfläche und (versetzt) in der Tiefe,
          // verwehter Raureif. Zum Ufer hin geht es über dichten Reif weich in den Schnee über
          vec2 qt = q - v.xz / max(v.y, 0.2) * 0.3;
          float n = texture2D(uWelle, q * 0.031).b, n2 = texture2D(uWelle, q * 0.137 + 0.31).b;
          float tr = texture2D(uWelle, qt * 0.071 + 0.17).b;
          c = mix(uShallow, uDeep, smoothstep(0.0, 1.4, d));
          c *= 0.84 + 0.34 * tr;
          float cr = abs(sin(q.x * 0.47 + sin(q.y * 0.39) * 2.3) * sin(q.y * 0.53 + sin(q.x * 0.31) * 1.9));
          float cr2 = abs(sin(q.x * 1.31 - q.y * 0.87 + sin(q.y * 0.6) * 1.2));
          float riss = smoothstep(0.03, 0.0, cr) * 0.7 + smoothstep(0.018, 0.0, cr2) * 0.3 * smoothstep(0.2, 0.8, d);
          ${hoch ? `float ct = abs(sin(qt.x * 0.61 - sin(qt.y * 0.43) * 2.1) * sin(qt.y * 0.37 + sin(qt.x * 0.52) * 2.2));
          c = mix(c, uFoam, smoothstep(0.05, 0.0, ct) * 0.2 * smoothstep(0.1, 0.6, d));` : ''}
          float reif = smoothstep(0.54, 0.82, n * 0.62 + n2 * 0.38);
          c = mix(c, uFoam, max(riss, reif * 0.36));
          vec3 ton = mix(uTon, vec3(1.0), sonne);
          c *= ton;
          float fres = pow(1.0 - max(v.y, 0.0), 3.0);
          c = mix(c, uSkyC, fres * 0.45 * (1.0 - uSp.x));
          float spec = pow(max(dot(reflect(-sunDir, normalize(vec3((n2 - 0.5) * 0.12, 1.0, (tr - 0.5) * 0.12))), v), 0.0), 60.0);
          c += uSpec * spec * 0.6 * sonne * (1.0 - reif * 0.6);
          if (dist < 40.0) c += uSpec * smoothstep(0.9, 0.99, sin(q.x * 9.3) * sin(q.y * 8.1) * sin((q.x - q.y) * 5.7)) * 0.6 * sonne;
          float du = d + (n2 - 0.5) * 0.22 + (tr - 0.5) * 0.14; // ausgefranstes Ufer
          float rime = smoothstep(0.34, 0.08, du);
          c = mix(c, uFoam * ton, rime * 0.85);
          a = max(mix(uWat.x, uWat.y, smoothstep(0.0, 0.5, d)), rime) * smoothstep(0.0, 0.17, du);
          k = (uSp.y + uSp.z * fres) * (1.0 - rime * 0.9) * (1.0 - riss * 0.8) * (1.0 - reif * 0.55);
          neig = vec2(n2 - 0.5, tr - 0.5) * 0.25;
        } else {
          // zwei Wellenlagen ziehen in verschiedene Richtungen; in der Ferne glätten sie sich (kleinere Stufen)
          vec3 l1 = texture2D(uWelle, q * 0.083 + uTime * vec2(0.021, 0.014)).rgb - 0.5;
          vec3 l2 = texture2D(uWelle, q * 0.231 + uTime * vec2(-0.034, 0.027)).rgb - 0.5;
          neig = l1.xy + l2.xy * 0.75;
          float kamm = l1.z + l2.z * 0.7; // Höhe der Wellen
          vec3 n = normalize(vec3(-neig.x * 0.42, 1.0, -neig.y * 0.42));
          float nv = max(dot(n, v), 0.0), fres = pow(1.0 - nv, 4.0);
          c = mix(uShallow, uDeep, smoothstep(0.02, 1.15, d + kamm * 0.12));
          c *= mix(uTon, vec3(1.0), sonne);
          c = mix(c, uSkyC, fres * 0.55 * (1.0 - uSp.x));
          // Wellenkämme etwas heller
          c += (uShallow * 0.3 + 0.02) * smoothstep(0.12, 0.62, kamm) * mix(0.5, 1.0, sonne);
          float spec = pow(max(dot(reflect(-sunDir, n), v), 0.0), 160.0);
          float glit = smoothstep(0.2, 0.34, l1.z * l2.z * 4.0 * step(0.0, l1.z)) * smoothstep(0.35, 0.9, fract(l2.x * 7.0 + l1.y * 5.0 + uTime * 0.6));
          // Lichtnetz auf dem Grund (Kaustik), solange das Wasser flach ist; am äußersten Saum läuft es aus. Es liegt
          // dort, wo der Blick den Grund trifft – nicht auf der Oberfläche –, und die Wellen darüber lassen es zittern
          float flach = smoothstep(0.02, 0.16, d) * smoothstep(1.2, 0.2, d) * sonne;
          if (flach * uNetz.g > 0.002) {
            vec2 g = q - v.xz / max(v.y, 0.3) * d;
            vec2 g1 = g * 0.16 + uTime * vec2(0.017, 0.011) + neig * 0.035;
            ${hoch ? `// ein zweites Netz läuft dagegen und lässt die Linien aufblitzen und verlöschen; Rot, Grün und Blau brechen
            // verschieden stark (Farbsäume)
            vec2 g2 = g.yx * 0.137 + vec2(0.37, 0.71) + uTime * vec2(-0.015, 0.014) - neig.yx * 0.035, f = vec2(0.004, 0.0026);
            netz = vec3(texture2D(uNetzTex, g1 + f).r, texture2D(uNetzTex, g1).r, texture2D(uNetzTex, g1 - f).r) * (0.6 + 1.7 * texture2D(uNetzTex, g2).r);` : `netz = vec3(texture2D(uNetzTex, g1).r * 0.85);`}
            netz *= uNetz * flach;
          }
          // Schaum: schmaler, ausgefranster Saum am Ufer und dünne Linien, die zum Ufer wandern
          float wob = sin(uTime * 1.9 + q.x * 0.9 + q.y * 0.7), saum = d + kamm * 0.07 - wob * 0.012;
          float foam = smoothstep(0.1, 0.035, saum) * (0.8 + 0.2 * wob);
          float band = abs(fract(d * 3.4 - uTime * 0.2 + kamm * 0.35) - 0.5);
          foam = max(foam, smoothstep(0.1, 0.03, band) * smoothstep(0.62, 0.2, d) * smoothstep(-0.12, 0.3, l2.z + l1.z * 0.6) * 0.55);
          c += uSpec * spec * 2.6 * sonne + (uSpec * 0.5 + 0.5) * glit * (0.3 + fres) * sonne;
          c = mix(c, uFoam * mix(uTon * 0.5 + 0.5, vec3(1.0), sonne), foam * 0.9);
          a = mix(uWat.x * 0.66, uWat.y, smoothstep(0.0, 0.6, d));
          k = min((uSp.y + uSp.z * fres) * smoothstep(-0.02, 0.16, d), 0.94) * (1.0 - foam * 0.85) * (1.0 - min(spec * 2.0 + glit * 0.5, 0.85));
          // Saum läuft weich in den Sand aus, bevor das Gelände die Wasserfläche schneidet (sonst sähe man dessen Dreiecke)
          a = max(max(a, foam), k * uSp.x) * smoothstep(0.0, 0.1, d + kamm * 0.04);
          netz *= 1.0 - max(foam, k * uSp.x * 0.7);
        }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if (uSp.x > 0.0) {
          // Spiegelbild: liegt schon so vor, wie es auf dieses Ziel gehört (Mittel: fertig getönt, Hoch: linear)
          vec2 f = -v.xz / max(length(v.xz), 0.001);
          vec2 off = vec2(neig.x * f.y - neig.y * f.x, dot(neig, f)) * vec2(0.05, 0.1) * uSp.w / (0.6 + dist * 0.045);
          vec2 uv = clamp(vSp.xy / vSp.w + off, uSpR.xy, uSpR.zw);
          vec3 sp = uWat.z > 0.5 ? spiegelWeich(uv, ${hoch ? '2.4' : '2.0'}) * vec3(0.76, 0.89, 1.0) : textureLod(uSpTex, uv, 0.0).rgb;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, sp, k * uSp.x);
        }
        #include <fog_fragment>
        // Deckkraft schon eingerechnet (Mischung: Farbe + Grund · (1 − Deckkraft)), damit das Lichtnetz den Grund
        // darunter aufhellt, statt ihn zu überdecken
        gl_FragColor.rgb = gl_FragColor.rgb * gl_FragColor.a + netz * (1.0 - fogFactor);
      }`,
  });
  Licht.deckung(m); m.blendSrc = THREE.OneFactor;
  return m;
}

// ---------- SchirmAO: Verdeckung aus der Tiefe des Bildes (nur Hoch) ----------
// Horizont-Verfahren (GTAO) in halber Auflösung: Je Bildpunkt tasten zwei gedrehte Schnitte nach beiden Seiten,
// wie weit die Umgebung den Himmel verdeckt. Danach zweimal tiefenbewusst geglättet; beim Zusammensetzen
// (Post.comp) tiefenbewusst hochgerechnet. Himmel, Nebel, Wasser, Rauch und Leuchteffekte bleiben unberührt.
const SchirmAO = {
  an: false, rtA: null, rtB: null, m: null, glatt: null,
  staerke: 1.0,
  uP: { value: new THREE.Vector4() }, uZ: { value: new THREE.Vector4() }, uG: { value: new THREE.Vector4() },
  uAo: { value: new THREE.Vector4() }, tAo: { value: null }, tTiefe: { value: null },
  werte() { return this.an ? { tAo: this.tAo, tTiefe: this.tTiefe, uAo: this.uAo, uZ: this.uZ } : {}; }, // für Post.comp
  aufbau(vs) {
    this.an = true;
    const o = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false };
    this.rtA = new THREE.WebGLRenderTarget(4, 4, o);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, o);
    this.m = new THREE.ShaderMaterial({
      uniforms: { tTiefe: this.tTiefe, uP: this.uP, uZ: this.uZ, uG: this.uG }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform highp sampler2D tTiefe; uniform vec4 uP; uniform vec4 uZ; uniform vec4 uG;
        ${AO_TIEFE}
        // Ort im Kameraraum eines Bildpunkts (ganze Zahlen: sonst gäbe es auf flachen Hängen Streifen)
        vec3 ort(ivec2 p) {
          p = clamp(p, ivec2(0), ivec2(uG.xy) - 1);
          float z = uZ.x / (uZ.y - texelFetch(tTiefe, p, 0).x);
          return vec3(((vec2(p) + 0.5) * uG.zw * 2.0 - 1.0 + uP.zw) * uP.xy * z, -z);
        }
        void main(){
          ivec2 p0 = ivec2(gl_FragCoord.xy) * 2; // jeder zweite Bildpunkt
          vec3 P = ort(p0);
          float z0 = -P.z, rs = 0.5 * uZ.w / (uP.y * z0) * uG.y; // Umkreis in Bildpunkten
          if (z0 > uZ.z || rs < 2.5) { gl_FragColor = vec4(1.0, aoPack(z0), 1.0); return; }
          rs = min(rs, uG.y * 0.16);
          // Normale aus den Nachbarn, die auf derselben Fläche liegen
          vec3 l = P - ort(p0 - ivec2(1, 0)), r = ort(p0 + ivec2(1, 0)) - P, u = P - ort(p0 - ivec2(0, 1)), o = ort(p0 + ivec2(0, 1)) - P;
          if (p0.x < 1) l = r; else if (p0.x > int(uG.x) - 2) r = l; // am Bildrand fehlt ein Nachbar
          if (p0.y < 1) u = o; else if (p0.y > int(uG.y) - 2) o = u;
          vec3 N = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(u.z) < abs(o.z) ? u : o)), V = normalize(-P);
          float r1 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float r2 = fract(52.9829189 * fract(dot(gl_FragCoord.yx + 17.3, vec2(0.06711056, 0.00583715))));
          float sicht = 0.0, R2 = uZ.w * uZ.w;
          for (int s = 0; s < 2; s++) {
            float phi = (float(s) + r1) * 1.5707963;
            vec2 w = vec2(cos(phi), sin(phi));
            vec3 D = vec3(w, 0.0), od = D - V * dot(D, V), ax = normalize(cross(od, V)), pn = N - ax * dot(N, ax);
            float ln = max(length(pn), 0.0001), cn = clamp(dot(pn, V) / ln, 0.0, 1.0);
            float n = (dot(od, pn) < 0.0 ? -1.0 : 1.0) * acos(cn), sn = sin(n);
            float t0 = cos(n + 1.5707963), t1 = cos(n - 1.5707963), c0 = t0, c1 = t1;
            for (int i = 0; i < 3; i++) {
              float t = (float(i) + r2) / 3.0;
              ivec2 q = ivec2(round(w * (rs * (t * t * 0.8 + t * 0.2) + 1.6)));
              vec3 a = ort(p0 + q) - P, b = ort(p0 - q) - P;
              float la = dot(a, a) + 1e-5, lb = dot(b, b) + 1e-5;
              // kleiner Vorhalt (0,04): leicht gewölbter Boden verdeckt sich nicht selbst
              c0 = max(c0, mix(t0, dot(a, V) / sqrt(la) - 0.04, clamp(1.3 - 1.3 * la / R2, 0.0, 1.0)));
              c1 = max(c1, mix(t1, dot(b, V) / sqrt(lb) - 0.04, clamp(1.3 - 1.3 * lb / R2, 0.0, 1.0)));
            }
            float h0 = n + max(-acos(clamp(c1, -1.0, 1.0)) - n, -1.5707963), h1 = n + min(acos(clamp(c0, -1.0, 1.0)) - n, 1.5707963);
            sicht += ln * 0.25 * (2.0 * cn + 2.0 * (h0 + h1) * sn - cos(2.0 * h0 - n) - cos(2.0 * h1 - n));
          }
          gl_FragColor = vec4(clamp(sicht * 0.5, 0.0, 1.0), aoPack(z0), 1.0);
        }`,
    });
    this.glatt = new THREE.ShaderMaterial({
      uniforms: { tAo: { value: null }, uRicht: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tAo; uniform vec2 uRicht; varying vec2 vUv;
        ${AO_TIEFE}
        void main(){
          vec4 m = textureLod(tAo, vUv, 0.0);
          float z = aoWeite(m.yz), s = m.x * 0.3, g = 0.3, tol = 1.0 / (0.12 + z * 0.02);
          for (int i = 1; i < 3; i++) {
            float w = i == 1 ? 0.24 : 0.13;
            vec4 a = textureLod(tAo, vUv + uRicht * float(i), 0.0), b = textureLod(tAo, vUv - uRicht * float(i), 0.0);
            float wa = w * max(0.0, 1.0 - abs(aoWeite(a.yz) - z) * tol), wb = w * max(0.0, 1.0 - abs(aoWeite(b.yz) - z) * tol);
            s += a.x * wa + b.x * wb; g += wa + wb;
          }
          gl_FragColor = vec4(s / g, m.yz, 1.0);
        }`,
    });
  },
  groesse(w, h) {
    if (!this.an) return;
    this.rtA.setSize(Math.max(4, (w + 1) >> 1), Math.max(4, (h + 1) >> 1));
    this.rtB.setSize(this.rtA.width, this.rtA.height);
    this.uG.value.set(w, h, 1 / w, 1 / h);
  },
  // Aus Post.render, nach dem Bild und vor dem Zusammensetzen
  jeBild(cam, tiefe) {
    if (!this.an) return;
    const P = cam.projectionMatrix.elements, f = W.scene.fog;
    this.uAo.value.set(this.rtA.width, this.rtA.height, Licht.ohneAO ? 0 : this.staerke, 0);
    if (Licht.ohneAO) return;
    this.uP.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    this.uZ.value.set(-P[14] / 2, (1 - P[10]) / 2, Math.min(90, f.near + (f.far - f.near) * 0.6), 1.15); // Umkreis 1,15 m
    this.tTiefe.value = tiefe; this.tAo.value = this.rtA.texture;
    Post.pass(this.m, this.rtA);
    const g = this.glatt.uniforms;
    g.tAo.value = this.rtA.texture; g.uRicht.value.set(1 / this.rtA.width, 0);
    Post.pass(this.glatt, this.rtB);
    g.tAo.value = this.rtB.texture; g.uRicht.value.set(0, 1 / this.rtA.height);
    Post.pass(this.glatt, this.rtA);
  },
};
// Entfernung (m) verpackt in zwei Farbkanäle (16 Bit bis 200 m), damit Glätten und Hochrechnen Kanten erkennen
const AO_TIEFE = `
  vec2 aoPack(float z) { float v = clamp(z / 200.0, 0.0, 0.9999) * 255.0; return vec2(floor(v) / 255.0, fract(v)); }
  float aoWeite(vec2 p) { return (floor(p.x * 255.0 + 0.5) + p.y) / 255.0 * 200.0; }
`;
// Für Post.comp: AO zwischen den vier nächsten Punkten des kleinen Bilds, gewichtet nach Entfernung. deck: wie
// viel dort durchsichtige Dinge (Wasser, Rauch, Leuchten) schon überdecken – die werden nicht dunkler
const AO_MISCHEN = `
  uniform sampler2D tAo; uniform highp sampler2D tTiefe; uniform vec4 uAo; uniform vec4 uZ;
  ${AO_TIEFE}
  vec3 aoTon(vec3 c, float deck) {
    ivec2 p = ivec2(gl_FragCoord.xy), b = p / 2, e = min(b + 1, ivec2(uAo.xy) - 1);
    float z = uZ.x / (uZ.y - texelFetch(tTiefe, p, 0).x);
    if (z > uZ.z || deck > 0.99) return vec3(1.0);
    vec2 f = vec2(p - b * 2) * 0.5; // die AO gilt für jeden zweiten Bildpunkt, dazwischen wird gemischt
    vec3 a0 = texelFetch(tAo, b, 0).xyz, a1 = texelFetch(tAo, ivec2(e.x, b.y), 0).xyz;
    vec3 a2 = texelFetch(tAo, ivec2(b.x, e.y), 0).xyz, a3 = texelFetch(tAo, e, 0).xyz;
    vec4 w = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
    vec4 dz = abs(vec4(aoWeite(a0.yz), aoWeite(a1.yz), aoWeite(a2.yz), aoWeite(a3.yz)) - z);
    w = (w + 0.01) * max(vec4(0.002), 1.0 - dz / (0.12 + z * 0.025));
    float ao = dot(w, vec4(a0.x, a1.x, a2.x, a3.x)) / (w.x + w.y + w.z + w.w);
    // im prallen Licht zurückhaltender: AO nimmt vor allem dem Himmelslicht etwas weg
    float hell = max(max(c.r, c.g), c.b);
    ao = (1.0 - ao) * uAo.z * (1.0 - deck) * (1.0 - smoothstep(uZ.z * 0.5, uZ.z, z)) * mix(1.0, 0.62, smoothstep(0.35, 1.2, hell));
    return mix(vec3(1.0), vec3(0.16, 0.12, 0.24), min(ao, 0.6));
  }
`;

// ---------- Kontakt: weiche Schatten unter allem, was steht (Mittel) ----------
// Ein einziger Draw Call: je Figur, Truhe und Schrein ein kleines Netz, das im Vertex-Shader der Bodenhöhe folgt
// und darum an jedem Hang anliegt. Gegner werfen auf Mittel keinen echten Schatten: Sie bekommen dazu einen
// gerechneten (Kapsel in Sonnenrichtung) – scharf an den Füßen, weicher zum Kopf hin. Wo schon ein echter
// Schatten liegt, fällt er weg. Ersetzt die harten Scheiben unter den Gegnern.
// Auf Hoch macht das alles SchirmAO, und die Gegner werfen echte Schatten.
const Kontakt = {
  an: false, mesh: null, n: 0, cap: 0, ort: null, wurfA: null,
  aufbau() {
    const cap = this.cap = CONFIG.MAX_ENEMIES + 90, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1, 4, 5);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.ort = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.wurfA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aOrt', this.ort); g.setAttribute('aWurf', this.wurfA);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, forceSinglePass: true,
      // malnehmen statt überdecken: Farbe und Muster des Bodens bleiben erhalten
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
      uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), Sonne.werte(true), {
        uLauf: { value: new THREE.Vector4(0, 1, 1, 0.7) }, uEben: { value: -999 }, uTon: { value: new THREE.Vector3(0.5, 0.5, 0.6) },
      }),
      vertexShader: `attribute vec4 aOrt; attribute vec2 aWurf; uniform vec4 uLauf; uniform float uEben; uniform mat4 uSonneM;
        varying vec2 vP; varying vec4 vF; varying vec4 vSonne; varying vec2 vS;
        ${SONNE_WOLKEN}
        #include <fog_pars_vertex>
        ${GLSL_GROUND}
        void main(){
          // vP: Ort auf dem Boden (m) ab Mitte der Figur, x zeigt von der Sonne weg
          float r = aOrt.z, h = aWurf.x, R = r * 1.5 + 0.12;
          float c0 = aOrt.w * uLauf.z, c1 = c0 + min(h * uLauf.z, 0.8 + h * 0.75), b = 0.1 + h * 0.13;
          float hin = h > 0.0 ? max(R, c1 + r / uLauf.w + b) : R, quer = h > 0.0 ? max(R, r + b) : R;
          vP = vec2(mix(-R, hin, position.y + 0.5), position.x * 2.0 * quer);
          vec2 p = aOrt.xy + uLauf.xy * vP.x + vec2(-uLauf.y, uLauf.x) * vP.y;
          vF = vec4(c0, c1, b, r);
          vS = vec2(h, aWurf.y * (1.0 - smoothstep(0.1, 1.1, aOrt.w)));
          vec4 wp = vec4(p.x, max(groundH(p), uEben) + 0.05, p.y, 1.0);
          vSonne = uSonneM * wp; vSonne.w = wolkenLicht(vSonne.xy);
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec4 uLauf; uniform vec3 uTon; varying vec2 vP; varying vec4 vF; varying vec4 vSonne; varying vec2 vS;
        ${SONNE_KERN}
        #include <fog_pars_fragment>
        void main(){
          float r = vF.w, k = 1.0 - min(length(vP) / (r * 1.5 + 0.12), 1.0), s = 0.0;
          if (vS.x > 0.0) {
            float t = clamp((vP.x - vF.x) / max(vF.y - vF.x, 0.01), 0.0, 1.0), w = mix(0.07, vF.z, t);
            vec2 q = vec2((vP.x - mix(vF.x, vF.y, t)) * uLauf.w, vP.y);
            s = (1.0 - smoothstep(r * 0.8 - w, r * 0.8 + w, length(q))) * (1.0 - 0.45 * t) * vSonne.w;
            float rand = sonneRand(vSonne.xy);
            if (rand < 1.0) s *= mix(sonneAb(vSonne.xy, vSonne.z), 1.0, rand);
          }
          vec3 f = mix(vec3(1.0), uTon, s) * (1.0 - k * k * (3.0 - 2.0 * k) * vS.y);
          #ifdef USE_FOG
            f = mix(f, vec3(1.0), max(smoothstep(fogNear * 0.7, fogFar * 0.8, vFogDepth), ${Dunst.an ? 'vDunst.x' : '0.0'}));
          #endif
          gl_FragColor = vec4(f, 1.0);
        }`,
    });
    const mesh = this.mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false;
    W.scene.add(mesh);
    this.an = true;
  },
  karte(L) {
    if (!this.an) return;
    const u = this.mesh.material.uniforms, d = GFX.sunDir, l = Math.hypot(d.x, d.z) || 1, t = Sonne.ton.value;
    u.uLauf.value.set(-d.x / l, -d.z / l, l / d.y, d.y);
    // Auf Mittel liegt das Bild schon fertig getönt vor: Ton des Schattens für diesen Farbraum
    u.uTon.value.set(Math.pow(t.x, 0.5), Math.pow(t.y, 0.5), Math.pow(t.z, 0.5));
    // Zugefrorene Teiche: auf dem Eis, und nach ihm gezeichnet
    u.uEben.value = L.water.ice === 1 ? CONFIG.WATER_LEVEL + 0.01 : -999;
    this.mesh.renderOrder = L.water.ice === 1 ? 3.5 : 1;
    this.nass = L.water.ice === 1 ? -999 : CONFIG.WATER_LEVEL;
  },
  // r: Halbmesser, y: Höhe der Füße, h: Körperhöhe (0: wirft einen echten Schatten), a: Stärke am Fuß
  dazu(x, z, r, y, h, a) {
    if (this.n >= this.cap) return;
    const g = groundHeight(x, z), i = this.n;
    if (g < this.nass) return; // steht im Wasser
    this.n++;
    const o = this.ort.array, w = this.wurfA.array;
    o[i * 4] = x; o[i * 4 + 1] = z; o[i * 4 + 2] = r; o[i * 4 + 3] = Math.max(0, y - g);
    w[i * 2] = h; w[i * 2 + 1] = a;
  },
  // Vor dem Zeichnen: Held, Bosse, Truhen, Schreine (die Gegner meldet Enemies.render) und hochladen
  jeBild() {
    if (!this.an) return;
    if (G) {
      const p = G.player, a = App.alpha === undefined ? 1 : App.alpha;
      this.dazu(ilerp(p.px, p.x, a), ilerp(p.pz, p.z, a), 0.5, ilerp(p.py, p.y, a), 0, 0.5);
      for (const b of G.bosses) if (b.mesh.visible) this.dazu(b.mesh.position.x, b.mesh.position.z, b.r * 1.1, b.mesh.position.y, 0, 0.5);
      for (const c of G.chests) this.dazu(c.x, c.z, 0.95, -99, 0, 0.5);
      for (const s of G.shrines) this.dazu(s.x, s.z, 2.1, -99, 0, 0.42);
    } else if (App.state === 'title') {
      for (const id in Menu.heroes) { const h = Menu.heroes[id]; if (h.visible) this.dazu(h.position.x, h.position.z, 0.5, h.position.y, 0, 0.5); }
    }
    const n = this.n, m = this.mesh;
    m.visible = n > 0; m.geometry.instanceCount = n;
    if (n) {
      this.ort.updateRange.offset = 0; this.ort.updateRange.count = n * 4; this.ort.needsUpdate = true;
      this.wurfA.updateRange.offset = 0; this.wurfA.updateRange.count = n * 2; this.wurfA.needsUpdate = true;
    }
    this.n = 0;
  },
};

// ---------- eckenAO: Verdeckung je Ecke der Requisiten ----------
// Beim Laden, einmal je Modell: Das Modell wird grob gerastert, dann tastet jede Ecke 18 Richtungen ab. Wo
// Baumkronen, Mauern oder der Boden nahe sind, wird die Eckenfarbe dunkler (leicht ins Violette). Kostet im Spiel
// nichts. Liefert eine Fassung mit eigenen Farben; Positionen, Normalen und Index teilt sie mit dem Original.
const _eckenAO = new WeakMap(), _aoRicht = new Float64Array(54);
function eckenAO(g) {
  if (!Licht.an || !g || !g.isBufferGeometry || (g.userData && g.userData.ecken)) return g;
  const alt = _eckenAO.get(g);
  if (alt) return alt;
  const P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, I = g.index;
  if (!P || !N || !C || P.isInterleavedBufferAttribute || P.count > 9000 || g.morphAttributes.position) return g;
  if (!g.boundingBox) g.computeBoundingBox();
  if (!_aoRicht[1]) for (let i = 0; i < 18; i++) { const y = 1 - (2 * i + 1) / 18, r = Math.sqrt(1 - y * y), a = i * 2.399963; _aoRicht[i * 3] = Math.cos(a) * r; _aoRicht[i * 3 + 1] = y; _aoRicht[i * 3 + 2] = Math.sin(a) * r; }
  const b = g.boundingBox, L = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z), s = L / 24;
  if (!(L > 0.2)) return g;
  const x0 = b.min.x - s, y0 = b.min.y - s, z0 = b.min.z - s;
  const nx = Math.ceil((b.max.x - x0) / s) + 1, ny = Math.ceil((b.max.y - y0) / s) + 1, nz = Math.ceil((b.max.z - z0) / s) + 1;
  const V = new Uint8Array(nx * ny * nz), p = P.array, n = N.array, cnt = I ? I.count : P.count;
  for (let t = 0; t < cnt; t += 3) {
    const a = (I ? I.getX(t) : t) * 3, c = (I ? I.getX(t + 1) : t + 1) * 3, d = (I ? I.getX(t + 2) : t + 2) * 3;
    const ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
    const st = Math.max(1, Math.min(48, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)) / (s * 0.7))));
    for (let i = 0; i <= st; i++) {
      for (let j = 0; j <= st - i; j++) {
        const e = i / st, f = j / st;
        V[(Math.floor((p[a + 1] + uy * e + vy * f - y0) / s) * nz + Math.floor((p[a + 2] + uz * e + vz * f - z0) / s)) * nx + Math.floor((p[a] + ux * e + vx * f - x0) / s)] = 1;
      }
    }
  }
  const R = clamp(L * 0.4, 0.5, 1.8), st = Math.ceil(R / s), steht = b.min.y < 0.25 && b.min.y > -1.5; // steht auf dem Boden?
  const col = new Float32Array(P.count * 3), K = GFX.bloom ? 0.62 : 0.85, c = C.array, ci = C.itemSize;
  const D = _aoRicht, fern = new Float64Array(st + 1), nxy = nx * nz, grund = -y0 / s;
  for (let q = 1; q <= st; q++) fern[q] = 1 - q / (st + 1);
  for (let i = 0; i < P.count; i++) {
    const o = i * 3, ax = n[o], ay = n[o + 1], az = n[o + 2];
    // Startpunkt und Strahlen in Rasterschritten
    const px = (p[o] - x0) / s + ax * 1.2, py = (p[o + 1] - y0) / s + ay * 1.2, pz = (p[o + 2] - z0) / s + az * 1.2;
    let zu = 0, sum = 0;
    for (let k = 0; k < 54; k += 3) {
      const dx = D[k], dy = D[k + 1], dz = D[k + 2], w = ax * dx + ay * dy + az * dz;
      if (w < 0.1) continue;
      sum += w;
      for (let q = 1; q <= st; q++) {
        const y = py + dy * q;
        if (steht && y < grund) { zu += w * 0.55 * (0.4 + 0.6 * fern[q]); break; }
        const vx = Math.floor(px + dx * q), vy = Math.floor(y), vz = Math.floor(pz + dz * q);
        if (vx < 0 || vy < 0 || vz < 0 || vx >= nx || vy >= ny || vz >= nz) { if (!steht || dy >= 0) break; continue; }
        if (V[vy * nxy + vz * nx + vx]) { zu += w * (0.35 + 0.65 * fern[q]); break; }
      }
    }
    const a = sum ? Math.min(0.62, (zu / sum) * K) : 0;
    col[o] = c[i * ci] * (1 - a); col[o + 1] = c[i * ci + 1] * (1 - a * 1.04); col[o + 2] = c[i * ci + 2] * (1 - a * 0.86);
  }
  const f = new THREE.BufferGeometry();
  for (const k in g.attributes) if (k !== 'color') f.setAttribute(k, g.attributes[k]);
  f.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (I) f.setIndex(I);
  f.boundingBox = g.boundingBox; f.boundingSphere = g.boundingSphere;
  f.userData = Object.assign({}, g.userData, { ecken: true });
  _eckenAO.set(g, f);
  return f;
}

// Im Hauptbild oder im Spiegelbild zu sehen? (fürs Aussieben der Welt, wie boxInView)
function imBlick(b, o, margin) { return boxInView(b, o, margin) || (Spiegel.sicht && Spiegel.sieht(b, o, margin)); }

// ---------- Licht: hält alles zusammen ----------
const Licht = {
  an: false, ohneSpiegel: false, ohneAO: false, sparS: 0, zuletzt: 0, w: 0, h: 0, pr: 1,
  // Aus setupRenderer, vor dem ersten Material. Voraussetzung: Mittel oder Hoch und WebGL2
  aufbau(renderer) {
    if (!GFX.hq || !renderer.capabilities.isWebGL2 || !Sonne.aufbau()) return;
    this.an = true;
    Spiegel.aufbau();
    // Android kann der App im Hintergrund die Grafik entziehen. Kommt sie wieder, baut three.js alles neu auf – nur die
    // Abfrage des Spiegels nicht: Sie gehört zum alten Kontext und antwortete nie mehr. Und der Spiegel muss wieder
    // auf die erste Schattenkarte warten.
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      Sonne.bilder = 0; Spiegel.q2 = null; Spiegel.frei = true;
      if (W.water) Spiegel.frage(W.water);
    });
  },
  // Aus initWorld, wenn Licht, Himmel und Gras stehen und bevor die erste Karte gebaut wird
  welt() {
    if (!this.an) return;
    if (!GFX.bloom) {
      Kontakt.aufbau();
      // Horizont des Himmels: three.js rechnet die Nebelfarbe der Materialien fürs Schirmbild nach sRGB um. Die des
      // Himmels muss mit, sonst steht ferner Boden heller vor dunklerem Himmel (auf Hoch ist beides linear)
      this.himmel = new THREE.Color();
      W.sky.material.uniforms.fogC = { value: this.himmel };
    }
    if (W.grass) Sonne.gras(W.grass.material);
  },
  // Aus Warmup.run: Auch die Vollbild-Durchläufe (AO, Strahlen, Leuchten, Zusammensetzen) im Hintergrund übersetzen lassen, sonst
  // hielten sie das erste Bild auf. mats: die Materialien, auf die der Warmlauf wartet
  vorwaermen(mats) {
    if (!this.an || !GFX.bloom || !Post.ready || !mats) return;
    const R = W.renderer, q = Post.quad, alt = q.material;
    for (const m of [SchirmAO.m, SchirmAO.glatt, Strahlen.m, Strahlen.glatt, Leuchten.hell, Leuchten.runter, Leuchten.hoch, Post.comp]) {
      if (!m) continue;
      q.material = m;
      R.setRenderTarget(m === Post.comp ? Schaerfe.rt : Post.rtScene); // aufs Ziel kommt es an: Nur der Schirm bekommt Tonwertkurve und sRGB
      R.compile(Post.qScene, Post.qCam);
      mats.add(m);
    }
    q.material = alt;
  },
  // Aus setMap, wenn die neue Welt steht
  karte(L) {
    if (!this.an) return;
    const s = W.sun.color, h = W.hemi.color, a = W.sun.intensity * GFX.sunDir.y, b = W.hemi.intensity;
    // Im Schatten: Himmelslicht und die Schattenfarbe der Farbrampe
    const q = (k, i) => (h[k] * b + s[k] * W.sun.intensity * Rampe.schatten[i]) / (h[k] * b + s[k] * a);
    Sonne.ton.value.set(q('r', 0), q('g', 1), q('b', 2));
    const t = Sonne.ton.value, m = t.x * 0.3 + t.y * 0.55 + t.z * 0.15;
    Sonne.tonGras.value.set(t.x + (m - t.x) * 0.5, t.y + (m - t.y) * 0.5, t.z + (m - t.z) * 0.65);
    Sonne.wolke[3] = L.cloudShade || 0;
    if (this.himmel) this.himmel.copyLinearToSRGB(W.scene.fog.color);
    Sonne.boden(W.terrainMat);
    Kontakt.karte(L);
    Spiegel.karte(L);
  },
  groesse(w, h, pr) {
    if (!this.an) return;
    this.w = w; this.h = h; this.pr = pr;
    Spiegel.groesse(w, h, pr);
  },
  // Weiche Deckkraft im Alpha des Zwischenbilds sammeln (nur Hoch): 1 = undurchsichtig, darüber liegt etwas
  // Durchsichtiges davor, das die AO nicht verdunkeln soll
  deckung(m) {
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
  },
  // Neue Dinge in der Szene einmal ansehen: Wer bekommt Schatten ab, wer spiegelt sich?
  erfassen() {
    const C = W.scene.children;
    for (let i = 0; i < C.length; i++) { const o = C[i]; if (!o.userData.licht) { o.userData.licht = true; this.einordnen(o); } }
  },
  einordnen(root) {
    if (root.isLight || root === W.sky) { root.layers.enable(SPIEGEL_EBENE); return; }
    if (root.isInstancedMesh) {
      const m = root.material;
      if (!m.isMeshStandardMaterial || m.transparent) { if (GFX.bloom && m.transparent && m.blending === THREE.NormalBlending) this.deckung(m); return; }
      root.receiveShadow = true;
      // Kleinkram (Blumen, Pilze, Schilf) und die einfache Fassung ferner Gegner spiegeln sich nicht
      for (const t of Deco.types) if ((t.mesh === root || (t.lodMesh && t.lodMesh.includes(root))) && t.far <= 60) return;
      for (const k in Enemies.far) if (Enemies.far[k] && Enemies.far[k].mesh === root) return;
      root.layers.enable(SPIEGEL_EBENE);
      return;
    }
    if (typeof Menu !== 'undefined' && root === Menu.pedestal) root.traverse((o) => { if (o.isMesh) Sonne.boden(o.material); });
    root.traverse((o) => {
      const m = o.material;
      if (!m || Array.isArray(m)) return;
      if (GFX.bloom && m.transparent && m.blending === THREE.NormalBlending) this.deckung(m);
      if (!o.isMesh || o.userData.outline || m.transparent || !m.isMeshStandardMaterial) return;
      o.receiveShadow = true;
      o.layers.enable(SPIEGEL_EBENE);
    });
  },
  // Aus renderFrame, vor dem Hauptbild
  jeBild() {
    if (!this.an) return;
    const t = GFX.time, dt = clamp(t - this.zuletzt, 0, 0.1);
    this.zuletzt = t;
    Sonne.bilder++;
    this.erfassen();
    Kontakt.jeBild();
    Spiegel.jeBild(dt || 1 / 60);
  },

  // Sparen bei Last (aus trackFps), ohne einen Shader neu zu übersetzen. weniger() nimmt die erste Stufe, die gerade
  // etwas bringt, mehr() holt sie in umgekehrter Reihenfolge zurück; beide geben false, wenn nichts (mehr) zu tun
  // ist – dann ist die Auflösung an der Reihe. Weitere Stufen einfach in die Liste setzen.
  stufen: [
    { // Spiegelbild kleiner und seltener – nur, wenn gerade ein See im Bild ist, sonst brächte es nichts. Auch zurück
      // nur dann: Nur mit See im Bild zeigt eine gute Bildrate, dass Luft dafür da ist
      weniger() { return Licht.sparS < 2 && Spiegel.haeufig > 0.4 && this.setzen(1); },
      mehr() { return Licht.sparS > 0 && Spiegel.haeufig > 0.4 && this.setzen(-1); },
      setzen(d) { Licht.sparS += d; Spiegel.groesse(Licht.w, Licht.h, Licht.pr); return true; },
    },
    { // Umgebungsverdeckung aus (nur Hoch)
      weniger() { return SchirmAO.an && !Licht.ohneAO && (Licht.ohneAO = true); },
      mehr() { if (!Licht.ohneAO) return false; Licht.ohneAO = false; return true; },
    },
  ],
  // War eine Stufe kurz nach dem Zurückholen wieder zu viel, bleibt sie gesperrt: 90 s, dann 5, 15 … Minuten. So
  // springt das Bild auf Handys, die knapp daneben liegen, nicht ständig hin und her.
  weniger() {
    if (!this.an) return false;
    for (const s of this.stufen) {
      if (!s.weniger()) continue;
      if (GFX.time - s.hoch < 20) { s.fehl = (s.fehl || 0) + 1; s.bis = GFX.time + 30 * 3 ** Math.min(s.fehl, 4); }
      s.hoch = -99;
      return true;
    }
    return false;
  },
  mehr() {
    if (!this.an) return false;
    for (let i = this.stufen.length - 1; i >= 0; i--) {
      const s = this.stufen[i];
      if (!(s.bis > GFX.time) && s.mehr()) { s.hoch = GFX.time; return true; }
    }
    return false;
  },
};
