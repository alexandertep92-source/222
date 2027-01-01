'use strict';
// Arschhero – Grafik-Grundlagen: Renderer, Licht und Schatten, Materialien, Himmel,
// Leuchtpunkte (Glühen, Funken, Rauch) und Nachbearbeitung (Bloom) für die hohe Stufe.

const GFX = {
  hq: true,          // Standard-Materialien (sonst Lambert für schwache Handys)
  shadows: true,
  bloom: false,
  outline: true,     // dunkle Comic-Umrisse um Figuren (nicht auf Niedrig)
  time: 0,           // für Shader (Wind, Wasser)
  timeUniform: { value: 0 },
  sunDir: new THREE.Vector3(0.55, 0.75, 0.36).normalize(),
  fogColor: new THREE.Color(0xd2e5ef),   // leicht warmer Dunst; zugleich Horizontfarbe des Himmels
  focusUniform: { value: new THREE.Vector3(0, -999, 0) }, // Spielfigur (Brusthöhe): Deko davor wird ausgeblendet
  // Eigenes Sichtfeld-Culling (Deko-Kacheln, Geländestücke, Wolken): Kamera-Sichtfeld und -Ort dieses Bildes
  frustum: new THREE.Frustum(), camPos: new THREE.Vector3(), cullReady: false,
};

function setupRenderer(canvas) {
  const q = Settings.quality;
  GFX.hq = q !== 'low';
  GFX.shadows = q !== 'low';
  GFX.bloom = q === 'high';
  GFX.outline = q !== 'low';
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: !Schaerfe.waehlen() && q !== 'low' && !GFX.bloom, powerPreference: 'high-performance', stencil: false,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = GFX.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x9fd6ff);
  W.renderer = renderer;
  W.maxAniso = renderer.capabilities.getMaxAnisotropy();
  Farbton.waehlen(); // Farbtafel (farbton.js)
  Rampe.niedrig(); // Farbrampe im einfachen Lichtmodell (rampe.js)
  Netz.init(renderer); // Umgebungslicht (lichtnetz.js)
  Biege.init(); // Gras und Büsche weichen aus (wind.js)
  Schaerfe.aufbau(renderer); // Hochrechnung auf die Anzeige (schaerfe.js)
  Licht.aufbau(renderer); // weiche Schatten, Spiegelung, AO (light.js): vor dem ersten Material
  atmosAufbau(renderer); // Nebel mit Höhe, Leuchten (atmos.js): ebenfalls vor dem ersten Material
}

function setupLights(scene) {
  // Warmes Nachmittagslicht: kühler Himmel als Füllung, erdiger Rückstrahl vom Boden,
  // goldene Sonne – mehr Kontrast zwischen Licht- und Schattenseite als vorher
  const hemi = new THREE.HemisphereLight(0xb8d6ff, 0x62513a, 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffdcaa, 3.7);
  sun.position.copy(GFX.sunDir).multiplyScalar(90);
  scene.add(sun, sun.target);
  if (GFX.shadows) {
    sun.castShadow = true;
    const size = Settings.quality === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.set(size, size);
    const c = sun.shadow.camera;
    c.left = -32; c.right = 32; c.top = 32; c.bottom = -32; c.near = 10; c.far = 200;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3;
    if (Sonne.an) Sonne.licht(sun);
  }
  W.sun = sun; W.hemi = hemi;
  GFX.shadowRight = new THREE.Vector3(); GFX.shadowUp = new THREE.Vector3(); GFX.shadowC = new THREE.Vector3();
  updateShadowAxes();
}
// Achsen der Schattenkamera zum Einrasten am Texelraster; neu, wenn die Karte die Sonne versetzt (applyLook)
function updateShadowAxes() {
  const f = GFX.shadowC.copy(GFX.sunDir).negate();
  GFX.shadowRight.crossVectors(f, _up).normalize();
  GFX.shadowUp.crossVectors(GFX.shadowRight, f).normalize();
}

// Sichtfeld der Kamera für dieses Bild (nach dem Setzen der Kamera, vor dem Zeichnen). Das Seitenverhältnis
// wird hier schon nachgezogen, damit das Culling auch im ersten Bild nach dem Drehen des Handys stimmt.
const _cullM = new THREE.Matrix4();
function updateCullView() {
  const cam = W.camera;
  if (typeof View !== 'undefined' && View.h > 0) {
    const asp = View.w / View.h;
    if (Math.abs(cam.aspect - asp) > 1e-4) { cam.aspect = asp; cam.updateProjectionMatrix(); }
  }
  cam.updateMatrixWorld();
  _cullM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  GFX.frustum.setFromProjectionMatrix(_cullM);
  GFX.camPos.setFromMatrixPosition(cam.matrixWorld);
  GFX.cullReady = true;
}
// Liegt der Quader b[o..o+5] (minX, minY, minZ, maxX, maxY, maxZ) im Sichtfeld? margin (m) erweitert es.
// Je Ebene zählt nur die Ecke, die am weitesten auf der Innenseite liegt.
function boxInView(b, o, margin) {
  const planes = GFX.frustum.planes;
  for (let i = 0; i < 6; i++) {
    const p = planes[i], n = p.normal;
    const x = n.x > 0 ? b[o + 3] : b[o], y = n.y > 0 ? b[o + 4] : b[o + 1], z = n.z > 0 ? b[o + 5] : b[o + 2];
    if (n.x * x + n.y * y + n.z * z + p.constant < -margin) return false;
  }
  return true;
}

// Je Bild nach dem Setzen der Kamera: Sichtfeld und Culling der Welt; die Schattenkamera folgt dem Spieler
// (etwas in Blickrichtung vorgeschoben). Ihr Mittelpunkt rastet im Lichtraum auf ganze Schatten-Texel
// ein – sonst flimmern die Schattenkanten beim Laufen.
function updateSun(x, z) {
  const sun = W.sun, cam = W.camera;
  updateCullView();
  Spiegel.vorbereiten(); // Wasser im Bild? Dann zählt beim Aussieben auch das Sichtfeld des Spiegelbilds
  updateWorldCull();
  GFX.focusUniform.value.set(x, groundHeight(x, z) + 1.1, z);
  if (GFX.shadows) {
    // Vorschieben in Blickrichtung (nur waagerecht), damit vor dem Helden mehr Schatten liegt
    const e = cam.matrixWorld.elements, fl = Math.hypot(e[8], e[10]) || 1;
    const cx = x - (e[8] / fl) * 7, cz = z - (e[10] / fl) * 7;
    const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
    const c = GFX.shadowC.set(cx, groundHeight(x, z), cz);
    const R = GFX.shadowRight, U = GFX.shadowUp;
    const lr = Math.round(c.dot(R) / texel) * texel, lu = Math.round(c.dot(U) / texel) * texel, ld = c.dot(GFX.sunDir);
    // c = R·lr + U·lu + sunDir·ld (R, U, sunDir stehen senkrecht aufeinander)
    c.set(R.x * lr + U.x * lu + GFX.sunDir.x * ld, R.y * lr + U.y * lu + GFX.sunDir.y * ld, R.z * lr + U.z * lu + GFX.sunDir.z * ld);
    sun.target.position.copy(c);
    sun.position.set(c.x + GFX.sunDir.x * 90, c.y + GFX.sunDir.y * 90, c.z + GFX.sunDir.z * 90);
    if (Sonne.an) { Sonne.mx = lr; Sonne.my = lu; Sonne.jeBild(GFX.time); }
    updateDecoShadows(x, z);
  }
  Netz.jeBild(GFX.time);
  Biege.jeBild(x, z);
  drawDecoGlows(x, z);
  drawMapFx(x, z);
}

// ---------- Materialien ----------
// mat({ color, vertexColors, rough, metal, emissive, flat, rim }) – Standard-Material auf Mittel/Hoch,
// Lambert auf Niedrig. rim: heller Rand für Figuren (Comic-Look). art: Oberfläche (SURF_ARTEN in surface.js) für
// Teile ohne eigene Auszeichnung je Ecke; false: ganz ohne (Wolken, Splitter). rand: Stärke des Fresnel-Randlichts
// auf Mittel/Hoch (ohne Angabe aus rim).
function mat(o = {}) {
  const base = {};
  if (o.color !== undefined) base.color = o.color;
  if (o.vertexColors) base.vertexColors = true;
  if (o.emissive !== undefined) base.emissive = new THREE.Color(o.emissive);
  if (o.emissiveIntensity !== undefined) base.emissiveIntensity = o.emissiveIntensity;
  if (o.flat) base.flatShading = true;
  if (o.transparent) { base.transparent = true; base.opacity = o.opacity === undefined ? 1 : o.opacity; }
  if (o.map) base.map = o.map;
  if (o.side) base.side = o.side;
  let m;
  if (GFX.hq) {
    base.roughness = o.rough === undefined ? 0.78 : o.rough;
    base.metalness = o.metal === undefined ? 0 : o.metal;
    m = new THREE.MeshStandardMaterial(base);
  } else {
    m = new THREE.MeshLambertMaterial(base);
  }
  if (o.rim) addRim(m, o.rim === true ? 0.32 : o.rim, o.rand);
  if (o.art !== false) Surf.figur(m, o.art);
  return m;
}

// Heller Rand (Rim Light). Mit Oberflächen (Mittel/Hoch) zeichnet ihn Surf.figur (surface.js): Hier wird dann nur die
// Stärke gemerkt.
function addRim(m, strength, rand) {
  if (Surf.on && m.isMeshStandardMaterial) { m.userData.rand = rand === undefined ? strength * 2.6 : rand; return; }
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.rimStrength = { value: strength }; sh.uniforms.uRandN = { value: Surf.randN }; sh.uniforms.uTon = SURF_U.uTon;
    if (Netz.an) { // Umgebungslicht (lichtnetz.js)
      sh.uniforms.uNetz = Netz.uNetz;
      sh.vertexShader = NETZ_LV + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + NETZ_AUFRUF);
      sh.fragmentShader = 'varying vec4 vNetz;\n' + sh.fragmentShader.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>' + NETZ_LF);
    }
    // Niedrig: dieselbe gezeichnete Kante auf der Lichtseite in der Farbe der Karte, ohne Messung der Breite
    sh.fragmentShader = 'uniform float rimStrength; uniform vec4 uRandN; uniform vec4 uTon;\n' + SURF_TON + sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #if defined(AUGE_GLUT) && !defined(AUGE_IRIS)
        diffuseColor.rgb = gegnerTon(diffuseColor.rgb, uTon); // Gegner heben sich vom Boden der Karte ab (surface.js)
      #endif`).replace('#include <tonemapping_fragment>', `
      #if NUM_DIR_LIGHTS > 0
        gl_FragColor.rgb += uRandN.rgb * (rimStrength * smoothstep(0.46, 0.26, abs(dot(normal, normalize(vViewPosition)))) * smoothstep(0.0, 0.5, dot(normal, directionalLights[0].direction)) * smoothstep(42.0, 16.0, vViewPosition.z));
      #endif
      #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => 'rim' + (prev ? '+' : '');
}

// ---------- Durchblick ----------
// Gerastert ausgeblendet wird, was der Kamera zu nahe kommt oder in einer Röhre um die Sichtlinie
// Kamera → Spielfigur steht. So verdecken Bäume, Büsche, Ruinen, Schreine und Bosse nie die Spielfigur.
// Braucht im Fragment-Shader uFocus und vWPos.
const SEE_FRAG = `
      {
        float camD = distance(vWPos, cameraPosition);
        float keep = smoothstep(3.0, 7.5, camD);
        // Sichtlinie: nur zwischen Kamera und Figur (t < 1), zur Figur hin auslaufend
        vec3 cf = uFocus - cameraPosition;
        float t = dot(vWPos - cameraPosition, cf) / max(dot(cf, cf), 0.0001);
        float lineD = distance(vWPos, cameraPosition + cf * clamp(t, 0.0, 1.0));
        keep = min(keep, max(smoothstep(1.3, 2.3, lineD), smoothstep(0.86, 1.0, t)));
        float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (keep < dith) discard;
      }`;
const SEE_VERT = `
      {
        vec4 wq = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq;
        #endif
        vWPos = (modelMatrix * wq).xyz;
      }`;
// Durchblick für ein ganzes Modell (Boss, Schrein), dessen Materialien ihm allein gehören. Vorhandene
// Shader-Änderungen (Randlicht) bleiben. Konturen: addOutline(root, width, true).
function seeThrough(root) {
  const seen = new Set(), auf = root.userData.auf;
  root.traverse((o) => {
    const m = o.isMesh && !o.userData.outline ? o.material : null;
    if (!m || Array.isArray(m) || m.transparent || m.isShaderMaterial || seen.has(m)) return;
    seen.add(m);
    if (m.userData.see) return;
    m.userData.see = true;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.uFocus = GFX.focusUniform;
      sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + SEE_VERT);
      let f = 'uniform vec3 uFocus;\nvarying vec3 vWPos;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + SEE_FRAG + (auf ? AUF_WELT : ''));
      // zerfällt nach dem Sieg (aufloesen.js)
      if (auf) { Object.assign(sh.uniforms, auf); f = 'uniform vec4 uAuf; uniform vec3 uAufFarbe;\n' + AUF_GLSL + f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + AUF_GLUT); }
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => key + '|durch' + (auf ? 'auf' : '');
  });
  return root;
}

// ---------- Umrisse (Comic-Look) ----------
// Dunkle Kontur um Helden, Gegner, Bosse und Truhen: eine aufgeblähte Kopie, von der nur
// die Rückseiten gezeichnet werden. Die Breite gilt in Welteinheiten, egal wie groß oder
// verzerrt ein Teil skaliert ist. Funktioniert für einzelne Meshes und InstancedMesh.
// see: Kontur verschwindet mit dem Modell, wenn es die Spielfigur verdeckt (siehe seeThrough).
const _outlineMats = {};
function outlineMaterial(width, see, auf) {
  const key = width.toFixed(3) + (see ? 's' : '');
  if (!auf && _outlineMats[key]) return _outlineMats[key];
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(0x1c1430) }, width: { value: width } }]),
    vertexShader: `uniform float width;
      ${see ? 'varying vec3 vWPos;' : ''}
      #include <common>
      #include <fog_pars_vertex>
      void main(){
        vec3 objectNormal = normal;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          mat3 im = mat3(instanceMatrix);
          objectNormal /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
          objectNormal = im * objectNormal;
          p = instanceMatrix * p;
        #endif
        ${see ? 'vWPos = (modelMatrix * p).xyz;' : ''}
        vec4 mvPosition = modelViewMatrix * p;
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * width;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 color;
      ${see ? 'uniform vec3 uFocus;\nvarying vec3 vWPos;' : ''}
      ${auf ? 'uniform vec4 uAuf;' + AUF_GLSL : ''}
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        ${see ? SEE_FRAG : ''}
        ${auf ? AUF_WELT + 'if (aufG < 0.35) discard;' : ''}
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  if (see) m.uniforms.uFocus = GFX.focusUniform;
  if (auf) m.uniforms.uAuf = auf.uAuf; else _outlineMats[key] = m;
  return m;
}
// Hängt an jedes undurchsichtige Teil eines Modells eine Kontur. Winzige Teile (Augen, Knöpfe)
// bleiben ohne, sonst wirken sie verschmiert. Mehrfacher Aufruf ergänzt nur neue Teile.
function addOutline(root, width, see) {
  if (!GFX.outline) return;
  root.updateMatrixWorld(true);
  const list = [], ws = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.outline || o.userData.hasOutline) return;
    const m = o.material;
    if (!m || Array.isArray(m) || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial || !m.visible) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    o.getWorldScale(ws);
    if (o.geometry.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) < 0.09) return;
    list.push(o);
  });
  const om = outlineMaterial(width, see, root.userData.auf);
  for (const o of list) {
    const ol = new THREE.Mesh(o.geometry, om);
    ol.userData.outline = true;
    ol.raycast = () => {};
    o.add(ol);
    o.userData.hasOutline = true;
  }
}

// Wind: wiegt Bäume und Büsche sanft (nur Vertex-Shader, Schatten bleiben ruhig).
// Dazu der Durchblick auf die Spielfigur (SEE_FRAG).
// far (m): Exemplare schrumpfen auf den letzten 12 m vor dieser Entfernung zur Kamera weich weg – so
// tauchen kleine Dinge, deren Deko-Kachel gerade dazukommt oder wegfällt, nie schlagartig auf.
// Windstärke und Reichweite sind Uniforms: Baum, Busch, Schilf, Stein und Haus teilen sich ein Programm
function addWind(m, amount, far, druck) {
  const farU = { value: new THREE.Vector4(far || 1e6, 12, amount, druck || 0) };
  // Mit Oberflächen (surface.js) ist vWPos die Ruhelage vor dem Wiegen: Das Muster klebt so am Baum
  const rest = Surf.on ? SEE_VERT : '', biegen = Biege.an && !!rest;
  m.userData.wiegt = amount > 0; // decoMesh gibt solchen Formen aWind mit
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = GFX.timeUniform;
    sh.uniforms.uFocus = GFX.focusUniform;
    sh.uniforms.uFar = farU;
    sh.uniforms.uWind = Wind.u;
    if (biegen) { sh.uniforms.uBiege = Biege.uT; sh.uniforms.uBiegeM = Biege.uM; }
    sh.vertexShader = 'uniform float uTime;\nuniform vec4 uFar;\nattribute vec4 aWind;\nvarying vec3 vWPos;\n' + WIND_GLSL + (biegen ? BIEGE_GLSL : '') + sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>${rest}
      #ifdef USE_INSTANCING
        vec2 wp = instanceMatrix[3].xz; vec3 wx = instanceMatrix[0].xyz, wz = instanceMatrix[2].xyz;
      #else
        vec2 wp = vec2(0.0); vec3 wx = vec3(1.0, 0.0, 0.0), wz = vec3(0.0, 0.0, 1.0);
      #endif
      if (uFar.z > 0.0) {${WIND_WIEGEN}
        ${biegen ? `if (uFar.w > 0.0) {
          vec3 bi = biege(vWPos.xz) * (uFar.w * smoothstep(0.0, 0.8, position.y));
          zug += vec3(bi.x, -0.5 * bi.z * position.y, bi.y);
        }` : ''}
        transformed += vec3(dot(wx, zug), zug.y, dot(wz, zug)) / dot(wx, wx) + objectNormal * zittern;
      }
      #ifdef USE_INSTANCING
        transformed *= 1.0 - smoothstep(uFar.x - uFar.y, uFar.x, distance(wp, cameraPosition.xz));
      #endif`).replace('#include <project_vertex>', '#include <project_vertex>' + (rest ? '' : SEE_VERT));
    sh.fragmentShader = 'uniform vec3 uFocus;\nvarying vec3 vWPos;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + SEE_FRAG);
    if (!Surf.on) { // Niedrig: Zweigkarten der Pflanzen (LAUB_SCHNITT, surface.js); sonst macht das Surf.props
      sh.vertexShader = 'attribute vec4 aKante;\nvarying vec4 vKante;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKante = aKante;');
      sh.fragmentShader = 'varying vec4 vKante;\n' + LAUB_PARS + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + LAUB_SCHNITT).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= blattTon;');
    }
  };
  m.customProgramCacheKey = () => 'wind';
  Surf.props(m); // Relief, Rauheit und Durchlicht nach Art des Teils (surface.js)
}

// ---------- Prozedurale Texturen ----------
function canvasTexture(size, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  const t = new THREE.CanvasTexture(c);
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat, opts.repeat); }
  t.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = Math.min(2, W.maxAniso || 1); // 8 kostete auf Niedrig (Boden) ein Fünftel der Bildzeit
  return t;
}
// Feine Grasstruktur für den Boden (hell um 1.0, wird mit den Bodenfarben multipliziert)
function groundDetailTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = 'rgb(232,232,232)';
    ctx.fillRect(0, 0, s, s);
    const rng = mulberry32(5);
    for (let i = 0; i < 2600; i++) {
      const x = rng() * s, y = rng() * s, l = 2 + rng() * 5, a = -Math.PI / 2 + (rng() - 0.5) * 0.9;
      const v = 190 + Math.floor(rng() * 65);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 1 + rng();
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const x = rng() * s, y = rng() * s, r = 6 + rng() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.12 + rng() * 0.1})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }, { repeat: 70 });
}
// Weiche, leicht wolkige Rauchflocke (für Staub, Rauch und Puffs)
function puffTexture() {
  return canvasTexture(64, (ctx, s) => {
    const rng = mulberry32(31);
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU, d = i ? s * 0.17 : 0, x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d, r = s * (i ? 0.2 + rng() * 0.07 : 0.3);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.55, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }
  });
}
// Blatt für fallendes Laub: Umriss mit Stiel und Mittelrippe (weiß, wird je Teilchen eingefärbt)
function leafTexture() {
  return canvasTexture(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.translate(s / 2, s / 2);
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42);
    ctx.bezierCurveTo(s * 0.34, -s * 0.22, s * 0.3, s * 0.2, 0, s * 0.34);
    ctx.bezierCurveTo(-s * 0.3, s * 0.2, -s * 0.34, -s * 0.22, 0, -s * 0.42);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,160,160,1)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.36); ctx.lineTo(0, s * 0.45); ctx.stroke();
    ctx.lineWidth = 1.2;
    for (const k of [-0.16, 0, 0.16]) { ctx.beginPath(); ctx.moveTo(0, s * k); ctx.lineTo(s * 0.16, s * (k - 0.1)); ctx.moveTo(0, s * k); ctx.lineTo(-s * 0.16, s * (k - 0.1)); ctx.stroke(); }
  }, { srgb: false });
}
function softDotTexture() {
  return canvasTexture(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  });
}
// Hieb-Bogen: hell an der Außenkante, ausfransend nach innen und zu den Enden. Unter dem weißen Grat liegt Blau: So
// bleibt der Hieb auch auf Schnee zu sehen
function slashTexture() {
  return canvasTexture(128, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const u = x / (s - 1), v = 1 - y / (s - 1); // u entlang des Bogens, v von innen (0) nach außen (1)
        const edge = Math.pow(v, 2.4), ends = smoothstep(0, 0.42, u) * smoothstep(1, 0.58, u);
        const a = clamp(edge * ends * 1.35, 0, 1);
        const i = (y * s + x) * 4;
        const w = smoothstep(0.74, 0.86, v) * (1 - 0.8 * smoothstep(0.93, 0.98, v));
        img.data[i] = lerp(48, 255, w); img.data[i + 1] = lerp(130, 255, w); img.data[i + 2] = 255; img.data[i + 3] = a * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

// ---------- Himmel ----------
// Farben, Sonnenschein, Mond und Sterne stellt die Karte ein (applyLook in world.js).
// extra: x Sonnenschein, y Mond, z Sterne
function buildSkyDome(scene) {
  const geo = new THREE.SphereGeometry(250, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x1f6fd6) }, mid: { value: new THREE.Color(0x6db8f2) },
      bottom: { value: new THREE.Color(0xcbe8fb) }, sunDir: { value: GFX.sunDir },
      // Horizont = Nebelfarbe (dasselbe Farbobjekt): Gelände und Himmel gehen nahtlos ineinander über
      fogC: { value: W.scene.fog ? W.scene.fog.color : GFX.fogColor },
      sunC: { value: new THREE.Color().setRGB(1.0, 0.93, 0.75) }, moonDir: { value: new THREE.Vector3(0.3, 0.13, -0.95).normalize() },
      extra: { value: new THREE.Vector4(1, 0, 0, 0) }, uTime: GFX.timeUniform, uDunst: { value: Dunst.w },
      uBerg: { value: new THREE.Vector4() }, bergA: { value: new THREE.Color() }, bergB: { value: new THREE.Color() },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 fogC; varying vec3 vDir;
      uniform vec3 sunC; uniform vec3 moonDir; uniform vec4 extra; uniform float uTime;
      uniform vec4 uBerg; uniform vec3 bergA; uniform vec3 bergB; // Gipfelhöhe, zackig 0…1, Schnee 0…1; hintere und vordere Kette
      // Ferne Berge: eine Kette als Umriss rund um die Karte (a: Himmelsrichtung; nur halbe Frequenzen, damit er sich
      // schließt), jeder Gipfel mit Licht- und Schattenseite
      vec3 kette(vec3 c, float a, float y, float s, float hoch, vec3 farbe, float seite) {
        float u = a * 3.5 + s + sin(a * 2.0 + s * 3.0) * 0.6, v = a * 8.5 + s * 5.0 + sin(a * 5.0 + s) * 0.5;
        float g = 1.0 - abs(sin(u)), k = 1.0 - abs(sin(v)), cu = cos(u), cv = cos(v);
        float h = mix(cu * cu, g * (0.45 + 0.55 * g), uBerg.y) * 0.66 + mix(cv * cv, k, uBerg.y) * 0.2
          + (1.0 - abs(sin(a * 22.5 + s + sin(a * 9.0) * 0.8))) * 0.07 * uBerg.y + 0.1 + sin(a + s * 2.0) * 0.07;
        h *= hoch * (1.0 - extra.y * 0.8 * smoothstep(0.86, 0.985, dot(normalize(vDir), moonDir))); // ein Tal unter dem Mond
        float m = smoothstep(h + 0.0012, h - 0.0012, y), tief = h - y;
        float hang = sin(2.0 * u + tief * 26.0 * sin(v + s)) + 0.6 * sin(2.0 * v + tief * 60.0);
        vec3 b = farbe * (1.0 + 0.24 * clamp(hang * 2.0, -1.0, 1.0) * seite);
        b = mix(b, vec3(0.92, 0.95, 1.0) * (0.86 + 0.14 * clamp(hang * 2.0, -1.0, 1.0) * seite), uBerg.z * 0.85 * smoothstep(-0.012, 0.012, y - hoch * (0.56 + 0.12 * k)));
        return mix(c, b, m);
      }
      ${Dunst.an ? 'uniform vec4 uDunst[8];' + (GFX.bloom ? '' : BILDTON_MITTEL) : ''}
      void main(){
        float y = vDir.y;
        vec3 dir = normalize(vDir);
        vec3 c = mix(bottom, mid, smoothstep(-0.05, 0.2, y));
        c = mix(c, top, smoothstep(0.2, 0.9, y));
        float s = max(dot(dir, sunDir), 0.0);
        c += sunC * (pow(s, 900.0) * 2.5 + pow(s, 40.0) * 0.35 + pow(s, 6.0) * 0.12) * extra.x;
        float moonA = 0.0;
        vec3 moonC = vec3(0.0);
        if (extra.y > 0.0) {
          // Mond: Scheibe mit leichten Flecken und weitem, kühlem Hof
          float m = dot(dir, moonDir);
          vec3 mr = dir - moonDir * m;
          float spot = sin(mr.x * 700.0 + 1.3) * sin(mr.y * 650.0) * sin(mr.z * 690.0 + 0.4);
          moonA = smoothstep(0.99925, 0.99945, m);
          moonC = vec3(1.0, 0.96, 0.86) * (1.25 - 0.12 * smoothstep(0.2, 0.8, spot));
          c += vec3(0.45, 0.48, 0.85) * (pow(max(m, 0.0), 300.0) * 0.5 + pow(max(m, 0.0), 24.0) * 0.18) * extra.y;
        }
        if (extra.z > 0.0) {
          // Sterne: zufällige Punkte im oberen Himmel, die leise funkeln
          vec2 g = vec2(atan(dir.z, dir.x) * 95.0, dir.y * 160.0);
          vec2 id = floor(g), f = fract(g) - 0.5;
          float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
          vec2 o = vec2(fract(h * 13.7), fract(h * 71.3)) - 0.5;
          float st = step(0.93, h) * smoothstep(0.17, 0.0, length(f - o * 0.6));
          st *= 0.55 + 0.45 * sin(uTime * (1.5 + h * 3.0) + h * 40.0);
          c += vec3(0.85, 0.88, 1.0) * st * extra.z * smoothstep(0.08, 0.35, y);
        }
        if (y > -0.02 && y < uBerg.x) {
          float a = atan(dir.z, dir.x), seite = clamp((dir.x * sunDir.z - dir.z * sunDir.x) * 2.5, -1.0, 1.0);
          c = kette(c, a, y, 1.7, uBerg.x, bergA, seite);
          c = kette(c, a, y, 4.1, uBerg.x * 0.72, bergB, seite);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        // wie fog_fragment der Materialien (nach der Farbraum-Umrechnung), damit der Ton exakt passt
        ${Dunst.an ? `// zur Sonne hin leuchtet der Dunst (wie dunstSonne in atmos.js); feines Rauschen gegen Farbstufen
        vec3 dunstC = mix(fogC, uDunst[3].rgb, pow(max(dot(dir, uDunst[2].xyz), 0.0), uDunst[3].w) * uDunst[2].w);
        gl_FragColor.rgb = mix(dunstC, gl_FragColor.rgb, smoothstep(-0.03, uDunst[4].z, y));
        ${GFX.bloom ? '' : 'gl_FragColor.rgb = bildton(gl_FragColor.rgb);'}
        gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;`
          : 'gl_FragColor.rgb = mix(fogC, gl_FragColor.rgb, smoothstep(-0.03, 0.22, y));'}
        // der Mond scheint durch den Dunst am Horizont
        gl_FragColor.rgb = mix(gl_FragColor.rgb, moonC, moonA * extra.y);
      }`,
  });
  const sky = new THREE.Mesh(geo, m);
  sky.renderOrder = 20; // nach der Welt (rechnet nur, wo noch Himmel zu sehen ist), vor Leuchtring und Held (HERO_ORDER)
  sky.frustumCulled = false;
  scene.add(sky);
  return sky;
}

// ---------- Leuchtpunkte: Glühen (additiv) und weiche Partikel (Rauch, Staub) ----------
class PointCloud {
  constructor(cap, additive) {
    this.cap = cap; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 4);
    this.size = new Float32Array(cap);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { map: { value: GFX.dotTex }, scale: { value: 300 } };
    const weich = Sonne.an, schein = additive && Dunst.an; // Rauch und großer Schein laufen am Boden weich aus, Schein behält seine Farbe (atmos.js)
    const m = new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({}, THREE.UniformsLib.fog, this.uniforms, weich ? Object.assign({ uTime: GFX.timeUniform }, additive ? {} : { uWolkeTex: { value: Sonne.wolkeTex } }, groundUniforms()) : {}),
      transparent: true, depthWrite: false, fog: true,
      vertexShader: `attribute float size; attribute vec4 color; varying vec4 vCol; uniform float scale;
        #include <fog_pars_vertex>
        ${weich ? GLSL_GROUND + WEICH_VERT : ''}
        void main(){
          vCol = color;
          ${weich ? 'weich(position, size);' : ''}
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * scale / max(-mvPosition.z, 0.5);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vCol;
        #include <fog_pars_fragment>
        ${weich ? (additive ? WEICH_SCHEIN : WEICH_FRAG) : ''}
        void main(){
          vec4 t = texture2D(map, gl_PointCoord);
          ${weich ? 't.a *= weich();' : ''}
          gl_FragColor = vec4(vCol.rgb, vCol.a * t.a);
          ${additive && GFX.bloom ? `// Auf Hoch wird im Licht gemischt, nicht im fertigen Bild: kräftigere Farbe, heller Kern, weicher Rand
          float k = t.a * t.a;
          gl_FragColor = vec4(mix(vCol.rgb * (0.7 + 0.3 * vCol.rgb), vec3(1.0, 0.93, 0.8), k * 0.35) * (1.0 + 1.9 * k), vCol.a * k * 1.15);` : ''}
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          ${schein ? SCHEIN_ENDE : '#include <fog_fragment>'}
        }`,
    }, schein ? SCHEIN_MISCHUNG : { blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.uniforms.map = this.uniforms.map; m.uniforms.scale = this.uniforms.scale;
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 5 : 4;
    this.geo = g;
    W.scene.add(this.points);
  }
  begin() { this.n = 0; }
  add(x, y, z, size, r, g, b, a) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 4] = r; this.col[i * 4 + 1] = g; this.col[i * 4 + 2] = b; this.col[i * 4 + 3] = a;
    this.size[i] = size;
  }
  end() {
    this.geo.setDrawRange(0, this.n);
    // Nur die benutzten Punkte hochladen; bei 0 Punkten gar nichts (count 0 hieße in WebGL2 „alles“)
    if (this.n === 0) return;
    const at = this.geo.attributes;
    for (let i = 0; i < 3; i++) {
      const a = at[PointCloud.keys[i]];
      a.updateRange.offset = 0; a.updateRange.count = this.n * a.itemSize;
      a.needsUpdate = true;
    }
  }
}
PointCloud.keys = ['position', 'color', 'size'];

// ---------- Nachbearbeitung (nur Grafikstufe Hoch) ----------
const Post = {
  ready: false,
  init() {
    const r = W.renderer;
    const type = r.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { type, samples: r.capabilities.isWebGL2 ? 4 : 0 });
    // Tiefe des Bildes für die Umgebungsverdeckung (SchirmAO in light.js)
    if (Licht.an) this.rtScene.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    Leuchten.aufbau(vs, type); // Schein um alles, was heller als Weiß ist (atmos.js)
    if (Licht.an) { SchirmAO.aufbau(vs); Strahlen.aufbau(vs); }
    this.comp = new THREE.ShaderMaterial({
      uniforms: Object.assign({ tex: { value: null }, bloom: { value: null }, uHell: Leuchten.uHell }, SchirmAO.werte(), Strahlen.werte(), Bildton.werte(), { uLut: Farbton.uLut }), vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tex; uniform sampler2D bloom; uniform vec3 uHell; varying vec2 vUv;
        ${SchirmAO.an ? AO_MISCHEN : ''}
        ${Strahlen.an ? STRAHLEN_MISCHEN : ''}
        ${BILDTON}
        ${Farbton.an && !Farbton.inSchaerfe ? FARBTON_GLSL : ''}
        void main(){
          vec4 s = texture2D(tex, vUv);
          ${SchirmAO.an ? 'if (uAo.z > 0.0) s.rgb *= aoTon(s.rgb, clamp(s.a - 1.0, 0.0, 1.0));' : ''}
          ${Strahlen.an ? 'if (uStrahlLicht.w > 0.0) s.rgb = strahlen(s.rgb, vUv, uZ.x / (uZ.y - texelFetch(tTiefe, ivec2(gl_FragCoord.xy), 0).x));' : ''}
          vec3 c = s.rgb + texture2D(bloom, vUv).rgb * uHell.z;
          vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * uTon.z;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb = bildton(gl_FragColor.rgb);
          ${Farbton.an && !Farbton.inSchaerfe ? 'gl_FragColor.rgb = farbton(gl_FragColor.rgb);' : ''}
        }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp);
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.ready = true;
  },
  resize(w, h, pr) {
    if (!this.ready) return;
    const W2 = Math.max(4, Math.round(w * pr)), H2 = Math.max(4, Math.round(h * pr));
    this.rtScene.setSize(W2, H2);
    Leuchten.groesse(W2, H2); Strahlen.groesse(W2, H2);
    SchirmAO.groesse(W2, H2);
  },
  pass(m, target) { this.quad.material = m; W.renderer.setRenderTarget(target); W.renderer.render(this.qScene, this.qCam); },
  render(scene, camera) {
    const r = W.renderer;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    SchirmAO.jeBild(camera, this.rtScene.depthTexture);
    Strahlen.jeBild(camera, this.rtScene.depthTexture);
    this.comp.uniforms.bloom.value = Leuchten.jeBild(this.rtScene.texture);
    this.comp.uniforms.tex.value = this.rtScene.texture;
    this.pass(this.comp, Schaerfe.an ? Schaerfe.rt : null);
  },
};

function renderFrame() {
  if (W.renderer.getContext().isContextLost()) return; // Grafikspeicher gerade entzogen: three.js würde mitten im Bild scheitern
  Farbton.jeBild(); // Stimmung des Bildes (farbton.js)
  Licht.jeBild(); // Kontaktschatten und Spiegelbild der Seen
  if (GFX.bloom && Post.ready) Post.render(W.scene, W.camera);
  else {
    if (Schaerfe.an) W.renderer.setRenderTarget(Schaerfe.rt);
    W.renderer.render(W.scene, W.camera);
  }
  if (Schaerfe.an) Schaerfe.zeichnen();
}
