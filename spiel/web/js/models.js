'use strict';
// Arschhero – Figuren: Helden (Chibi-Stil), Gegner, Bosse, Sammelobjekte und Porträts.

const SKIN = 0xf3c5a0;

// Große Comic-Augen mit Glanzpunkt
function addEyes(head, y, z, spread, size, iris) {
  const white = mat({ color: 0xffffff, rough: 0.3 }), dark = mat({ color: iris || 0x1d1a2c, rough: 0.2 }), shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Group();
    e.position.set(sx * spread, y, z);
    part(e, GEO.ball2, white, size * 0.95, size * 1.2, size * 0.5, 0, 0, 0).castShadow = false;
    part(e, GEO.ball2, dark, size * 0.62, size * 0.82, size * 0.4, sx * size * 0.05, -size * 0.05, size * 0.12).castShadow = false;
    part(e, GEO.ball2, shine, size * 0.22, size * 0.22, size * 0.2, sx * size * 0.12 + size * 0.1, size * 0.14, size * 0.22).castShadow = false;
    head.add(e);
    eyes.push(e);
  }
  return eyes;
}

// Formen-Modell (Ersatz, falls die KayKit-Figuren nicht geladen werden konnten)
function buildToyHero(id) {
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const pal = {
    knight: { body: 0x3f6fc4, legs: 0x4d5d75, arm: 0x8fa4c4, shoe: 0x4a3426 },
    archer: { body: 0x3f9e55, legs: 0x6b4a2b, arm: 0x4fb565, shoe: 0x5a3b22 },
    mage: { body: 0x7b4fd0, legs: 0x5c3aa0, arm: 0x8d62e0, shoe: 0x3b2a63 },
    ninja: { body: 0x2a3150, legs: 0x1f2438, arm: 0x343c60, shoe: 0x1a1d2b },
    dwarf: { body: 0xb5652a, legs: 0x5a3b22, arm: 0xc9773a, shoe: 0x3d2716 },
  }[id];
  const M = (color, o = {}) => mat(Object.assign({ color, rim: true }, o));
  const skin = M(SKIN, { rough: 0.6 }), bodyM = M(pal.body), legM = M(pal.legs), armM = M(pal.arm), shoeM = M(pal.shoe, { rough: 0.9 });
  const short = id === 'dwarf';
  const hipY = short ? 0.42 : 0.5;

  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.15, hipY, 0); legR.position.set(0.15, hipY, 0);
  for (const L of [legL, legR]) {
    part(L, GEO.capsule, legM, 0.24, short ? 0.16 : 0.22, 0.24, 0, -hipY * 0.5, 0);
    box(L, shoeM, 0.25, 0.15, 0.36, 0, -hipY + 0.07, 0.05);
  }
  rig.add(legL, legR);

  const bodyY = hipY + 0.32;
  const body = part(rig, GEO.capsule, bodyM, short ? 0.78 : 0.6, short ? 0.36 : 0.42, short ? 0.62 : 0.5, 0, bodyY, 0);
  const headY = bodyY + (short ? 0.62 : 0.7);
  const head = new THREE.Group(); head.position.set(0, headY, 0); rig.add(head);
  head.userData.baseY = headY;
  part(head, GEO.ball3, skin, 0.86, 0.82, 0.8, 0, 0, 0);
  const eyes = addEyes(head, 0.02, 0.33, 0.15, 0.17, id === 'mage' ? 0x2a5fd6 : null);
  const blush = new THREE.MeshBasicMaterial({ color: 0xff9aa8, transparent: true, opacity: 0.55, depthWrite: false });
  part(head, GEO.ball2, blush, 0.12, 0.07, 0.04, -0.25, -0.1, 0.32).castShadow = false;
  part(head, GEO.ball2, blush, 0.12, 0.07, 0.04, 0.25, -0.1, 0.32).castShadow = false;

  const shoulderY = bodyY + 0.24, sx = short ? 0.42 : 0.34;
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-sx, shoulderY, 0); armR.position.set(sx, shoulderY, 0);
  for (const A of [armL, armR]) {
    part(A, GEO.capsule, armM, 0.19, 0.2, 0.19, 0, -0.2, 0);
    part(A, GEO.ball2, skin, 0.24, 0.24, 0.24, 0, -0.42, 0.02);
  }
  rig.add(armL, armR);
  let tool = null;

  if (id === 'knight') {
    const steel = M(0xcfd6e2, { metal: 0.45, rough: 0.35 }), red = M(0xe63946), gold = M(0xf4c542, { metal: 0.5, rough: 0.35 });
    part(head, GEO.ball3, steel, 0.94, 0.62, 0.9, 0, 0.16, -0.02);
    box(head, steel, 0.96, 0.12, 0.9, 0, 0.12, 0.02);
    part(head, GEO.ball2, red, 0.16, 0.5, 0.42, 0, 0.55, -0.08, -0.3, 0, 0);
    box(rig, gold, 0.62, 0.08, 0.52, 0, bodyY - 0.1, 0);
    part(rig, GEO.ball2, steel, 0.34, 0.24, 0.34, -sx, shoulderY + 0.04, 0);
    part(rig, GEO.ball2, steel, 0.34, 0.24, 0.34, sx, shoulderY + 0.04, 0);
    const shield = new THREE.Group(); shield.position.set(-0.12, -0.38, 0.12); armL.add(shield);
    box(shield, M(0x2f5fa8), 0.1, 0.62, 0.52, 0, 0, 0);
    box(shield, gold, 0.12, 0.5, 0.08, 0, 0, 0);
    box(shield, gold, 0.12, 0.08, 0.4, 0, 0.06, 0);
    tool = new THREE.Group(); tool.position.set(0, -0.44, 0.1); armR.add(tool);
    box(tool, M(0xe8eef6, { metal: 0.6, rough: 0.25 }), 0.07, 0.12, 0.95, 0, 0, 0.6);
    box(tool, gold, 0.36, 0.07, 0.09, 0, 0, 0.1);
    part(tool, GEO.ball2, M(0xe63946, { rough: 0.2 }), 0.1, 0.1, 0.1, 0, 0, -0.06);
  } else if (id === 'archer') {
    const hood = M(0x2e7d40), leather = M(0x8b5a2b), gold = M(0xd9a04a);
    part(head, GEO.ball3, hood, 0.96, 0.9, 0.9, 0, 0.06, -0.06);
    part(head, GEO.cone12, hood, 0.34, 0.55, 0.34, 0, 0.18, -0.48, -1.1, 0, 0);
    box(head, gold, 0.9, 0.08, 0.1, 0, 0.3, 0.3, -0.3, 0, 0);
    part(head, GEO.ball2, M(0xc8823a), 0.3, 0.55, 0.3, 0.32, -0.25, -0.15);
    box(rig, leather, 0.62, 0.1, 0.52, 0, bodyY - 0.08, 0);
    const quiver = new THREE.Group(); quiver.position.set(0.14, bodyY + 0.12, -0.32); quiver.rotation.z = 0.35; rig.add(quiver);
    part(quiver, GEO.cyl12, leather, 0.24, 0.62, 0.24, 0, 0, 0);
    for (let i = 0; i < 3; i++) part(quiver, GEO.cone12, M(0xffffff), 0.08, 0.16, 0.04, (i - 1) * 0.06, 0.4, 0);
    tool = new THREE.Group(); tool.position.set(0, -0.42, 0.08); armL.add(tool);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 6, 16, Math.PI), leather);
    bow.rotation.set(0, Math.PI / 2, Math.PI / 2); bow.castShadow = GFX.shadows; tool.add(bow);
    box(tool, M(0xf1e9d2), 0.02, 1.08, 0.02, 0, 0, 0);
  } else if (id === 'mage') {
    const hat = M(0x4b2a8f), star = M(0xffd166, { emissive: 0x6a4a00 }), beard = M(0xf4f1ea, { rough: 0.9 });
    // eigener Hut in einer Gruppe, damit ein freigeschalteter Hut ihn ersetzen kann
    const gear = new THREE.Group(); head.add(gear);
    part(gear, GEO.cyl12, hat, 1.18, 0.07, 1.18, 0, 0.27, 0);
    part(gear, GEO.cone12, hat, 0.7, 0.75, 0.7, 0, 0.66, -0.04, -0.12, 0, 0);
    part(gear, GEO.cone12, hat, 0.34, 0.45, 0.34, 0.1, 1.12, -0.18, -0.6, 0, -0.3);
    part(gear, GEO.oct, star, 0.16, 0.16, 0.06, 0.18, 0.5, 0.3, 0, 0, 0.6);
    root.userData.gear = gear;
    part(head, GEO.cone12, beard, 0.5, 0.62, 0.32, 0, -0.42, 0.26, Math.PI, 0, 0);
    part(rig, GEO.cone12, bodyM, 0.95, 0.6, 0.8, 0, hipY - 0.12, 0);
    box(rig, M(0xffd166), 0.62, 0.08, 0.52, 0, bodyY - 0.06, 0);
    tool = new THREE.Group(); tool.position.set(0, -0.42, 0.06); armR.add(tool);
    part(tool, GEO.cyl12, M(0x8b5a2b), 0.08, 1.7, 0.08, 0, 0.2, 0);
    part(tool, GEO.oct, M(0x7ff3ff, { emissive: 0x2ec8f0, emissiveIntensity: 1.6, rough: 0.1 }), 0.28, 0.4, 0.28, 0, 1.15, 0);
  } else if (id === 'ninja') {
    const mask = M(0x1c2236), red = M(0xe63946);
    part(head, GEO.ball3, mask, 0.9, 0.86, 0.84, 0, 0.02, -0.01);
    // Gesicht frei lassen: hautfarbener Streifen über den Augen
    part(head, GEO.ball3, skin, 0.84, 0.3, 0.83, 0, 0.03, 0.02);
    for (const e of eyes) e.position.z += 0.02;
    box(head, red, 0.92, 0.1, 0.86, 0, 0.24, 0);
    const tails = new THREE.Group(); tails.position.set(0, 0.24, -0.42); head.add(tails);
    box(tails, red, 0.07, 0.06, 0.5, 0.08, 0, -0.22, 0.25, 0.3, 0);
    box(tails, red, 0.07, 0.06, 0.45, -0.06, -0.04, -0.2, 0.4, -0.25, 0);
    box(rig, red, 0.64, 0.1, 0.52, 0, bodyY - 0.1, 0);
    const katana = new THREE.Group(); katana.position.set(0, bodyY + 0.15, -0.3); katana.rotation.z = 0.75; rig.add(katana);
    box(katana, M(0xdfe6ee, { metal: 0.6, rough: 0.25 }), 0.06, 1.05, 0.05, 0, 0.2, 0);
    box(katana, M(0x2b2b33), 0.08, 0.3, 0.07, 0, -0.42, 0);
    tool = katana;
    root.userData.tails = tails;
  } else if (id === 'dwarf') {
    const beard = M(0xe8762d, { rough: 0.95 }), helm = M(0xb3b9c4, { metal: 0.45, rough: 0.35 }), horn = M(0xf3ead2);
    part(head, GEO.ball2, beard, 0.75, 0.6, 0.4, 0, -0.3, 0.26);
    part(head, GEO.ball2, beard, 0.45, 0.4, 0.3, 0, -0.52, 0.3);
    part(head, GEO.ball2, beard, 0.3, 0.14, 0.12, -0.1, -0.1, 0.4, 0, 0, 0.3);
    part(head, GEO.ball2, beard, 0.3, 0.14, 0.12, 0.1, -0.1, 0.4, 0, 0, -0.3);
    part(head, GEO.ball3, helm, 0.92, 0.6, 0.9, 0, 0.16, -0.02);
    box(head, M(0xa47a3a), 0.94, 0.1, 0.9, 0, 0.12, 0);
    part(head, GEO.cone12, horn, 0.16, 0.48, 0.16, -0.48, 0.38, 0, 0, 0, 0.95);
    part(head, GEO.cone12, horn, 0.16, 0.48, 0.16, 0.48, 0.38, 0, 0, 0, -0.95);
    box(rig, M(0x5a3b22), 0.84, 0.13, 0.66, 0, bodyY - 0.14, 0);
    box(rig, M(0xffcf4a, { metal: 0.5, rough: 0.3 }), 0.2, 0.16, 0.08, 0, bodyY - 0.14, 0.34);
    part(rig, GEO.ball2, M(0x26262e, { rough: 0.4 }), 0.26, 0.26, 0.26, 0.4, bodyY - 0.22, 0.2);
    tool = new THREE.Group(); tool.position.set(0, -0.42, 0.06); armR.add(tool);
    part(tool, GEO.cyl12, M(0x8b5a2b), 0.08, 0.95, 0.08, 0, 0, 0.3, Math.PI / 2, 0, 0);
    box(tool, helm, 0.5, 0.18, 0.2, 0, 0, 0.72);
  }
  const mats = new Set();
  root.traverse((o) => { if (o.material && o.material.emissive) mats.add(o.material); });
  root.userData = Object.assign(root.userData || {}, { rig, legL, legR, armL, armR, head, body, eyes, tool, mats: [...mats], hipY });
  addOutline(root, 0.035);
  return root;
}

// ---------- Helden: KayKit-Figuren (CC0, Kay Lousberg) mit Skelett-Animation ----------
// Alle Körperteile, Waffen und die Kopfbedeckung eines Helden werden zu EINEM SkinnedMesh
// zusammengefügt: ein Material, ein Draw-Call, ein Schatten-Draw-Call. Starre Teile (Schwert,
// Schild, Helm) hängen mit vollem Gewicht an ihrem Knochen. Die eingebaute Kopfbedeckung liegt
// am Ende des Index-Puffers und wird unter einem Hut per drawRange weggelassen.
//   parts: sichtbare Zusatzteile · headgear: eingebaute Kopfbedeckung · scale: Größe (Figur ≈ 2 hoch,
//   wie das Formen-Modell) · hat: [Scheitelhöhe, Kopfbreite, Versatz nach vorn] für Hüte, im Raum des Kopfknochens · look: Umfärbung
//   extra: selbst gebaute Teile, Liste aus { geo, space: Knochen, in dessen Raum geo liegt, bones: Knochen je
//   Punkt (sonst space), hull: false = ohne Umriss, gear: verschwindet unter einem Hut }
//   rig: zusätzliche Knochen · shoot: eigene Schussgeste statt der Armbrust-Bewegung
const HERO_KAY = {
  knight: { parts: ['Knight_Cape', '1H_Sword', 'Badge_Shield'], headgear: 'Knight_Helmet', scale: 0.86, hat: [1.08, 1.1, 0] },
  archer: { parts: ['Rogue_Cape'], headgear: null, scale: 0.86, hat: [1.06, 1.05, -0.11], rig: bowRig, extra: bowParts, shoot: bowShoot },
  mage: { parts: ['Mage_Cape', '2H_Staff'], headgear: 'Mage_Hat', scale: 0.86, hat: [0.95, 1, 0] },
  ninja: { parts: ['Rogue_Cape', 'Knife', 'Knife_Offhand'], headgear: null, scale: 0.86, hat: [0.95, 1.01, 0], look: 'ninja', extra: ninjaGear },
  dwarf: { parts: ['Barbarian_Cape', '1H_Axe', 'Barbarian_Round_Shield'], headgear: 'Barbarian_Hat', scale: [0.9, 0.79, 0.9], hat: [0.95, 1, 0] },
};
// Umfärbungen: Zellen [Spalte, Zeile] im 8×4-Farbraster der KayKit-Textur → neue Grundfarbe
// (der Verlauf innerhalb der Zelle bleibt erhalten). Der Ninja wird dunkel mit roter Schärpe.
const KAY_LOOKS = {
  ninja: [[1, 0, 0x2a2833], [0, 1, 0x2e3658], [1, 1, 0x252b47], [1, 2, 0x252b47], [5, 0, 0xc0343f]],
};

function heroKayReady(id) {
  return typeof Assets !== 'undefined' && !!HERO_KAY[id] && Assets.has('hero_' + id) && !!window.RUMMS_ASSET_ANIMS
    && Object.keys(Assets.clipsFor('hero_' + id)).length > 0;
}
function buildHero(id) {
  if (heroKayReady(id) && !KAY_MERGED[id + ':fehler']) {
    try { return buildKayHero(id); } catch (e) {
      KAY_MERGED[id + ':fehler'] = true; // nur einmal versuchen und melden
      console.warn('KayKit-Held nicht gebaut, nutze Formen-Modell:', id, e);
    }
  }
  return buildToyHero(id);
}

// Zusammengefügtes Gitter je Held (nur einmal berechnet; jede Figur bekommt eigene GPU-Puffer
// auf denselben Arrays, damit sie unabhängig freigegeben werden kann).
const KAY_MERGED = {};
const KAY_OUTLINE_MIN = 0.2; // Teile mit kleinerem Radius (in Figur-Einheiten) bekommen keinen Umriss
function kayMergeData(id, f, cfg, added) {
  if (KAY_MERGED[id]) return KAY_MERGED[id];
  const skinned = [], rigid = [];
  for (const n in f.parts) if (f.parts[n].isSkinnedMesh) skinned.push(f.parts[n]);
  for (const n of cfg.parts) if (f.parts[n] && !f.parts[n].isSkinnedMesh) rigid.push(f.parts[n]);
  const hg = cfg.headgear && f.parts[cfg.headgear];
  if (hg && !hg.isSkinnedMesh) rigid.push(hg);
  if (!skinned.length) throw new Error('kein Körper');
  f.root.updateMatrixWorld(true);
  // Selbst gebaute Teile; „gear“ kommt wie die Kopfbedeckung ans Ende
  const own = cfg.extra ? cfg.extra(f).sort((a, b) => !!a.gear - !!b.gear) : [];
  const ketten = f.schwung || [], gl = []; // Nachschwingen (schwung.js): Punkte weich auf die Glieder verteilen
  const master = skinned[0], sk = master.skeleton, material = master.material;
  const bones = sk.bones.slice(), inverses = sk.boneInverses.slice();
  for (const b of added) { // Zusatzknochen: Ruhelage = jetzige Lage am Elternknochen
    b.updateMatrix();
    inverses.push(inverses[bones.indexOf(b.parent)].clone().invert().multiply(b.matrix).invert());
    bones.push(b);
  }
  const boneIdx = new Map(bones.map((b, i) => [b, i]));
  const bindInv = master.bindMatrix.clone().invert();
  let nv = 0, ni = 0;
  for (const m of skinned.concat(rigid)) {
    if (m.material !== material) throw new Error('verschiedene Materialien');
    const g = m.geometry;
    nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count;
  }
  for (const { geo } of own) { nv += geo.attributes.position.count; ni += geo.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), idx = new Uint16Array(ni);
  if (nv > 65535) throw new Error('zu viele Punkte');
  const v = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3(), boneW = new THREE.Matrix4(), Y = new THREE.Matrix4();
  let vo = 0, io = 0, nNoHead = ni;
  const umhang = []; // Eckenbereiche dünner Stoffe
  const put = (m, skinMap, bone, kette) => {
    const kb = kette && kette.namen.map((n) => boneIdx.get(f.bones[n]));
    const g = m.geometry, P = g.attributes.position, Nn = g.attributes.normal, U = g.attributes.uv;
    N.getNormalMatrix(M);
    for (let i = 0; i < P.count; i++) {
      const o = vo + i;
      v.fromBufferAttribute(P, i).applyMatrix4(M); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z;
      if (Nn) { v.fromBufferAttribute(Nn, i).applyMatrix3(N).normalize(); nor[o * 3] = v.x; nor[o * 3 + 1] = v.y; nor[o * 3 + 2] = v.z; }
      if (U) { uv[o * 2] = U.getX(i); uv[o * 2 + 1] = U.getY(i); }
      if (skinMap) {
        const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
        for (let k = 0; k < 4; k++) {
          const w = SW.getComponent(i, k);
          si[o * 4 + k] = w > 0 ? skinMap[SI.getComponent(i, k)] : 0;
          sw[o * 4 + k] = w;
        }
      } else if (kette) {
        Schwung.gewichte(kette, v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld), gl);
        for (let k = 0; k < gl.length; k += 2) { si[o * 4 + k / 2] = gl[k] < 0 ? bone : kb[gl[k]]; sw[o * 4 + k / 2] = gl[k + 1]; }
      } else { si[o * 4] = bone.length ? bone[i] : bone; sw[o * 4] = 1; }
    }
    const I = g.index;
    if (I) for (let i = 0; i < I.count; i++) idx[io++] = vo + I.getX(i);
    else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count;
  };
  for (const m of skinned) {
    // Jedes Teil liegt in eigenen (gepackten) Koordinaten: Seine Bindung unterscheidet sich von der
    // des ersten Teils um eine feste Matrix X = (B_M · bind_M)⁻¹ · (B_m · bind_m). Sie muss für alle
    // benutzten Knochen gleich sein, sonst lässt sich das Teil nicht verlustfrei übernehmen.
    const SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, used = new Set();
    for (let i = 0; i < SI.count; i++) for (let k = 0; k < 4; k++) if (SW.getComponent(i, k) > 0) used.add(SI.getComponent(i, k));
    let first = true;
    const map = m.skeleton.bones.map((b, j) => {
      const i = boneIdx.get(b);
      if (i === undefined) throw new Error('fremder Knochen');
      if (used.has(j)) {
        Y.multiplyMatrices(sk.boneInverses[i], master.bindMatrix).invert().multiply(boneW.multiplyMatrices(m.skeleton.boneInverses[j], m.bindMatrix));
        if (first) { M.copy(Y); first = false; } else {
          for (let k = 0; k < 16; k++) if (Math.abs(Y.elements[k] - M.elements[k]) > 1e-3) throw new Error('andere Bindung');
        }
      }
      return i;
    });
    if (first) M.identity();
    put(m, map, 0);
  }
  for (const m of rigid) {
    let b = m.parent;
    while (b && !b.isBone) b = b.parent;
    const bi = b ? boneIdx.get(b) : undefined;
    if (bi === undefined) throw new Error('Teil ohne Knochen');
    // v' = B⁻¹ · (Knochen in Ruhelage) · (Teil relativ zum Knochen) · v
    boneW.copy(sk.boneInverses[bi]).invert();
    M.copy(b.matrixWorld).invert().multiply(m.matrixWorld);
    M.premultiply(boneW).premultiply(bindInv);
    if (m === hg) nNoHead = io;
    if (/_Cape$/.test(m.name)) umhang.push(vo, vo + m.geometry.attributes.position.count);
    put(m, null, bi, ketten.find((K) => K.c.teile && K.c.teile.test(m.name)));
  }
  const noHull = new Uint8Array(nv);
  for (const q of own) {
    const bi = boneIdx.get(f.bones[q.space]);
    if (bi === undefined) throw new Error('Knochen fehlt: ' + q.space);
    M.copy(inverses[bi]).invert().premultiply(bindInv);
    if (q.gear && nNoHead === ni) nNoHead = io;
    if (q.hull === false) noHull.fill(1, vo, vo + q.geo.attributes.position.count);
    const vo0 = vo;
    put({ geometry: q.geo }, null, q.bones ? q.bones.map((n) => boneIdx.get(f.bones[n])) : bi);
    if (q.gewichte) q.gewichte.forEach((w, i) => { for (let k = 0; k < w.length; k += 2) { si[(vo0 + i) * 4 + k / 2] = boneIdx.get(f.bones[q.kette.namen[w[k]]]); sw[(vo0 + i) * 4 + k / 2] = w[k + 1]; } });
  }
  // Geglättete Normalen für den Umriss (sonst reißt die Hülle an harten Kanten auf)
  const onor = new Float32Array(nv * 3), acc = new Map();
  for (let i = 0; i < nv; i++) {
    const key = Math.round(pos[i * 3] * 2000) + ',' + Math.round(pos[i * 3 + 1] * 2000) + ',' + Math.round(pos[i * 3 + 2] * 2000);
    let a = acc.get(key);
    if (!a) { a = [0, 0, 0, []]; acc.set(key, a); }
    a[0] += nor[i * 3]; a[1] += nor[i * 3 + 1]; a[2] += nor[i * 3 + 2]; a[3].push(i);
  }
  for (const a of acc.values()) {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    for (const i of a[3]) { onor[i * 3] = a[0] / l; onor[i * 3 + 1] = a[1] / l; onor[i * 3 + 2] = a[2] / l; }
  }
  // Der Umriss lässt winzige lose Teile aus (Augen, Brauen, Knöpfe, Ohrringe): Ihre Hülle sticht sonst
  // durch die Haut, und die Augen bekommen dunkle Ringe wie eine Brille. Zusammenhang per Vereinigen.
  const par = new Int32Array(nv).map((_, i) => i);
  const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (const a of acc.values()) for (const i of a[3]) par[find(i)] = find(a[3][0]);
  for (let i = 0; i < ni; i += 3) { const r = find(idx[i]); par[find(idx[i + 1])] = r; par[find(idx[i + 2])] = r; }
  const box = new Map();
  for (let i = 0; i < nv; i++) {
    const r = find(i);
    let b = box.get(r);
    if (!b) box.set(r, b = new THREE.Box3());
    b.expandByPoint(v.fromArray(pos, i * 3));
  }
  // Maßstab der gepackten Koordinaten gegenüber der Figur
  const unit = M.multiplyMatrices(sk.bones[0].matrixWorld, sk.boneInverses[0]).multiply(master.bindMatrix).getMaxScaleOnAxis();
  const big = new Map();
  for (const [r, b] of box) big.set(r, b.getSize(v).length() / 2 * unit > KAY_OUTLINE_MIN);
  const oi = [];
  let oNoHead = 0;
  for (let i = 0; i < ni; i += 3) {
    if (i === nNoHead) oNoHead = oi.length;
    if (!noHull[idx[i]] && big.get(find(idx[i]))) oi.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  if (nNoHead === ni) oNoHead = oi.length;
  // Helle Kanten: verdoppelt Ecken (der Umriss nimmt weiter die ersten nv)
  const D = { pos, nor, uv, si, sw, idx, kante: null };
  const R = Surf.on && Surf.kantenRechnen(new THREE.BufferAttribute(pos, 3), new THREE.BufferAttribute(nor, 3), new THREE.BufferAttribute(idx, 1));
  if (R && nv + R.quelle.length <= 65535) {
    for (const [k, s] of [['pos', 3], ['nor', 3], ['uv', 2], ['si', 4], ['sw', 4]]) D[k] = Surf.kantenErweitern(D[k], s, R.quelle);
    D.idx = R.idx; D.kante = R.kante;
  }
  const dopp = D.kante ? R.quelle : [];
  return (KAY_MERGED[id] = { ...D, nv, dopp, onor: Surf.kantenErweitern(onor, 3, dopp), oidx: new Uint16Array(oi), oNoHead, nNoHead, nAll: ni, umhang, material, inverses, boneNames: bones.map((b) => b.name) });
}

// Kenjis Maske und rotes Stirnband. Beide schmiegen sich an die Kopfform an: Für mehrere Höhen wird
// der Umriss des Kopfes bestimmt (konvexe Hülle der Schnittpunkte), die Bänder liegen knapp darüber.
function ninjaGear(f) {
  const head = f.parts.Rogue_Head, bone = f.bones.head;
  if (!head || !bone) return [];
  const inv = bone.matrixWorld.clone().invert(), P = head.geometry.attributes.position, I = head.geometry.index;
  const V = [];
  for (let i = 0; i < P.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(P, i);
    if (head.isSkinnedMesh) head.applyBoneTransform(i, v);
    V.push(v.applyMatrix4(head.matrixWorld).applyMatrix4(inv));
  }
  const rings = {};
  const radius = (ang, y) => { // Abstand Kopfmitte–Hülle in Richtung ang (0 = Gesicht) auf Höhe y
    const key = Math.round(y / 0.02);
    let H = rings[key];
    if (!H) {
      const pts = [], yy = key * 0.02;
      for (let i = 0; i < I.count; i += 3) {
        for (let k = 0; k < 3; k++) {
          const a = V[I.getX(i + k)], b = V[I.getX(i + (k + 1) % 3)];
          if ((a.y - yy) * (b.y - yy) < 0) { const t = (yy - a.y) / (b.y - a.y); pts.push([lerp(a.x, b.x, t), lerp(a.z, b.z, t)]); }
        }
      }
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const half = (list) => {
        const h = [];
        for (const q of list) {
          while (h.length > 1) {
            const a = h[h.length - 2], b = h[h.length - 1];
            if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
            h.pop();
          }
          h.push(q);
        }
        h.pop();
        return h;
      };
      H = rings[key] = pts.length > 2 ? half(pts).concat(half(pts.reverse())) : [];
    }
    const dx = Math.sin(ang), dz = Math.cos(ang);
    let r = 0;
    for (let i = 0; i < H.length; i++) {
      const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ez = b[1] - a[1], det = ex * dz - ez * dx;
      if (Math.abs(det) < 1e-9) continue;
      const t = (dx * a[1] - dz * a[0]) / det, q = (ex * a[1] - ez * a[0]) / det;
      if (t >= -1e-6 && t <= 1 + 1e-6 && q > r) r = q;
    }
    return r || 0.45;
  };
  // Gitter aus Reihen gleich vieler Punkte; u/v liegt in einer Farbzelle [Spalte, Zeile] der Textur
  const grid = (rows, cols, fn, cell, closed) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      pos.push(...fn(i, j));
      uv.push((cell[0] + 0.5) / 8, (cell[1] + 0.65 - 0.3 * (j / (rows - 1))) / 4);
    }
    const n = closed ? cols : cols - 1;
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < n; i++) {
      const a = j * cols + i, b = j * cols + (i + 1) % cols, c = a + cols, d = b + cols;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const at = (ang, y, r) => [Math.sin(ang) * r, y, Math.cos(ang) * r];
  // Maske: vom Kinn bis unter die Augen, über der Nase etwas höher
  const MC = 25, MR = 9, half = 1.2;
  const mask = grid(MR, MC, (i, j) => {
    const ang = -half + (2 * half * i) / (MC - 1), top = 0.285 + 0.075 * Math.exp(-((ang / 0.17) ** 2)) - 0.03 * (ang / half) ** 2;
    const y = lerp(-0.07, top, j / (MR - 1));
    return at(ang, y, Math.min(radius(ang, y), 0.54) + 0.018 + 0.03 * Math.exp(-((ang / 0.2) ** 2)));
  }, [1, 2], false);
  // Stirnband: vorn etwas höher als hinten, mit Knoten und zwei Zipfeln am Hinterkopf
  const BC = 30, bandY = (ang) => 0.575 + 0.03 * Math.cos(ang);
  const band = grid(4, BC, (i, j) => {
    const ang = (i / BC) * TAU, y = bandY(ang) + (j < 2 ? -0.062 : 0.062);
    return at(ang, y, radius(ang, y) + (j === 1 || j === 2 ? 0.032 : -0.03));
  }, [5, 0], true);
  const back = radius(Math.PI, 0.54), bits = [band];
  const box = (w, h, d, x, y, z, rx, rz) => {
    const b = new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)));
    const u = b.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, 5.5 / 8, (0.3 + 0.35 * (1 - u.getY(i))) / 4);
    bits.push(b);
  };
  box(0.12, 0.12, 0.08, 0, 0.545, -back - 0.05, 0, 0.3);
  const out = [{ geo: mask, space: 'head' }, { geo: mergeKayBits(bits), space: 'head', gear: true }];
  // Zipfel: flache Streifen entlang ihrer Kette (schwung.js), sie wehen im Lauf
  for (const K of f.schwung || []) {
    if (!K.c.zipfel) continue;
    const N = 7, pos = [], uv = [], idx = [], names = [], w = [];
    for (let j = 0; j < N; j++) {
      const s = (j / (N - 1)) * K.n, a = Math.min(K.n - 1, Math.floor(s)), q = K.p[a].clone().lerp(K.p[a + 1], s - a), b = 0.05 - 0.012 * (j / N);
      for (let i = 0; i < 4; i++) {
        pos.push(q.x + (i === 0 || i === 3 ? -b : b), q.y, q.z + (i < 2 ? 0.012 : -0.012));
        uv.push(5.5 / 8, (0.3 + 0.35 * (j / N)) / 4);
        const g = Math.max(0, Math.min(1, s - 0.5)); // Übergang vom ersten zum zweiten Glied
        w.push([0, 1 - g, 1, g]);
      }
      if (j) for (let i = 0; i < 4; i++) { const c = (j - 1) * 4 + i, d = (j - 1) * 4 + (i + 1) % 4; idx.push(c, c + 4, d, d, c + 4, d + 4); }
    }
    const e = (N - 1) * 4; idx.push(e, e + 2, e + 1, e, e + 3, e + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    out.push({ geo: g, space: 'head', gear: true, kette: K, gewichte: w });
  }
  return out;
}
// Fügt einfache Geometrien (Position, Normale, UV, Index) aneinander
function mergeKayBits(list) {
  const pos = [], nor = [], uv = [], idx = [];
  let o = 0;
  for (const g of list) {
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (let i = 0; i < g.index.count; i++) idx.push(o + g.index.getX(i));
    o += g.attributes.position.count;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  r.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  r.setIndex(idx);
  return r;
}

// ---------- Lyras Bogen ----------
// Bogenraum: x entlang des Bogens (oben +), y in Schussrichtung, z zur Seite; Ursprung am Griff.
// Drei Zusatzknochen: bow (Bogen in der linken Hand), bowstring (Punkt der Sehne, an dem gezogen
// wird), bowarrow (Pfeil, wird zum Verstecken auf fast null verkleinert).
const BOW = { half: 0.7, rest: 0.2, nock: 0.06, draw: 0.38, arrow: 0.76 };
function bowRig(f) {
  const slot = f.bones.handslotl;
  if (!slot) throw new Error('Handknochen fehlt');
  const add = (name, parent) => { const b = new THREE.Bone(); b.name = name; parent.add(b); f.bones[name] = b; return b; };
  const bow = add('bow', slot), string = add('bowstring', bow), arrow = add('bowarrow', string);
  string.position.set(BOW.nock, -BOW.rest, 0);
  return [bow, string, arrow];
}
function bowParts() {
  // Schlauch entlang von Punkten [x, y, Halbmesser quer, Halbmesser in der Bogenebene]; Farbzelle der Textur
  const tube = (P, sides, cell, k0, k1) => {
    const pos = [], uv = [], idx = [], n = P.length;
    for (let j = 0; j < n; j++) {
      const a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l;
      for (let i = 0; i < sides; i++) {
        const w = (i / sides) * TAU, c = Math.cos(w) * P[j][3], q = Math.sin(w) * P[j][2];
        pos.push(P[j][0] - ty * c, P[j][1] + tx * c, q);
        uv.push((cell[0] + 0.45) / 8, (cell[1] + lerp(k0, k1, 0.5 - 0.5 * Math.cos(w))) / 4);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < sides; i++) {
      const a = j * sides + i, b = j * sides + (i + 1) % sides, c = a + sides, d = b + sides;
      idx.push(a, b, d, a, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const H = BOW.half, R = BOW.rest, N = BOW.nock, limbs = [];
  // Wurfarme: vom Griff nach hinten geschwungen, die Enden wieder nach vorn (Recurve)
  const half = [[0.1, 0.014, 0.06, 0.046], [0.23, 0.006, 0.064, 0.044], [0.36, -0.04, 0.06, 0.041], [0.48, -0.11, 0.053, 0.038], [0.57, -0.172, 0.046, 0.035], [0.64, -0.2, 0.04, 0.033], [H, -0.175, 0.034, 0.03], [H + 0.05, -0.12, 0.003, 0.003]];
  const line = half.slice().reverse().map((q) => [-q[0], q[1], q[2], q[3]]).concat(half);
  limbs.push(tube(line, 6, [5, 3], 0.1, 0.8));
  limbs.push(tube([[-0.13, 0.012, 0.01, 0.01], [-0.12, 0.012, 0.074, 0.06], [0, 0.002, 0.066, 0.056], [0.12, 0.012, 0.074, 0.06], [0.13, 0.012, 0.01, 0.01]], 6, [6, 1], 0.3, 0.9));
  for (const s of [-1, 1]) limbs.push(tube([[s * 0.6, -0.186, 0.005, 0.005], [s * 0.608, -0.189, 0.055, 0.047], [s * 0.656, -0.198, 0.05, 0.044], [s * 0.664, -0.196, 0.005, 0.005]].sort((a, b) => a[0] - b[0]), 6, [1, 3], 0.1, 0.35));
  // Sehne: Enden am Bogen, Mitte am Knochen bowstring
  const e = 0.63, th = 0.012;
  const string = tube([[-e, -R, th, th], [N, -R, th, th], [e, -R, th, th]], 3, [0, 2], 0.05, 0.1);
  // Pfeil: Schaft, Spitze, Federn
  const y0 = -R, y1 = -R + BOW.arrow, shaft = tube([[N, y0, 0.015, 0.015], [N, y1 - 0.1, 0.015, 0.015]], 4, [5, 3], 0.1, 0.5);
  const tip = tube([[N, y1 - 0.125, 0.002, 0.002], [N, y1 - 0.12, 0.045, 0.045], [N, y1, 0.002, 0.002]], 4, [3, 0], 0.05, 0.5);
  const vane = (w, d) => {
    const b = new THREE.BoxGeometry(w, 0.15, d).translate(N, y0 + 0.1, 0), u = b.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, 4.45 / 8, 3.45 / 4);
    return b;
  };
  const arrow = mergeKayBits([shaft, tip, vane(0.1, 0.012), vane(0.012, 0.1)]);
  return [
    { geo: mergeKayBits(limbs), space: 'bow' },
    { geo: string, space: 'bow', bones: Array.from({ length: 9 }, (_, i) => (i > 2 && i < 6 ? 'bowstring' : 'bow')), hull: false },
    { geo: arrow, space: 'bow', bones: Array(arrow.attributes.position.count).fill('bowarrow'), hull: false },
  ];
}
// Bogenschuss. Im KayKit-Paket gibt es keinen, darum wird die Bewegung einmal auf dem Skelett berechnet:
// Der linke Arm streckt den Bogen nach vorn, die rechte Hand folgt der Sehne (Zwei-Knochen-Rechnung für
// beide Arme). Ablauf als Kreis: ziehen (bis rel) → loslassen → zurück an die Sehne (dur = wieder Anfang).
// carry(C) ergänzt die Grundbewegungen um die Lage des getragenen Bogens: Er steht ruhig neben dem
// Körper, statt mit der Hand mitzuschlenkern. [oberes Ende zeigt nach, Bauch zeigt nach, Versatz zur Hand]
// im Figurenraum (x = links, y = oben, z = vorn); nicht genannte Bewegungen halten ihn fest in der Hand.
const BOW_CARRY = {
  Idle: [[0.12, 0.96, 0.2], [-0.5, 0, 0.87], [0.12, 0.12, 0.05]], Walking_A: [[0.17, 0.86, 0.45], [-0.1, -0.4, 0.9], [0.11, 0.1, 0.07]],
  Running_A: [[0.3, 0.55, 0.78], [0.55, -0.6, 0.5], [0.08, 0.05, 0.1]],
  Jump_Idle: [[0.3, 0.55, 0.78], [0.55, -0.6, 0.5], [0.08, 0.05, 0.1]], Jump_Land: [[0.3, 0.55, 0.78], [0.55, -0.6, 0.5], [0.08, 0.05, 0.1]],
};
let _bowShoot = null;
function bowShoot(name) {
  if (_bowShoot) return _bowShoot;
  const rel = 0.34, dur = 0.74, STEP = 0.02;
  const f = Assets.instance(name), B = f.bones, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
  bowRig(f);
  const names = ['spine', 'chest', 'head', 'upperarml', 'lowerarml', 'wristl', 'upperarmr', 'lowerarmr', 'wristr', 'bow'];
  const rest = {};
  for (const n of names) { if (!B[n]) throw new Error('Knochen fehlt: ' + n); rest[n] = B[n].quaternion.clone(); }
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const turn = (n, axis, a) => B[n].quaternion.multiply(Q().setFromAxisAngle(axis, a));
  // Knochen so schwenken, dass der Punkt from (Welt) in Richtung to zeigt
  const swing = (bone, from, to) => {
    const p = bone.getWorldPosition(V()), qw = bone.getWorldQuaternion(Q()), qp = bone.parent.getWorldQuaternion(Q());
    const s = Q().setFromUnitVectors(from.clone().sub(p).normalize(), to.clone().sub(p).normalize());
    bone.quaternion.copy(qp.invert().multiply(s).multiply(qw));
    bone.updateMatrixWorld(true);
  };
  const reach = (side, tip, goal, pole) => {
    const up = B['upperarm' + side], lo = B['lowerarm' + side], ha = B['hand' + side];
    const S = up.getWorldPosition(V()), E = lo.getWorldPosition(V()), T = ha.localToWorld(tip.clone());
    const a = S.distanceTo(E), b = E.distanceTo(T), dir = goal.clone().sub(S), d = clamp(dir.length(), Math.abs(a - b) + 0.01, a + b - 0.004);
    dir.normalize();
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const elbow = S.clone().addScaledVector(dir, a * c).addScaledVector(out, a * Math.sqrt(1 - c * c));
    swing(up, E, elbow);
    swing(lo, ha.localToWorld(tip.clone()), S.clone().addScaledVector(dir, d));
  };
  const times = [], rec = {}, str = [], arr = [];
  for (const n of names) rec[n] = [];
  const cant = 0.16, U = new THREE.Vector3(-Math.sin(cant), Math.cos(cant), 0);
  const bowQ = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, Z, V().crossVectors(U, Z)));
  const M = Math.round(dur / STEP);
  for (let i = 0; i <= M; i++) {
    const t = (i / M) * dur, after = t - rel;
    // k: Spannung des Körpers (0 = Hand an der Sehne, 1 = voll ausgezogen); pull: Weg der Sehne
    const k = after < 0 ? smoothstep(0.03, 0.3, t) : 1 - smoothstep(0.13, dur - rel, after);
    const pull = after < 0 ? k : after < 0.02 ? lerp(1, -0.1, after / 0.02) : after < 0.1 ? -0.1 * Math.cos((after - 0.02) / 0.08 * Math.PI * 1.5) * (1 - (after - 0.02) / 0.08) : 0;
    const kick = after < 0 ? 0 : smoothstep(0, 0.05, after) * (1 - smoothstep(0.1, 0.3, after));
    for (const n of names) B[n].quaternion.copy(rest[n]);
    const yaw = lerp(-0.4, -0.88, k);
    turn('spine', Y, yaw * 0.45); turn('spine', X, 0.02 - 0.07 * k);
    turn('chest', Y, yaw * 0.55 - 0.06 * kick);
    turn('head', Y, -yaw * 0.95); turn('head', Z, 0.07 * k);
    f.root.updateMatrixWorld(true);
    reach('l', V().set(0, 0.09, 0), V().set(lerp(-0.17, -0.22, k), lerp(0.93, 0.98, k) - 0.02 * kick, lerp(0.5, 0.64, k) + 0.02 * kick), V().set(0.7, -1, -0.1));
    const slot = B.handslotl;
    B.bow.quaternion.copy(slot.getWorldQuaternion(Q()).invert().multiply(bowQ));
    slot.updateMatrixWorld(true);
    // Hand an der Sehne; nach dem Loslassen schnellt sie etwas nach hinten außen und greift dann neu
    const hand = B.bow.localToWorld(V().set(BOW.nock, -BOW.rest - BOW.draw * k - 0.03, 0)).add(V().set(-0.05, 0.02, -0.11).multiplyScalar(kick));
    reach('r', V().set(0, 0.07, 0), hand, V().set(-0.7, 0.25, -1));
    times.push(t);
    for (const n of names) {
      const q = B[n].quaternion, a = rec[n], l = a.length;
      const s = l && a[l - 4] * q.x + a[l - 3] * q.y + a[l - 2] * q.z + a[l - 1] * q.w < 0 ? -1 : 1;
      a.push(q.x * s, q.y * s, q.z * s, q.w * s);
    }
    str.push(BOW.nock, -BOW.rest - BOW.draw * pull, 0);
    arr.push(...(after < 0 ? [1, 1, 1] : [0.001, 0.001, 0.001]));
  }
  const tracks = names.map((n) => new THREE.QuaternionKeyframeTrack(n + '.quaternion', times, rec[n]));
  tracks.push(new THREE.VectorKeyframeTrack('bowstring.position', times, str));
  tracks.push(new THREE.VectorKeyframeTrack('bowarrow.scale', times, arr, THREE.InterpolateDiscrete));
  tracks.push(new THREE.VectorKeyframeTrack('bow.position', [0], [0, 0, 0]));
  // Lage des getragenen Bogens in den Grundbewegungen
  const mixer = new THREE.AnimationMixer(f.root), hold = {};
  let grip = null, gripP = null;
  for (const c of ['Idle'].concat(Object.keys(f.clips).filter((n) => n !== 'Idle'))) {
    const clip = f.clips[c], want = BOW_CARRY[c], n = want ? Math.round(clip.duration / 0.05) : 0, tt = [], qq = [], pp = [];
    let bq = null;
    if (want) {
      const Uc = V().fromArray(want[0]).normalize(), Fc = V().fromArray(want[1]);
      Fc.addScaledVector(Uc, -Fc.dot(Uc)).normalize();
      bq = Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Uc, Fc, V().crossVectors(Uc, Fc)));
    }
    const act = mixer.clipAction(clip);
    if (want) act.play();
    for (let i = 0; i <= n; i++) {
      let q = grip, o = gripP;
      if (want) {
        act.time = n ? Math.min((i / n) * clip.duration, clip.duration - 1e-4) : 0;
        mixer.update(0); f.root.updateMatrixWorld(true);
        const inv = B.handslotl.getWorldQuaternion(Q()).invert();
        q = inv.clone().multiply(bq); o = V().fromArray(want[2]).applyQuaternion(inv);
        if (!grip) { grip = q.clone(); gripP = o.clone(); }
      }
      const l = qq.length, s = l && qq[l - 4] * q.x + qq[l - 3] * q.y + qq[l - 2] * q.z + qq[l - 1] * q.w < 0 ? -1 : 1;
      tt.push(n ? (i / n) * clip.duration : 0); qq.push(q.x * s, q.y * s, q.z * s, q.w * s);
      pp.push(o.x, o.y, o.z);
    }
    act.stop();
    hold[c] = [new THREE.QuaternionKeyframeTrack('bow.quaternion', tt, qq), new THREE.VectorKeyframeTrack('bow.position', tt, pp)];
  }
  let own = null;
  const carry = (C) => {
    if (own) return own;
    own = {};
    for (const c in C) own[c] = hold[c] ? Object.assign({}, C[c], { up: new THREE.AnimationClip(c + ':up', C[c].dur, C[c].up.tracks.concat(hold[c])) }) : C[c];
    return own;
  };
  return (_bowShoot = { up: new THREE.AnimationClip('Bogenschuss:up', dur, tracks), dur, carry, yaw: new Float32Array(2), g: { bow: true, rel, t0: 0, t1: rel + 0.36, rate: 1 } });
}

// Textur umfärben (eigenes Bild, das Original bleibt unverändert)
const KAY_TEX = {};
function kayRecolor(id, map, look) {
  if (KAY_TEX[id]) return KAY_TEX[id];
  const img = map.image, w = img.width, h = img.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const cw = Math.floor(w / 8), ch = Math.floor(h / 4);
  for (const [cx, cy, hex] of KAY_LOOKS[look]) {
    const d = g.getImageData(cx * cw, cy * ch, cw, ch), a = d.data;
    let sum = 0;
    for (let i = 0; i < a.length; i += 4) sum += a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114;
    const mean = Math.max(1, sum / (a.length / 4));
    const tr = (hex >> 16) & 255, tg = (hex >> 8) & 255, tb = hex & 255;
    for (let i = 0; i < a.length; i += 4) {
      const k = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) / mean;
      a[i] = Math.min(255, tr * k); a[i + 1] = Math.min(255, tg * k); a[i + 2] = Math.min(255, tb * k);
    }
    g.putImageData(d, cx * cw, cy * ch);
  }
  const t = map.clone();
  t.source = new THREE.Source(c); // eigene Bildquelle – clone() teilt sonst das Bild mit dem Original
  t.needsUpdate = true;
  return (KAY_TEX[id] = t);
}

// Material je Figur (eigene Kopie für Treffer-Blitz und Verlangsamung); Lambert auf Niedrig
function kayMaterial(id, data, cfg) {
  const src = data.material, map = cfg.look ? kayRecolor(id, src.map, cfg.look) : src.map;
  const m = GFX.hq ? new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0 }) : new THREE.MeshLambertMaterial({ map });
  addRim(m, 0.18, 1);
  return Surf.figur(m, '', Array.isArray(cfg.scale) ? cfg.scale[1] : cfg.scale);
}

// Umriss für SkinnedMesh: wie outlineMaterial (gfx.js), aber mit Skelett-Verformung
const _heroOutline = {};
function heroOutlineMaterial(width) {
  const key = width.toFixed(3);
  if (_heroOutline[key]) return _heroOutline[key];
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(0x1c1430) }, width: { value: width } }]),
    vertexShader: `uniform float width;
      #include <common>
      #include <skinning_pars_vertex>
      #include <fog_pars_vertex>
      void main(){
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * width;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 color;
      #include <common>
      #include <fog_pars_fragment>
      void main(){
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  return (_heroOutline[key] = m);
}

// Aufbau: root (Position/Blickrichtung) → tilt (Neigen, Stauchen) → flip (Salto) → fig (KayKit, skaliert)
function buildKayHero(id) {
  const cfg = HERO_KAY[id], name = 'hero_' + id;
  const f = Assets.instance(name);
  const data = kayMergeData(id, f, cfg, (cfg.rig ? cfg.rig(f) : []).concat(Schwung.knochen(id, f)));
  let master = null;
  for (const n in f.parts) if (f.parts[n].isSkinnedMesh) { master = f.parts[n]; break; }
  const rigNode = master.parent;
  const bones = data.boneNames.map((n) => f.bones[n]);
  const skel = new THREE.Skeleton(bones, data.inverses.map((m) => m.clone()));
  if (f.bones.bowarrow) f.bones.bowarrow.scale.setScalar(0.001); // Pfeil nur beim Schießen sichtbar
  for (const n in f.parts) { const m = f.parts[n]; if (m.parent) m.parent.remove(m); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(data.si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(data.sw, 4));
  if (data.kante) geo.setAttribute('aKante', new THREE.BufferAttribute(data.kante, 3, true));
  geo.setIndex(new THREE.BufferAttribute(data.idx, 1));
  Surf.tagPalette(geo, id);
  const art = geo.attributes.aArt;
  if (art) for (let i = 0; i < data.umhang.length; i += 2) art.array.fill(SURF_NR.umhang, data.umhang[i], data.umhang[i + 1]);
  if (art) data.dopp.forEach((q, i) => { art.array[data.nv + i] = art.array[q]; }); // verdoppelte Ecken wie ihr Vorbild
  const material = kayMaterial(id, data, cfg);
  const mesh = new THREE.SkinnedMesh(geo, material);
  mesh.name = name;
  mesh.castShadow = GFX.shadows; mesh.receiveShadow = false; mesh.frustumCulled = false;
  rigNode.add(mesh);
  mesh.bind(skel, master.bindMatrix);
  const geos = [geo];
  let outline = null;
  if (GFX.outline) {
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', geo.attributes.position);
    og.setAttribute('skinIndex', geo.attributes.skinIndex);
    og.setAttribute('skinWeight', geo.attributes.skinWeight);
    og.setAttribute('normal', new THREE.BufferAttribute(data.onor, 3));
    og.setIndex(new THREE.BufferAttribute(data.oidx, 1));
    outline = new THREE.SkinnedMesh(og, heroOutlineMaterial(0.028));
    outline.castShadow = false; outline.frustumCulled = false; outline.userData.outline = true;
    rigNode.add(outline);
    outline.bind(skel, master.bindMatrix);
    geos.push(og);
  }
  const fig = f.root;
  const S = Array.isArray(cfg.scale) ? cfg.scale : [cfg.scale, cfg.scale, cfg.scale];
  fig.scale.set(S[0], S[1], S[2]);
  const root = new THREE.Group(), tilt = new THREE.Group(), flip = new THREE.Group();
  const pivot = 0.95 * S[1];
  flip.position.y = pivot; fig.position.y = -pivot;
  root.add(tilt); tilt.add(flip); flip.add(fig);
  const kay = {
    id, cfg, mesh, outline, geos, tilt, flip, fig, scale: S[1], hasHeadgear: data.nNoHead < data.nAll,
    schwung: f.schwung, head: f.bones.head, anim: new HeroAnim(f, (window.RUMMS_ASSET_ANIMS || {})[name] || name, S[2], cfg.shoot && cfg.shoot(name)),
    // Kopfbedeckung ein-/ausblenden (Hut sitzt)
    headgear(on) { geos.forEach((g, i) => g.setDrawRange(0, on ? Infinity : i ? data.oNoHead : data.nNoHead)); },
  };
  root.userData = { kay, head: f.bones.head, mats: [material], hat: null };
  return root;
}
// Gibt die GPU-Puffer einer nicht mehr gebrauchten KayKit-Figur frei
function disposeHero(model) {
  const k = model && model.userData.kay;
  if (!k) return;
  for (const g of k.geos) g.dispose();
  k.mesh.skeleton.dispose();
  k.anim.mixer.stopAllAction();
  k.anim.mixer.uncacheRoot(k.fig);
  for (const mt of model.userData.mats) mt.dispose();
}

// ---------- Animation der KayKit-Helden ----------
// Aufbereitete Clips je Animationspaket: ohne IK-/Hilfsknochen, ohne Spuren, die nur die
// Ruhelage wiederholen (spart über die Hälfte der Rechenarbeit), aufgeteilt in Unterkörper (lo)
// und Oberkörper (up). So lassen sich Angriffe und Treffer nur auf den Oberkörper legen,
// während die Beine weiterlaufen.
const KAY_UPPER = new Set(['spine', 'chest', 'head', 'upperarml', 'lowerarml', 'wristl', 'handl', 'handslotl', 'upperarmr', 'lowerarmr', 'wristr', 'handr', 'handslotr']);
const KAY_CLIPS = {};
function kayClips(pack, clips, bones) {
  if (KAY_CLIPS[pack]) return KAY_CLIPS[pack];
  const out = {};
  const restOf = (bone, prop) => (prop === 'position' ? bones[bone].position.toArray() : prop === 'scale' ? [1, 1, 1] : bones[bone].quaternion.toArray());
  const isRest = (t, r) => {
    const v = t.values, n = r.length;
    for (let i = 0; i < v.length; i += n) {
      let d = 0, dn = 0; // Quaternionen: q und -q sind dieselbe Drehung
      for (let k = 0; k < n; k++) { d = Math.max(d, Math.abs(v[i + k] - r[k])); dn = Math.max(dn, Math.abs(v[i + k] + r[k])); }
      if (Math.min(d, n === 4 ? dn : d) > 1e-4) return false;
    }
    return true;
  };
  for (const name in clips) {
    const c = clips[name], lo = [], up = [];
    let hipsQ = null;
    for (const t of c.tracks) {
      const dot = t.name.lastIndexOf('.'), bone = t.name.slice(0, dot), prop = t.name.slice(dot + 1);
      if (!bones[bone] || bone.indexOf('IK') >= 0 || bone.startsWith('control')) continue;
      if (isRest(t, restOf(bone, prop))) continue;
      let tr = t;
      // Sprint: kein Vorrücken der ganzen Figur (das macht das Spiel selbst)
      if (name === 'Dodge_Forward' && bone === 'root' && prop === 'position') {
        tr = t.clone();
        for (let i = 2; i < tr.values.length; i += 3) tr.values[i] = 0;
      }
      if (bone === 'hips' && prop === 'quaternion') hipsQ = t;
      (KAY_UPPER.has(bone) ? up : lo).push(tr);
    }
    // Hüftdrehung um die Hochachse über die Zeit: bei Angriffen wird sie auf den Oberkörper
    // übertragen (Ausholen), bei der Drehattacke auf die ganze Figur.
    const N = 48, yaw = new Float32Array(N + 1);
    if (hipsQ) {
      const ip = hipsQ.createInterpolant();
      let prev = 0;
      for (let i = 0; i <= N; i++) {
        const q = ip.evaluate((i / N) * c.duration);
        let y = Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
        if (i > 0) y = prev + angleDiff(prev, y); // ohne Sprung bei ±180°
        yaw[i] = prev = y;
      }
    }
    out[name] = { lo: new THREE.AnimationClip(name + ':lo', c.duration, lo), up: new THREE.AnimationClip(name + ':up', c.duration, up), dur: c.duration, yaw };
  }
  return (KAY_CLIPS[pack] = out);
}
function kayYawAt(cl, t) {
  const N = cl.yaw.length - 1, x = clamp(t / cl.dur, 0, 1) * N, i = Math.min(N - 1, Math.floor(x));
  return lerp(cl.yaw[i], cl.yaw[i + 1], x - i);
}

// Angriffsgesten: Ausschnitt [t0, t1] des Clips, Abspieltempo, Drehattacke (spin)
const HERO_GESTURES = {
  slash: { clip: '1H_Melee_Attack_Slice_Horizontal', t0: 0.13, t1: 0.66, rate: 1.35 },
  stab: { clip: '1H_Melee_Attack_Stab', t0: 0.28, t1: 0.74, rate: 1.3, alt: 'slash' },
  shoot: { clip: '2H_Ranged_Shoot', t0: 0.03, t1: 0.52, rate: 1.55 },
  cast: { clip: 'Spellcast_Shoot', t0: 0, t1: 0.5, rate: 1.35 },
  raise: { clip: 'Spellcast_Raise', t0: 0.12, t1: 0.95, rate: 1.7, alt: 'cast' },
  throw: { clip: 'Throw', t0: 0.5, t1: 1.0, rate: 1.3 },
  chop: { clip: '2H_Melee_Attack_Chop', t0: 0.5, t1: 1.02, rate: 1.4, alt: 'slash' },
  spin: { clip: '2H_Melee_Attack_Spin', t0: 0.58, t1: 1.32, rate: 1.45, spin: true },
};
// Fortbewegung (in Figur-Einheiten, Maßstab 1), gemessen an den Clips: So schnell zieht der Fuß in der
// Standphase nach hinten (= Tempo ohne Rutschen); Phasenversatz von Running_A gegenüber Walking_A, bei
// dem die Beine beim Überblenden im Gleichtakt schwingen.
const KAY_WALK_V = 0.8, KAY_RUN_V = 4.5, KAY_RUN_PHASE = 0.97;
const HERO_BASE = ['Idle', 'Walking_A', 'Running_A', 'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Dodge_Forward', 'Death_A', 'Cheer'];
const _hq = new THREE.Quaternion(), _hy = new THREE.Vector3(0, 1, 0);
// Schritte (volle Zyklen) pro Sekunde, die zum Tempo passen: Gehen ruhig, Rennen kräftig
function kayCadence(sp) {
  return sp < 1.6 ? 0.55 + 0.6 * sp : sp < 4.5 ? 1.51 + (sp - 1.6) * 0.09 : 1.771 + (sp - 4.5) * 0.115;
}

// Steuert Übergänge, Schichten und Zeiten. Alle Uhren laufen mit der übergebenen Spielzeit
// (Pause friert ein, Zeitlupe wirkt). Der Mixer wertet nur noch aus (update(0)). Stehen, Gehen und Rennen mischen sich nach
// Tempo; jeder andere Wechsel (Sprung, Landung, Sprint, Hieb, Treffer) gilt sofort und läuft weich ein (blende.js):
// weich(h) meldet ihn an, h ist die Halbwertszeit in Sekunden.
// stride: Maßstab der Figur in Laufrichtung (für die Schrittlänge) · shoot: eigene Schussgeste (Bogen)
function HeroAnim(f, pack, stride, shoot) {
  this.C = kayClips(pack, f.clips, f.bones);
  if (shoot) this.C = shoot.carry(this.C);
  for (const n of ['Idle', 'Walking_A', 'Running_A', 'Jump_Start']) if (!this.C[n]) throw new Error('Animation fehlt: ' + n);
  this.mixer = new THREE.AnimationMixer(f.root); this.acts = [];
  this.bones = f.bones; this.stride = stride;
  this.base = {};
  for (const n of HERO_BASE) {
    const cl = this.C[n];
    if (!cl) continue;
    this.base[n] = { cl, lo: this.act(cl.lo), up: this.act(cl.up), w: 0 };
  }
  this.gestures = {};
  for (const k in HERO_GESTURES) {
    let g = HERO_GESTURES[k];
    if (!this.C[g.clip] && g.alt) g = HERO_GESTURES[g.alt];
    const cl = this.C[g.clip];
    if (cl && !(shoot && k === 'shoot')) this.gestures[k] = { g, cl, up: this.act(cl.up) };
  }
  if (shoot) this.gestures.shoot = { g: shoot.g, cl: shoot, up: this.act(shoot.up) };
  this.hitCl = this.C.Hit_A || null;
  this.hitUp = this.hitCl ? this.act(this.hitCl.up) : null;
  // Zustände: move (Idle/Gehen/Rennen nach Tempo), jump, air, land, dodge, death, cheer
  this.cur = 'move';
  // Alle Knochen, die ein Clip bewegt
  const gel = new Map();
  for (const a of this.acts) for (const t of a.getClip().tracks) {
    const d = t.name.lastIndexOf('.'), o = f.bones[t.name.slice(0, d)] || f.root.getObjectByName(t.name.slice(0, d)), e = gel.get(o) || { o, lage: false };
    if (!o) continue;
    if (t.name.endsWith('.position')) e.lage = true;
    gel.set(o, e);
  }
  for (const n of ['spine', 'chest']) if (!gel.has(f.bones[n])) gel.set(f.bones[n], { o: f.bones[n] });
  this.blende = new KnochenBlende([...gel.values()]);
  this.dreh = new ZahlenBlende(1, 0); this.drehW = new Float32Array(1); // Drehattacke: Die ganze Figur dreht sich mit
  this.t = { idle: Math.random() * 2, phase: 0, jump: 0, air: 0, land: 0, dodge: 0, death: 0, cheer: 0 };
  this.speed = 0; this.vyPrev = 0; this.cheerLeft = 0;
  this.gest = null; this.gestAge = 9; this.gestW = 0; this.gestRate = 1; this.gestIn = 0.17; this.gestYaw0 = 0; this.hit = -1;
  this.twist = 0; this.twistV = 0; this.twistT = 0; this.spinYaw = 0;
  this.forced = true;
}
HeroAnim.prototype.act = function (clip) {
  const a = this.mixer.clipAction(clip);
  a.play(); a.weight = 0; this.acts.push(a);
  return a;
};
HeroAnim.prototype.weich = function (halb) { this.blende.weich(halb); this.dreh.weich(halb); };
HeroAnim.prototype.go = function (state, halb) {
  if (this.cur === state) return;
  this.cur = state; this.weich(halb);
  if (this.t[state] !== undefined && state !== 'move') this.t[state] = 0;
};
// Angriffsgeste (Oberkörper); gedrosselt, damit es nicht zappelt. true, wenn sie startet.
HeroAnim.prototype.gesture = function (kind) {
  const G0 = this.gestures[kind];
  if (!G0 || this.cur === 'death' || this.cur === 'cheer') return false;
  if (G0.g.bow) return this.loose(G0);
  // Eine gespannte Sehne wird nicht für eine andere Geste losgelassen
  if (this.gest && (this.gestAge < 0.42 || this.drawing())) return false;
  if (this.gest && this.gest !== G0) this.gest.up.weight = 0;
  this.gest = G0; this.gestAge = 0; this.gestT = G0.g.t0; this.weich(0.035);
  this.gestYaw0 = kayYawAt(G0.cl, G0.g.t0);
  return true;
};
// Bogen: Zieht Lyra gerade die Sehne (vor dem Loslassen)?
HeroAnim.prototype.drawing = function () { return !!this.gest && !!this.gest.g.bow && this.gestT < this.gest.g.rel; };
// Bogen ausziehen, sodass er in lead Sekunden losgelassen wird (renderPlayer ruft das vor dem Schuss auf)
HeroAnim.prototype.draw = function (lead) {
  const G0 = this.gestures.shoot;
  if (!G0 || !G0.g.bow || this.cur === 'death' || this.cur === 'cheer' || this.drawing()) return false;
  const g = G0.g;
  if (this.gest === G0) this.gestT -= G0.cl.dur; // noch vom letzten Schuss oben: nahtlos weiter im Kreis
  else {
    if (this.gest && this.gestAge < 0.3) return false;
    if (this.gest) this.gest.up.weight = 0;
    this.gest = G0; this.gestAge = 0; this.gestW = 0; this.gestYaw0 = 0; this.weich(0.05);
    this.gestT = g.rel - clamp(lead * 1.15, 0.06, g.rel);
    this.gestIn = clamp(lead * 0.6, 0.09, 0.17); // so lange dauert das Hochnehmen
  }
  this.gestRate = clamp((g.rel - this.gestT) / Math.max(lead, 0.03), 0.6, 3.2);
  return true;
};
// Bogen loslassen: Der Pfeil fliegt jetzt
HeroAnim.prototype.loose = function (G0) {
  const g = G0.g;
  if (this.gest === G0) {
    if (this.gestT >= g.rel + 0.02) return false; // gerade erst geschossen
    if (Math.abs(this.gestT - g.rel) > 0.03) this.weich(0.03);
    this.gestT = g.rel;
  } else {
    if (this.gest && this.gestAge < 0.42) return false;
    if (this.gest) this.gest.up.weight = 0;
    this.gest = G0; this.gestAge = 0; this.gestW = 0; this.gestYaw0 = 0; this.gestT = g.rel - 0.05; this.gestIn = 0.09; this.weich(0.04);
  }
  this.gestRate = 1;
  return true;
};
HeroAnim.prototype.hurt = function () { if (this.hitUp && this.cur !== 'death') { this.hit = 0; this.weich(0.03); } };
// Einmal (oder n-mal) jubeln, danach zurück zur Fortbewegung (Menü)
HeroAnim.prototype.cheer = function (n) { if (this.base.Cheer) { this.cheerLeft = n || 1; this.go('cheer', 0.11); } };

// s: { speed, grounded, vy, dashing, dead, victory }
HeroAnim.prototype.update = function (dt, s) {
  if (!(dt > 0) && !this.forced) return;
  this.forced = false;
  const B = this.base, T = this.t;
  // --- Zustand wählen ---
  const air = !s.grounded;
  if (s.dead) this.go('death', 0.055);
  else if (s.victory) this.go('cheer', 0.12);
  else if (s.dashing) this.go('dodge', 0.032);
  else if (air) {
    if (this.cur !== 'jump' && this.cur !== 'air') this.go(s.vy > 2 ? 'jump' : 'air', s.vy > 2 ? 0.035 : 0.085);
    else if (s.vy > this.vyPrev + 4) { this.cur = 'jump'; this.weich(0.035); T.jump = 0; } // Doppelsprung
  } else if (this.cur === 'jump' || this.cur === 'air') this.go('land', 0.035);
  else if (this.cur === 'dodge') this.go('move', 0.06);
  else if (this.cur === 'land') {
    // Landen: im Stand ganz, im Laufen nur kurz einfedern
    if (T.land > (this.speed > 1.5 ? 0.16 : 0.42)) this.go('move', this.speed > 1.5 ? 0.055 : 0.09);
  } else if (this.cur === 'cheer' && !s.victory && this.cheerLeft <= 0) this.go('move', 0.14);
  else if (this.cur === 'death' && !s.dead) this.go('move', 0.09);
  this.vyPrev = s.vy;
  // --- Fortbewegung: Idle ↔ Gehen ↔ Rennen nach geglättetem Tempo, Schritte ohne Rutschen ---
  this.speed += (s.speed - this.speed) * (1 - Math.exp(-dt * 14));
  const sp = this.speed / this.stride; // in Figur-Einheiten
  const W = B.Walking_A, R = B.Running_A, I = B.Idle;
  const moveK = smoothstep(0.08, 0.65, sp);
  // Schrittlänge = Tempo / Schrittfrequenz; daraus folgt, wie viel Rennen im Gang steckt. Die Frequenz
  // wird danach aus der gemischten Schrittlänge zurückgerechnet, damit die Füße nicht rutschen.
  const lenW = KAY_WALK_V * W.cl.dur, lenR = KAY_RUN_V * R.cl.dur;
  const runK = clamp((sp / kayCadence(sp) - lenW) / (lenR - lenW), 0, 1);
  const freq = clamp(sp / (lenW + runK * (lenR - lenW)), 0.55, 3.4);
  T.phase = (T.phase + dt * freq * (moveK > 0.01 ? 1 : 0)) % 1;
  T.idle += dt;
  const wts = this._w || (this._w = {}), gm = this.cur === 'move' ? 1 : 0;
  wts.Idle = gm * (1 - moveK); wts.Walking_A = gm * moveK * (1 - runK); wts.Running_A = gm * moveK * runK;
  I.time = T.idle % I.cl.dur; W.time = T.phase * W.cl.dur; R.time = ((T.phase + KAY_RUN_PHASE) % 1) * R.cl.dur;
  // --- Einmal-Zustände ---
  const one = (name, key, t0, rate, loop) => {
    const b = B[name];
    if (!b) return;
    if (this.cur === key) T[key] += dt * rate;
    const tt = t0 + T[key];
    b.time = loop ? tt % b.cl.dur : Math.min(tt, b.cl.dur - 1e-3);
    wts[name] = this.cur === key ? 1 : 0;
  };
  one('Jump_Start', 'jump', 0.27, 1.25, false);
  if (this.cur === 'jump' && 0.27 + T.jump >= B.Jump_Start.cl.dur - 0.02) this.go('air', 0.07);
  one('Jump_Idle', 'air', 0, 1, true);
  one('Jump_Land', 'land', 0.16, 1.3, false);
  one('Dodge_Forward', 'dodge', 0.02, 1.25, false);
  one('Death_A', 'death', 0, 1, false);
  // Jubeln: beim Sieg endlos, sonst n-mal
  one('Cheer', 'cheer', 0, 1, s.victory || this.cheerLeft > 1);
  if (this.cur === 'cheer' && !s.victory && this.cheerLeft > 0 && T.cheer >= B.Cheer.cl.dur * 0.97) {
    if (--this.cheerLeft > 0) T.cheer = 0; else this.go('move', 0.16);
  }
  // --- Oberkörper-Schichten: Angriff (a) und Treffer (h) ---
  let a = 0, h = 0, gyaw = 0, spin = 0;
  const gs = this.gest;
  if (gs) {
    const g = gs.g;
    this.gestAge += dt;
    this.gestT += dt * (g.bow ? this.gestRate : g.rate);
    const left = (g.t1 - this.gestT) / g.rate;
    if (left <= (g.bow ? 0 : 0.1) || this.cur === 'death' || this.cur === 'cheer') { gs.up.weight = 0; this.gest = null; this.weich(0.07); } else {
      if (g.bow) { // sanft hoch und wieder herunter; bleibt oben, wenn gleich der nächste Schuss folgt
        this.gestW = clamp(this.gestW + clamp((left > 0.2 ? 1 : 0) - this.gestW, -dt / 0.2, dt / this.gestIn), 0, 1);
        a = this.gestW * this.gestW * (3 - 2 * this.gestW);
      } else a = 1;
      gs.up.time = g.bow ? (this.gestT + gs.cl.dur) % gs.cl.dur : this.gestT;
      const dy = kayYawAt(gs.cl, this.gestT) - this.gestYaw0;
      if (g.spin) spin = dy; else gyaw = clamp(dy, -0.9, 0.9) * a;
    }
  }
  if (this.hit >= 0) {
    this.hit += dt * 1.25;
    const left = (0.42 - this.hit) / 1.25;
    if (left <= 0.08 || this.cur === 'death') { this.hit = -1; this.hitUp.weight = 0; this.weich(0.065); } else {
      h = 0.8;
      this.hitUp.time = this.hit;
    }
  }
  const upK = (1 - a) * (1 - h);
  for (const n in B) { const b = B[n], w = wts[n] || 0; b.lo.weight = w; b.up.weight = w * upK; b.lo.time = b.up.time = b.time || 0; }
  if (gs && this.gest) gs.up.weight = a * (1 - h);
  if (this.hitUp && this.hit >= 0) this.hitUp.weight = h;
  // --- Oberkörper zum Ziel drehen (Zielen beim Laufen) + Ausholbewegung des Angriffs ---
  const x0 = this.twist - this.twistT, e = Math.exp(-16 * dt), tmp = (this.twistV + 16 * x0) * dt;
  this.twistV = (this.twistV - 16 * tmp) * e;
  this.twist = this.twistT + (x0 + tmp) * e;
  const tw = (this.cur === 'death' || this.cur === 'cheer' ? 0 : this.twist) + gyaw;
  // --- Auswerten; danach klingt aus, was die neue Bewegung von der alten trennt ---
  const Z = this.blende;
  Z.vor();
  this.mixer.update(0);
  Z.merken();
  if (Math.abs(tw) > 1e-4) {
    this.bones.spine.quaternion.multiply(_hq.setFromAxisAngle(_hy, tw * 0.45));
    this.bones.chest.quaternion.multiply(_hq.setFromAxisAngle(_hy, tw * 0.55));
  }
  Z.nach(dt);
  this.drehW[0] = spin;
  this.spinYaw = this.dreh.nach(this.drehW, dt)[0];
};

// ---------- Hüte (über Erfolge freigeschaltet) ----------
// Höhe der Hutkrempe über der Kopfmitte, passend zur Kopfbedeckung des Helden
const HAT_Y = { knight: 0.47, archer: 0.5, mage: 0.36, ninja: 0.45, dwarf: 0.46 };
// Sitz auf den großen KayKit-Köpfen: [so weit unter dem Scheitel, Breite, Höhe] – Krone und Kranz
// umschließen den Kopf, Mützen decken ihn ab, der Heiligenschein schwebt knapp darüber
const HAT_KAY = {
  crown: [0.24, 1.44, 1.44], slime: [0.17, 1.6, 1.6], tophat: [0.18, 1.42, 1.3], witch: [0.2, 1.54, 1.4], party: [0.17, 1.45, 1.3],
  propeller: [0.3, 1.5, 1.7], flowers: [0.3, 1.38, 1.3], mushroom: [0.28, 1.46, 1.46], halo: [0.13, 1.3, 1.3], devil: [0.12, 1.5, 1.5],
};
function buildHat(id) {
  const g = new THREE.Group();
  const M = (color, o = {}) => mat(Object.assign({ color, rim: true }, o));
  const gold = M(0xffcf4a, { metal: 0.55, rough: 0.3, emissive: 0x3a2400 });
  if (id === 'crown') {
    part(g, GEO.cyl12, gold, 0.66, 0.2, 0.66, 0, 0.08, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      part(g, GEO.cone12, gold, 0.15, 0.26, 0.15, Math.sin(a) * 0.27, 0.3, Math.cos(a) * 0.27);
      part(g, GEO.ball1, M(i % 2 ? 0xff3b6b : 0x46c2ff, { rough: 0.1, emissive: i % 2 ? 0x500018 : 0x002850 }), 0.09, 0.09, 0.09, Math.sin(a + 0.63) * 0.33, 0.09, Math.cos(a + 0.63) * 0.33);
    }
  } else if (id === 'slime') {
    part(g, GEO.ball2, M(0x5fd34c, { rough: 0.3 }), 0.66, 0.5, 0.62, 0, 0.16, 0);
    part(g, GEO.ball1, M(0xb6ff9a, { rough: 0.2 }), 0.18, 0.1, 0.14, 0.12, 0.34, 0.1);
    for (const sx of [-1, 1]) {
      part(g, GEO.ball1, M(0xffffff, { rough: 0.3 }), 0.13, 0.15, 0.06, sx * 0.1, 0.2, 0.29);
      part(g, GEO.ball1, M(0x15151f, { rough: 0.2 }), 0.07, 0.09, 0.05, sx * 0.1, 0.19, 0.31);
    }
  } else if (id === 'tophat') {
    const black = M(0x22202a, { rough: 0.5 });
    part(g, GEO.cyl12, black, 0.95, 0.05, 0.95, 0, 0.02, 0);
    part(g, GEO.cyl12, black, 0.58, 0.62, 0.58, 0, 0.34, 0);
    part(g, GEO.cyl12, M(0xd9363e), 0.6, 0.12, 0.6, 0, 0.1, 0);
  } else if (id === 'witch') {
    const dark = M(0x1e1530, { rough: 0.6 });
    part(g, GEO.cyl12, dark, 1.0, 0.05, 1.0, 0, 0.02, 0);
    // Kegelstumpf mit nach hinten geknickter Spitze
    part(g, new THREE.CylinderGeometry(0.115, 0.29, 0.5, 12), dark, 1, 1, 1, 0, 0.27, -0.03, -0.12, 0, 0);
    part(g, GEO.ball1, dark, 0.235, 0.235, 0.235, 0, 0.51, -0.06);
    part(g, GEO.cone12, dark, 0.23, 0.44, 0.23, 0, 0.69, -0.17, -0.55, 0, 0);
    part(g, GEO.cyl12, M(0xb04ad9), 0.56, 0.1, 0.56, 0, 0.08, 0);
    box(g, gold, 0.14, 0.12, 0.04, 0, 0.08, 0.28);
  } else if (id === 'party') {
    part(g, GEO.cone12, M(0xff5fa2), 0.5, 0.75, 0.5, 0, 0.36, 0);
    part(g, GEO.cyl12, M(0x46c2ff), 0.42, 0.07, 0.42, 0, 0.14, 0);
    part(g, GEO.cyl12, M(0xffd84a), 0.24, 0.07, 0.24, 0, 0.42, 0);
    part(g, GEO.ball1, M(0xfff6c8), 0.18, 0.18, 0.18, 0, 0.76, 0);
  } else if (id === 'propeller') {
    part(g, GEO.ball2, M(0xd9363e), 0.7, 0.42, 0.7, 0, 0.02, 0);
    part(g, GEO.ball2, M(0xffd84a), 0.36, 0.2, 0.72, 0, 0.11, 0);
    part(g, GEO.ball2, M(0x46c2ff), 0.72, 0.2, 0.36, 0, 0.11, 0);
    part(g, GEO.cyl12, M(0x2b2b38), 0.05, 0.16, 0.05, 0, 0.26, 0);
    const spin = new THREE.Group(); spin.position.y = 0.34; g.add(spin);
    box(spin, M(0xffd84a), 0.7, 0.03, 0.12, 0, 0, 0, 0.25, 0, 0);
    box(spin, M(0x46c2ff), 0.12, 0.03, 0.7, 0, 0, 0, 0, 0, 0.25);
    part(spin, GEO.ball1, M(0xd9363e), 0.08, 0.08, 0.08, 0, 0.02, 0);
    g.userData.spin = spin;
  } else if (id === 'flowers') {
    part(g, GEO.torus, M(0x3f9e55), 0.68, 0.68, 0.68, 0, 0.04, 0, Math.PI / 2, 0, 0);
    const cols = [0xff7aa8, 0xffd84a, 0xffffff, 0xb08aff, 0xff9a4a, 0x7fd8ff];
    // Blüten schräg außen auf dem Kranz (nach oben außen geneigt)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, sn = Math.sin(a), cs = Math.cos(a), col = cols[i % 6];
      const f = part(g, GEO.ball1, M(col, { rough: 0.5 }), 0.21, 0.09, 0.21, sn * 0.41, 0.1, cs * 0.41);
      f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sn, 0.9, cs).normalize());
      part(g, GEO.ball1, M(col === 0xffd84a ? 0xff9a4a : 0xffe066), 0.085, 0.085, 0.085, sn * 0.44, 0.13, cs * 0.44);
    }
  } else if (id === 'mushroom') {
    part(g, GEO.cyl12, M(0xf7dfb8), 0.6, 0.06, 0.6, 0, 0.02, 0);
    part(g, GEO.ball2, M(0xe8423a, { rough: 0.5 }), 0.9, 0.5, 0.9, 0, 0.1, 0);
    // Punkte liegen auf der Kappe (Ellipsoid 0,45 × 0,25), ausgerichtet an ihrer Oberfläche
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * TAU + 0.3, r = i < 5 ? 0.33 : 0, d = i < 5 ? 0.17 : 0.2;
      const x = Math.sin(a) * r, z = Math.cos(a) * r, y = 0.25 * Math.sqrt(1 - (r / 0.45) ** 2);
      const f = part(g, GEO.ball1, M(0xfff4e0), d, 0.07, d, x, 0.1 + y, z);
      f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x / 0.2025, y / 0.0625, z / 0.2025).normalize());
    }
  } else if (id === 'halo') {
    const glow = new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffd84a, emissiveIntensity: 1.6 });
    part(g, GEO.torus, glow, 0.6, 0.6, 0.45, 0, 0.32, 0, Math.PI / 2, 0, 0).castShadow = false;
  } else if (id === 'devil') {
    const red = M(0xd9282f, { rough: 0.4 });
    for (const sx of [-1, 1]) {
      part(g, GEO.cone12, red, 0.13, 0.3, 0.13, sx * 0.22, 0.08, 0.06, 0, 0, -sx * 0.45);
      part(g, GEO.cone12, red, 0.08, 0.18, 0.08, sx * 0.3, 0.26, 0.06, 0, 0, -sx * 0.9);
    }
  }
  return g;
}
// Verschmilzt die Teile eines Huts zu einem Gitter mit Eckenfarben (ein Draw-Call statt bis zu 13);
// der Propeller bleibt als drehbares Teil einzeln. Jeder Hut wird nur einmal gebaut und danach geteilt.
const HAT_CACHE = {};
function hatModel(id) {
  let c = HAT_CACHE[id];
  if (!c) {
    const src = buildHat(id), spin = src.userData.spin;
    src.updateMatrixWorld(true);
    const bake = (group, skip) => {
      const inv = group.matrixWorld.clone().invert(), list = [];
      group.traverse((o) => { if (o.isMesh && !(skip && skip.getObjectById(o.id))) list.push(o); });
      if (list.length === 1) return [list[0].geometry.clone().applyMatrix4(inv.clone().multiply(list[0].matrixWorld)), list[0].material];
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), e = new THREE.Euler(), m = new THREE.Matrix4();
      const geo = mergeParts(list.map((o) => {
        m.multiplyMatrices(inv, o.matrixWorld).decompose(p, q, sc);
        const col = o.material.color.clone();
        if (o.material.emissive) col.add(o.material.emissive.clone().multiplyScalar(0.7));
        return { geo: o.geometry, color: col, pos: p.toArray(), rot: e.setFromQuaternion(q).toArray().slice(0, 3), scale: sc.toArray() };
      }));
      return [Surf.tag(geo, id), mat({ vertexColors: true, rim: true, rough: 0.5 })];
    };
    c = HAT_CACHE[id] = { main: bake(src, spin), spin: spin ? bake(spin) : null, spinPos: spin ? spin.position : null };
  }
  const g = new THREE.Group(), add = (to, [geo, material]) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = GFX.shadows && id !== 'halo';
    to.add(m);
  };
  add(g, c.main);
  if (c.spin) {
    const sp = new THREE.Group();
    sp.position.copy(c.spinPos); add(sp, c.spin); g.add(sp);
    g.userData.spin = sp;
  }
  return g;
}
// Setzt (oder entfernt) den Hut eines Heldenmodells. KayKit-Figuren: Hut am Kopfknochen
// (nickt und wippt mit), eingebaute Kopfbedeckung (Helm, Zauberhut, Bärenfell) wird ausgeblendet.
function attachHat(model, charId, hatId) {
  const u = model.userData;
  if (u.hat) { if (u.hat.parent) u.hat.parent.remove(u.hat); u.hat = null; }
  const on = !!hatId && hatId !== 'none' && !!HATS[hatId];
  if (u.gear) u.gear.visible = !on;
  if (u.kay) u.kay.headgear(!on);
  if (!on) return;
  const h = hatModel(hatId);
  if (u.kay) {
    const [top, w, z] = u.kay.cfg.hat, [drop, sx, sy] = HAT_KAY[hatId] || [0.2, 1.4, 1.4];
    h.position.set(0, top - drop, z); h.scale.set(sx * w, sy, sx * w);
  } else h.position.y = HAT_Y[charId] || 0.45;
  u.head.add(h);
  u.hat = h;
  model.updateMatrixWorld(true);
  addOutline(h, 0.035);
}

// ---------- Gegner (zusammengesetzte Geometrien für InstancedMesh) ----------
// Glied (Kapsel) von Punkt a nach Punkt b, z. B. Spinnenbeine
function limb(a, b, r, color) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d);
  return { geo: GEO.cyl, color, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], scale: [r, len, r], dir: d };
}
// Körperteile für die Teile-Animation im Vertex-Shader (js/crowd.js): Art, Drehpunkt, Phasenversatz (0..1)
const RIG_KIND = { leg: 1, arm: 2, wing: 3, ear: 4, tail: 5, spider: 6, lid: 7, wave: 8, head: 9 };
const enemyRig = (kind, pivot, off = 0) => [RIG_KIND[kind] + off, pivot[0], pivot[1], pivot[2]];
// Wie mergeParts, dazu je Vertex Drehpunkt und Art des Körperteils (Attribut rigP).
// Teile ohne rig bleiben starr. Gegner sind oft zu Hunderten im Bild und dabei nur 30–60 Pixel
// groß: Deshalb gibt es zwei Detailstufen mit gröberen Grundformen.
//   lod 0 (nah):   große Kugeln als Ikosaeder (80 Dreiecke), kleine Teile noch gröber
//   lod 1 (fern):  alles als sehr grobe, weich schattierte Formen, Winzteile entfallen
// Gleiche Vertices werden verschmolzen (Index-Geometrie): Der Vertex-Shader läuft dann nur
// einmal je Ecke statt einmal je Dreiecksecke.
const ENEMY_PRIM = {};
function enemyPrim() {
  if (ENEMY_PRIM.s36) return ENEMY_PRIM;
  Object.assign(ENEMY_PRIM, {   // Dreiecke je Form in Klammern
    s36: new THREE.SphereGeometry(0.5, 6, 4),             // (36) weich
    cap60: new THREE.CapsuleGeometry(0.5, 1, 1, 6),       // (60)
    cap40: new THREE.CapsuleGeometry(0.5, 1, 1, 4),       // (40)
    cyl20: new THREE.CylinderGeometry(0.5, 0.5, 1, 5),    // (20)
    cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 3),    // (12)
    cone12: new THREE.ConeGeometry(0.5, 1, 4),            // (12)
    rbox48: roundedBox(1, 1, 1, 0.18, 0),                 // (48) statt 192
    torus100: new THREE.TorusGeometry(0.5, 0.15, 5, 10),  // (100) statt 320
    torus64: new THREE.TorusGeometry(0.5, 0.15, 4, 8),    // (64)
  });
  return ENEMY_PRIM;
}
// Grundform je Detailstufe. s: größte Skalierung des Teils, r: Dicke (bei Säulen, Kegeln und
// Kapseln zählt der Querschnitt, nicht die Länge – dünne Beine brauchen kaum Ecken)
function enemyPrimFor(geo, s, r, lod) {
  const L = enemyPrim();
  const round = geo === GEO.ball3 || geo === GEO.ball2 || geo === GEO.ball1 || geo === GEO.sphere;
  const capsule = geo === GEO.capsule || geo === GEO.capsuleLo, cyl = geo === GEO.cyl12 || geo === GEO.cyl, cone = geo === GEO.cone12 || geo === GEO.cone;
  if (lod === 0) {
    if (round) return s > 1.4 ? GEO.ball2 : s > 0.4 ? GEO.ball1 : L.s36;
    if (capsule) return r <= 0.12 ? L.cap40 : L.cap60;
    if (cyl) return r <= 0.12 ? L.cyl12 : r <= 0.3 ? L.cyl20 : GEO.cyl;
    if (cone) return r <= 0.12 ? L.cone12 : r <= 0.3 ? GEO.cone : GEO.cone12;
    if (geo === GEO.rbox) return s <= 0.35 ? GEO.box : L.rbox48;
    if (geo === GEO.torus) return L.torus100;
    return geo;
  }
  if (round) return s <= 0.26 ? GEO.ball : L.s36;
  if (capsule) return L.cap40;
  if (cyl) return r <= 0.2 ? L.cyl12 : L.cyl20;
  if (cone) return L.cone12;
  if (geo === GEO.rbox) return GEO.box;
  if (geo === GEO.torus) return L.torus64;
  return geo;
}
function mergeRig(parts, lod = 0) {
  const geos = [], used = [];
  for (const p of parts) {
    const sc = p.scale || [1, 1, 1], s = Math.max(sc[0], sc[1], sc[2]), r = Math.max(sc[0], sc[2]);
    // fern: Winzteile (Lichtpunkte, kleine Nieten) weglassen
    if (lod === 1 && s <= 0.07 && !p.keep) continue;
    const geo = enemyPrimFor(p.geo, s, r, lod);
    geos.push(mergeParts([geo === p.geo ? p : Object.assign({}, p, { geo })]));
    used.push(p);
  }
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), rp = new Float32Array(n * 4);
  let o = 0;
  used.forEach((p, i) => {
    const g = geos[i], c = g.attributes.position.count, r = p.rig;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    if (r) for (let k = 0; k < c; k++) { const q = (o + k) * 4; rp[q] = r[1]; rp[q + 1] = r[2]; rp[q + 2] = r[3]; rp[q + 3] = r[0]; }
    o += c;
    g.dispose();
  });
  // Verschmelzen: gleiche Position, Normale, Farbe und Gelenk = eine Ecke
  const map = new Map(), idx = new Uint32Array(n), keep = [];
  const q = (x) => Math.round(x * 1e4);
  for (let i = 0; i < n; i++) {
    const k = q(pos[i * 3]) + ',' + q(pos[i * 3 + 1]) + ',' + q(pos[i * 3 + 2]) + '|' + Math.round(nor[i * 3] * 500) + ',' + Math.round(nor[i * 3 + 1] * 500) + ',' + Math.round(nor[i * 3 + 2] * 500) +
      '|' + q(col[i * 3]) + ',' + q(col[i * 3 + 1]) + ',' + q(col[i * 3 + 2]) + '|' + rp[i * 4 + 3] + ',' + rp[i * 4] + ',' + rp[i * 4 + 1] + ',' + rp[i * 4 + 2];
    let j = map.get(k);
    if (j === undefined) { j = keep.length; map.set(k, j); keep.push(i); }
    idx[i] = j;
  }
  const m = keep.length, P2 = new Float32Array(m * 3), N2 = new Float32Array(m * 3), C2 = new Float32Array(m * 3), R2 = new Float32Array(m * 4);
  keep.forEach((i, j) => {
    P2.set(pos.subarray(i * 3, i * 3 + 3), j * 3); N2.set(nor.subarray(i * 3, i * 3 + 3), j * 3);
    C2.set(col.subarray(i * 3, i * 3 + 3), j * 3); R2.set(rp.subarray(i * 4, i * 4 + 4), j * 4);
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P2, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N2, 3));
  out.setAttribute('color', new THREE.BufferAttribute(C2, 3));
  out.setAttribute('rigP', new THREE.BufferAttribute(R2, 4));
  out.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(idx) : idx, 1));
  out.computeBoundingSphere();
  return out;
}
// lod: Detailstufe (siehe mergeRig)
function enemyGeometry(type, lod = 0) {
  const W_ = 0xffffff, P = 0x15151f;
  const mp = (parts) => mergeRig(parts, lod);
  // tag: alle Teile einer Liste bekommen dieselbe Bewegung (z. B. Kopf samt Augen)
  const tag = (r, list) => list.map((q) => Object.assign({ rig: r }, q));
  const eyesAt = (y, z, sp, s) => [
    { geo: GEO.ball1, color: W_, pos: [-sp, y, z], scale: [s, s * 1.2, s * 0.5] },
    { geo: GEO.ball1, color: W_, pos: [sp, y, z], scale: [s, s * 1.2, s * 0.5] },
    { geo: GEO.ball1, color: P, pos: [-sp, y - s * 0.08, z + s * 0.14], scale: [s * 0.55, s * 0.7, s * 0.4] },
    { geo: GEO.ball1, color: P, pos: [sp, y - s * 0.08, z + s * 0.14], scale: [s * 0.55, s * 0.7, s * 0.4] },
  ];
  switch (type) {
    case 'slime': return mp([
      { geo: GEO.ball1, color: 0x5fd34c, pos: [0, 0.48, 0], scale: [1.3, 1.0, 1.3] },
      { geo: GEO.ball1, color: 0x4bbb3b, pos: [0, 0.18, 0], scale: [1.38, 0.38, 1.38] },
      { geo: GEO.ball1, color: 0xb6ff9a, pos: [0.22, 0.78, 0.18], scale: [0.36, 0.2, 0.3] },
      ...eyesAt(0.6, 0.56, 0.2, 0.22),
      { geo: GEO.ball1, color: 0x2a6b22, pos: [0, 0.36, 0.62], scale: [0.18, 0.06, 0.04] },
    ]);
    case 'skeleton': return mp([
      { geo: GEO.capsule, color: 0xe9e4d4, pos: [-0.15, 0.36, 0], scale: [0.16, 0.38, 0.16], rig: enemyRig('leg', [-0.15, 0.7, 0], 0.5) },
      { geo: GEO.capsule, color: 0xe9e4d4, pos: [0.15, 0.36, 0], scale: [0.16, 0.38, 0.16], rig: enemyRig('leg', [0.15, 0.7, 0]) },
      { geo: GEO.capsule, color: 0xd8d2bf, pos: [0, 1.0, 0], scale: [0.5, 0.36, 0.34] },
      { geo: GEO.box, color: 0x8a8370, pos: [0, 1.04, 0.16], scale: [0.4, 0.05, 0.04] },
      { geo: GEO.box, color: 0x8a8370, pos: [0, 0.92, 0.16], scale: [0.36, 0.05, 0.04] },
      ...tag(enemyRig('head', [0, 1.3, 0]), [
        { geo: GEO.ball2, color: 0xf4f0e2, pos: [0, 1.58, 0.02], scale: [0.56, 0.52, 0.52] },
        { geo: GEO.rbox, color: 0xe9e4d4, pos: [0, 1.36, 0.08], scale: [0.36, 0.14, 0.32] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [-0.12, 1.6, 0.22], scale: [0.15, 0.17, 0.08] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [0.12, 1.6, 0.22], scale: [0.15, 0.17, 0.08] },
        { geo: GEO.ball1, color: 0xff5a3a, pos: [-0.12, 1.6, 0.25], scale: [0.05, 0.05, 0.03] },
        { geo: GEO.ball1, color: 0xff5a3a, pos: [0.12, 1.6, 0.25], scale: [0.05, 0.05, 0.03] },
      ]),
      { geo: GEO.capsule, color: 0xe9e4d4, pos: [-0.34, 1.15, 0.26], scale: [0.12, 0.3, 0.12], rot: [Math.PI / 2, 0, 0], rig: enemyRig('arm', [-0.34, 1.15, 0.02]) },
      { geo: GEO.capsule, color: 0xe9e4d4, pos: [0.34, 1.15, 0.26], scale: [0.12, 0.3, 0.12], rot: [Math.PI / 2, 0, 0], rig: enemyRig('arm', [0.34, 1.15, 0.02], 0.5) },
    ]);
    case 'bat': return mp([
      { geo: GEO.ball1, color: 0x5b3a7a, pos: [0, 0.35, 0], scale: [0.62, 0.56, 0.6] },
      { geo: GEO.ball1, color: 0x7a55a0, pos: [0, 0.25, 0.12], scale: [0.4, 0.3, 0.4] },
      { geo: GEO.cone12, color: 0x3f2757, pos: [-0.6, 0.42, 0], scale: [0.5, 0.85, 0.06], rot: [0, 0, 1.25], rig: enemyRig('wing', [-0.24, 0.4, 0]) },
      { geo: GEO.cone12, color: 0x3f2757, pos: [0.6, 0.42, 0], scale: [0.5, 0.85, 0.06], rot: [0, 0, -1.25], rig: enemyRig('wing', [0.24, 0.4, 0]) },
      { geo: GEO.cone12, color: 0x5b3a7a, pos: [-0.16, 0.7, 0], scale: [0.14, 0.26, 0.1], rig: enemyRig('ear', [-0.16, 0.58, 0]) },
      { geo: GEO.cone12, color: 0x5b3a7a, pos: [0.16, 0.7, 0], scale: [0.14, 0.26, 0.1], rig: enemyRig('ear', [0.16, 0.58, 0]) },
      { geo: GEO.ball1, color: 0xff3b3b, pos: [-0.11, 0.42, 0.27], scale: [0.12, 0.1, 0.05] },
      { geo: GEO.ball1, color: 0xff3b3b, pos: [0.11, 0.42, 0.27], scale: [0.12, 0.1, 0.05] },
      { geo: GEO.cone, color: 0xffffff, pos: [-0.05, 0.26, 0.28], scale: [0.04, 0.08, 0.04], rot: [Math.PI, 0, 0] },
      { geo: GEO.cone, color: 0xffffff, pos: [0.05, 0.26, 0.28], scale: [0.04, 0.08, 0.04], rot: [Math.PI, 0, 0] },
    ]);
    case 'spitter': return mp([
      { geo: GEO.capsule, color: 0x3c8f3a, pos: [0, 0.5, 0], scale: [0.3, 0.6, 0.3] },
      { geo: GEO.ball1, color: 0x4fae42, pos: [-0.38, 0.22, 0], scale: [0.6, 0.12, 0.3], rot: [0, 0, 0.35], rig: enemyRig('ear', [-0.12, 0.26, 0]) },
      { geo: GEO.ball1, color: 0x4fae42, pos: [0.38, 0.22, 0], scale: [0.6, 0.12, 0.3], rot: [0, 0, -0.35], rig: enemyRig('ear', [0.12, 0.26, 0], 0.3) },
      { geo: GEO.ball1, color: 0x4fae42, pos: [0, 0.2, -0.36], scale: [0.3, 0.12, 0.55], rot: [0.35, 0, 0], rig: enemyRig('ear', [0, 0.24, -0.12], 0.6) },
      ...tag(enemyRig('head', [0, 0.75, 0]), [
        { geo: GEO.ball2, color: 0xe85d9c, pos: [0, 1.15, 0], scale: [0.85, 0.8, 0.85] },
        { geo: GEO.ball1, color: 0xffb3d6, pos: [-0.2, 1.38, 0.2], scale: [0.14, 0.1, 0.1] },
        { geo: GEO.ball1, color: 0xffb3d6, pos: [0.25, 1.3, -0.1], scale: [0.16, 0.1, 0.12] },
        { geo: GEO.torus, color: 0xb02a66, pos: [0, 1.1, 0.36], scale: [0.36, 0.36, 0.5] },
        { geo: GEO.ball1, color: 0x3a0a20, pos: [0, 1.1, 0.34], scale: [0.26, 0.26, 0.12] },
        ...eyesAt(1.42, 0.3, 0.17, 0.16),
      ]),
    ]);
    case 'golem': return mp([
      { geo: GEO.dodeca, color: 0x7c7f86, pos: [-0.38, 0.45, 0], scale: [0.6, 0.95, 0.65], flat: true, rig: enemyRig('leg', [-0.38, 0.9, 0], 0.5) },
      { geo: GEO.dodeca, color: 0x7c7f86, pos: [0.38, 0.45, 0], scale: [0.6, 0.95, 0.65], flat: true, rig: enemyRig('leg', [0.38, 0.9, 0]) },
      { geo: GEO.dodeca, color: 0x8e9199, pos: [0, 1.5, 0], scale: [1.75, 1.45, 1.25], flat: true },
      { geo: GEO.ball1, color: 0x5e9c46, pos: [0, 2.12, -0.05], scale: [1.4, 0.3, 1.0] },
      ...tag(enemyRig('head', [0, 2.0, 0.1]), [
        { geo: GEO.dodeca, color: 0x9a9da5, pos: [0, 2.25, 0.2], scale: [0.85, 0.7, 0.75], flat: true },
        { geo: GEO.ball1, color: 0xffb13a, pos: [-0.17, 2.28, 0.52], scale: [0.16, 0.1, 0.06] },
        { geo: GEO.ball1, color: 0xffb13a, pos: [0.17, 2.28, 0.52], scale: [0.16, 0.1, 0.06] },
      ]),
      { geo: GEO.box, color: 0xff9a2a, pos: [0, 1.55, 0.62], scale: [0.08, 0.5, 0.04], rot: [0, 0, 0.4] },
      { geo: GEO.dodeca, color: 0x6c6f76, pos: [-1.0, 1.25, 0.1], scale: [0.55, 1.35, 0.6], flat: true, rig: enemyRig('arm', [-0.95, 1.85, 0.1], 0.5) },
      { geo: GEO.dodeca, color: 0x6c6f76, pos: [1.0, 1.25, 0.1], scale: [0.55, 1.35, 0.6], flat: true, rig: enemyRig('arm', [0.95, 1.85, 0.1]) },
    ]);
    case 'ghost': return mp([
      { geo: GEO.cone12, color: 0xdff3ff, pos: [0, 0.62, 0], scale: [1.0, 1.25, 1.0], rot: [Math.PI, 0, 0], rig: enemyRig('wave', [0, 1.15, 0]) },
      { geo: GEO.ball2, color: 0xeef9ff, pos: [0, 1.25, 0], scale: [1.0, 0.92, 1.0] },
      { geo: GEO.ball1, color: 0x223344, pos: [-0.18, 1.32, 0.42], scale: [0.18, 0.24, 0.08] },
      { geo: GEO.ball1, color: 0x223344, pos: [0.18, 1.32, 0.42], scale: [0.18, 0.24, 0.08] },
      { geo: GEO.ball1, color: 0x223344, pos: [0, 1.05, 0.46], scale: [0.2, 0.14, 0.06] },
      { geo: GEO.capsule, color: 0xdff3ff, pos: [-0.5, 1.05, 0.15], scale: [0.14, 0.3, 0.14], rot: [0.8, 0, 0.4], rig: enemyRig('arm', [-0.4, 1.25, 0.02], 0.5) },
      { geo: GEO.capsule, color: 0xdff3ff, pos: [0.5, 1.05, 0.15], scale: [0.14, 0.3, 0.14], rot: [0.8, 0, -0.4], rig: enemyRig('arm', [0.4, 1.25, 0.02]) },
    ]);
    case 'darkKnight': return mp([
      { geo: GEO.capsule, color: 0x2a2633, pos: [-0.2, 0.42, 0], scale: [0.28, 0.5, 0.3], rig: enemyRig('leg', [-0.2, 0.85, 0], 0.5) },
      { geo: GEO.capsule, color: 0x2a2633, pos: [0.2, 0.42, 0], scale: [0.28, 0.5, 0.3], rig: enemyRig('leg', [0.2, 0.85, 0]) },
      { geo: GEO.capsule, color: 0x3a3447, pos: [0, 1.3, 0], scale: [0.9, 0.55, 0.55] },
      { geo: GEO.ball1, color: 0x4a4258, pos: [-0.55, 1.62, 0], scale: [0.45, 0.32, 0.5] },
      { geo: GEO.ball1, color: 0x4a4258, pos: [0.55, 1.62, 0], scale: [0.45, 0.32, 0.5] },
      { geo: GEO.cone12, color: 0x9c93ad, pos: [-0.62, 1.82, 0], scale: [0.1, 0.25, 0.1] },
      { geo: GEO.cone12, color: 0x9c93ad, pos: [0.62, 1.82, 0], scale: [0.1, 0.25, 0.1] },
      ...tag(enemyRig('head', [0, 1.75, 0]), [
        { geo: GEO.ball2, color: 0x2f2a3b, pos: [0, 2.02, 0], scale: [0.6, 0.6, 0.58] },
        { geo: GEO.rbox, color: 0xff2d2d, pos: [0, 2.04, 0.27], scale: [0.36, 0.07, 0.05] },
        { geo: GEO.cone12, color: 0xc9c2d6, pos: [-0.28, 2.4, 0], scale: [0.12, 0.42, 0.12], rot: [0, 0, 0.5] },
        { geo: GEO.cone12, color: 0xc9c2d6, pos: [0.28, 2.4, 0], scale: [0.12, 0.42, 0.12], rot: [0, 0, -0.5] },
      ]),
      ...tag(enemyRig('arm', [0.6, 1.45, 0.1]), [
        { geo: GEO.rbox, color: 0x9aa3b5, pos: [0.66, 1.2, 0.55], scale: [0.1, 0.1, 1.5] },
        { geo: GEO.rbox, color: 0x4a4258, pos: [0.66, 1.2, -0.1], scale: [0.36, 0.08, 0.1] },
      ]),
    ]);
    case 'wisp': return mp([
      { geo: GEO.ball1, color: 0xd8feff, pos: [0, 0.32, 0], scale: [0.56, 0.56, 0.56] },
      { geo: GEO.ball1, color: 0x8ff3ff, pos: [0, 0.34, -0.22], scale: [0.42, 0.42, 0.5], rig: enemyRig('wave', [0, 0.34, 0.05]) },
      { geo: GEO.cone12, color: 0x5fdcff, pos: [0, 0.38, -0.55], scale: [0.36, 0.6, 0.36], rot: [-Math.PI / 2, 0, 0], rig: enemyRig('wave', [0, 0.34, 0.05]) },
      { geo: GEO.cone12, color: 0x9ff7ff, pos: [0, 0.6, -0.3], scale: [0.2, 0.4, 0.2], rot: [-0.9, 0, 0], rig: enemyRig('wave', [0, 0.45, 0.05], 0.3) },
      { geo: GEO.ball1, color: 0x153848, pos: [-0.1, 0.36, 0.25], scale: [0.09, 0.14, 0.05] },
      { geo: GEO.ball1, color: 0x153848, pos: [0.1, 0.36, 0.25], scale: [0.09, 0.14, 0.05] },
    ]);
    case 'bomber': return mp([
      { geo: GEO.capsule, color: 0xf3e6c8, pos: [0, 0.42, 0], scale: [0.5, 0.42, 0.5] },
      { geo: GEO.cyl12, color: 0xf7dfb8, pos: [0, 0.8, 0], scale: [1.02, 0.08, 1.02] },
      { geo: GEO.ball2, color: 0xe8423a, pos: [0, 0.92, 0], scale: [1.14, 0.72, 1.14] },
      { geo: GEO.ball1, color: 0xfff4e0, pos: [0.3, 1.1, 0.3], scale: [0.2, 0.1, 0.2] },
      { geo: GEO.ball1, color: 0xfff4e0, pos: [-0.36, 1.04, 0.1], scale: [0.17, 0.09, 0.17] },
      { geo: GEO.ball1, color: 0xfff4e0, pos: [0.05, 1.24, -0.28], scale: [0.22, 0.1, 0.22] },
      { geo: GEO.ball1, color: 0xfff4e0, pos: [-0.18, 1.02, -0.4], scale: [0.15, 0.08, 0.15] },
      { geo: GEO.ball1, color: 0xfff4e0, pos: [0.38, 1.0, -0.22], scale: [0.14, 0.08, 0.14] },
      { geo: GEO.cyl12, color: 0x4a3426, pos: [0, 1.38, 0], scale: [0.06, 0.24, 0.06], rot: [0.3, 0, 0], rig: enemyRig('tail', [0, 1.26, 0]) },
      ...eyesAt(0.52, 0.24, 0.11, 0.14),
      { geo: GEO.ball1, color: 0x6a2a1a, pos: [0, 0.32, 0.25], scale: [0.14, 0.07, 0.04] },
    ]);
    case 'bigSlime': return mp([
      { geo: GEO.ball2, color: 0x4a9cf0, pos: [0, 0.9, 0], scale: [2.2, 1.75, 2.2] },
      { geo: GEO.ball1, color: 0x3a82d6, pos: [0, 0.32, 0], scale: [2.32, 0.64, 2.32] },
      { geo: GEO.ball1, color: 0xc4e6ff, pos: [0.45, 1.45, 0.4], scale: [0.62, 0.32, 0.5] },
      { geo: GEO.ball1, color: 0x7cc0ff, pos: [-0.7, 1.2, -0.3], scale: [0.36, 0.3, 0.36] },
      { geo: GEO.ball1, color: 0x7cc0ff, pos: [0.6, 0.7, -0.62], scale: [0.3, 0.26, 0.3] },
      ...eyesAt(1.08, 0.95, 0.36, 0.36),
      { geo: GEO.ball1, color: 0x163a72, pos: [0, 0.66, 1.04], scale: [0.4, 0.13, 0.06] },
    ]);
    case 'boar': return mp([
      { geo: GEO.ball2, color: 0x7a4e30, pos: [0, 0.78, -0.12], scale: [1.12, 0.98, 1.6] },
      { geo: GEO.ball1, color: 0x4a2e1c, pos: [0, 1.2, -0.22], scale: [0.26, 0.38, 1.25] },
      ...tag(enemyRig('head', [0, 0.85, 0.4]), [
        { geo: GEO.ball2, color: 0x8a5a38, pos: [0, 0.8, 0.66], scale: [0.8, 0.72, 0.72] },
        { geo: GEO.cyl12, color: 0xd99a86, pos: [0, 0.68, 1.06], scale: [0.38, 0.16, 0.3], rot: [Math.PI / 2, 0, 0] },
        { geo: GEO.ball1, color: 0x5a2a20, pos: [-0.08, 0.68, 1.14], scale: [0.07, 0.09, 0.03] },
        { geo: GEO.ball1, color: 0x5a2a20, pos: [0.08, 0.68, 1.14], scale: [0.07, 0.09, 0.03] },
        { geo: GEO.cone12, color: 0xfff6e0, pos: [-0.24, 0.66, 1.0], scale: [0.09, 0.32, 0.09], rot: [0.45, 0, 0.45] },
        { geo: GEO.cone12, color: 0xfff6e0, pos: [0.24, 0.66, 1.0], scale: [0.09, 0.32, 0.09], rot: [0.45, 0, -0.45] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [-0.2, 0.92, 0.98], scale: [0.1, 0.11, 0.05] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [0.2, 0.92, 0.98], scale: [0.1, 0.11, 0.05] },
        { geo: GEO.box, color: 0x2e1c12, pos: [-0.2, 1.03, 0.96], scale: [0.22, 0.05, 0.05], rot: [0, 0, -0.4] },
        { geo: GEO.box, color: 0x2e1c12, pos: [0.2, 1.03, 0.96], scale: [0.22, 0.05, 0.05], rot: [0, 0, 0.4] },
      ]),
      { geo: GEO.cone12, color: 0x5a3820, pos: [-0.32, 1.14, 0.56], scale: [0.2, 0.3, 0.1], rot: [0, 0, 0.45], rig: enemyRig('ear', [-0.26, 1.02, 0.56]) },
      { geo: GEO.cone12, color: 0x5a3820, pos: [0.32, 1.14, 0.56], scale: [0.2, 0.3, 0.1], rot: [0, 0, -0.45], rig: enemyRig('ear', [0.26, 1.02, 0.56]) },
      // Beine im Kreuzgang: vorn links mit hinten rechts
      { geo: GEO.capsule, color: 0x4a3020, pos: [-0.34, 0.24, 0.36], scale: [0.2, 0.2, 0.2], rig: enemyRig('leg', [-0.34, 0.45, 0.36], 0.5) },
      { geo: GEO.capsule, color: 0x4a3020, pos: [0.34, 0.24, 0.36], scale: [0.2, 0.2, 0.2], rig: enemyRig('leg', [0.34, 0.45, 0.36]) },
      { geo: GEO.capsule, color: 0x4a3020, pos: [-0.34, 0.24, -0.62], scale: [0.2, 0.2, 0.2], rig: enemyRig('leg', [-0.34, 0.45, -0.62]) },
      { geo: GEO.capsule, color: 0x4a3020, pos: [0.34, 0.24, -0.62], scale: [0.2, 0.2, 0.2], rig: enemyRig('leg', [0.34, 0.45, -0.62], 0.5) },
      { geo: GEO.cone12, color: 0x4a2e1c, pos: [0, 0.9, -0.95], scale: [0.08, 0.3, 0.08], rot: [-2.2, 0, 0], rig: enemyRig('tail', [0, 0.95, -0.82]) },
    ]);
    case 'frost': return mp([
      { geo: GEO.cone12, color: 0x4f97d8, pos: [0, 0.5, 0], scale: [0.88, 1.0, 0.88] },
      { geo: GEO.ball1, color: 0xe8fbff, pos: [0, 0.08, 0], scale: [0.92, 0.18, 0.92] },
      ...tag(enemyRig('head', [0, 0.9, 0]), [
        { geo: GEO.ball2, color: 0xcff2ff, pos: [0, 1.16, 0], scale: [0.74, 0.7, 0.72] },
        { geo: GEO.oct, color: 0x9fe6ff, pos: [0, 1.64, -0.02], scale: [0.24, 0.55, 0.24], flat: true },
        { geo: GEO.oct, color: 0x9fe6ff, pos: [-0.24, 1.52, 0], scale: [0.17, 0.38, 0.17], rot: [0, 0, 0.55], flat: true },
        { geo: GEO.oct, color: 0x9fe6ff, pos: [0.24, 1.52, 0], scale: [0.17, 0.38, 0.17], rot: [0, 0, -0.55], flat: true },
        ...eyesAt(1.2, 0.3, 0.13, 0.15),
      ]),
      { geo: GEO.cone12, color: 0xffffff, pos: [0, 0.86, 0.24], scale: [0.4, 0.42, 0.2], rot: [Math.PI, 0, 0] },
      { geo: GEO.capsule, color: 0x4f97d8, pos: [0.38, 0.86, 0.16], scale: [0.14, 0.24, 0.14], rot: [0.9, 0, -0.35], rig: enemyRig('arm', [0.3, 1.0, 0.04]) },
      { geo: GEO.capsule, color: 0x4f97d8, pos: [-0.38, 0.86, 0.06], scale: [0.14, 0.24, 0.14], rot: [0.4, 0, 0.35], rig: enemyRig('arm', [-0.3, 1.0, 0.0], 0.5) },
      { geo: GEO.oct, color: 0xf2fdff, pos: [0.44, 0.98, 0.46], scale: [0.22, 0.34, 0.22], flat: true, rig: enemyRig('arm', [0.3, 1.0, 0.04]) },
    ]);
    case 'shaman': return mp([
      { geo: GEO.cone12, color: 0x7a5a3a, pos: [0, 0.48, 0], scale: [0.82, 0.96, 0.82] },
      { geo: GEO.ball1, color: 0xe9e4d4, pos: [0, 0.9, 0.24], scale: [0.3, 0.26, 0.12] },
      { geo: GEO.ball2, color: 0x7cc35a, pos: [0, 1.12, 0.02], scale: [0.72, 0.64, 0.68] },
      { geo: GEO.cone12, color: 0x6fb44f, pos: [-0.47, 1.16, 0], scale: [0.18, 0.52, 0.12], rot: [0, 0, 1.25], rig: enemyRig('ear', [-0.3, 1.16, 0]) },
      { geo: GEO.cone12, color: 0x6fb44f, pos: [0.47, 1.16, 0], scale: [0.18, 0.52, 0.12], rot: [0, 0, -1.25], rig: enemyRig('ear', [0.3, 1.16, 0]) },
      { geo: GEO.ball1, color: 0x8fd46a, pos: [0, 1.04, 0.36], scale: [0.15, 0.2, 0.15] },
      ...eyesAt(1.2, 0.28, 0.14, 0.13),
      ...tag(enemyRig('ear', [0, 1.42, -0.05], 0.25), [
        { geo: GEO.cyl12, color: 0x8b5a2b, pos: [0, 1.42, 0], scale: [0.62, 0.08, 0.6] },
        { geo: GEO.cone12, color: 0xe63946, pos: [0, 1.62, -0.12], scale: [0.11, 0.42, 0.06], rot: [-0.35, 0, 0] },
        { geo: GEO.cone12, color: 0xffd166, pos: [-0.16, 1.56, -0.1], scale: [0.1, 0.36, 0.06], rot: [-0.35, 0, 0.4] },
        { geo: GEO.cone12, color: 0x46c2ff, pos: [0.16, 1.56, -0.1], scale: [0.1, 0.36, 0.06], rot: [-0.35, 0, -0.4] },
      ]),
      ...tag(enemyRig('arm', [0.46, 1.05, 0.12], 0.5), [
        { geo: GEO.cyl12, color: 0x8b5a2b, pos: [0.46, 0.85, 0.22], scale: [0.07, 1.7, 0.07] },
        { geo: GEO.torus, color: 0x5a3b22, pos: [0.46, 1.74, 0.22], scale: [0.5, 0.5, 0.5] },
        { geo: GEO.ball1, color: 0x9dffa6, pos: [0.46, 1.74, 0.22], scale: [0.3, 0.3, 0.3] },
      ]),
    ]);
    case 'shieldBearer': return mp([
      { geo: GEO.capsule, color: 0x4a4f5e, pos: [-0.24, 0.42, -0.05], scale: [0.3, 0.46, 0.3], rig: enemyRig('leg', [-0.24, 0.82, -0.05], 0.5) },
      { geo: GEO.capsule, color: 0x4a4f5e, pos: [0.24, 0.42, -0.05], scale: [0.3, 0.46, 0.3], rig: enemyRig('leg', [0.24, 0.82, -0.05]) },
      { geo: GEO.capsule, color: 0x6a7388, pos: [0, 1.2, -0.1], scale: [0.95, 0.6, 0.66] },
      { geo: GEO.box, color: 0x8b5a2b, pos: [0, 0.95, -0.1], scale: [0.9, 0.14, 0.62] },
      ...tag(enemyRig('head', [0, 1.55, -0.08]), [
        { geo: GEO.ball2, color: 0x9aa3b5, pos: [0, 1.78, -0.08], scale: [0.62, 0.62, 0.6] },
        { geo: GEO.rbox, color: 0x22252e, pos: [0, 1.8, 0.2], scale: [0.36, 0.08, 0.08] },
        { geo: GEO.rbox, color: 0x22252e, pos: [0, 1.68, 0.21], scale: [0.08, 0.24, 0.08] },
        { geo: GEO.cone12, color: 0xe63946, pos: [0, 2.18, -0.14], scale: [0.12, 0.38, 0.32] },
      ]),
      { geo: GEO.ball1, color: 0x9aa3b5, pos: [-0.56, 1.48, -0.05], scale: [0.42, 0.3, 0.46] },
      { geo: GEO.ball1, color: 0x9aa3b5, pos: [0.56, 1.48, -0.05], scale: [0.42, 0.3, 0.46] },
      { geo: GEO.rbox, color: 0xa8743a, pos: [0.08, 1.08, 0.62], scale: [1.2, 1.7, 0.16] },
      { geo: GEO.rbox, color: 0xc9d1d9, pos: [0.08, 1.8, 0.66], scale: [1.28, 0.13, 0.14] },
      { geo: GEO.rbox, color: 0xc9d1d9, pos: [0.08, 1.08, 0.66], scale: [1.28, 0.13, 0.14] },
      { geo: GEO.rbox, color: 0xc9d1d9, pos: [0.08, 0.36, 0.66], scale: [1.28, 0.13, 0.14] },
      { geo: GEO.ball1, color: 0xf4c542, pos: [0.08, 1.44, 0.72], scale: [0.32, 0.32, 0.12] },
      ...tag(enemyRig('arm', [-0.62, 1.4, 0.15], 0.5), [
        { geo: GEO.cyl12, color: 0x8b5a2b, pos: [-0.66, 1.3, 0.25], scale: [0.07, 2.4, 0.07] },
        { geo: GEO.cone12, color: 0xdfe6ee, pos: [-0.66, 2.66, 0.25], scale: [0.16, 0.44, 0.16] },
      ]),
    ]);
    case 'spider': {
      const L = [];
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const z = 0.32 - i * 0.2;
          const hip = [sx * 0.2, 0.42, z], knee = [sx * 0.62, 0.68, z * 1.35], foot = [sx * 0.98, 0.02, z * 1.75];
          // Vierertakt: benachbarte Beine und gegenüberliegende Seiten gegenläufig
          const r = enemyRig('spider', hip, ((i + (sx > 0 ? 1 : 0)) % 2) * 0.5 + i * 0.06);
          L.push(Object.assign(limb(hip, knee, 0.08, 0x2a2233), { rig: r }), Object.assign(limb(knee, foot, 0.07, 0x3a2f48), { rig: r }));
        }
      }
      return mp([
        ...L,
        { geo: GEO.ball2, color: 0x3a2a48, pos: [0, 0.44, 0.18], scale: [0.52, 0.42, 0.52] },
        { geo: GEO.ball2, color: 0x2a1f36, pos: [0, 0.56, -0.42], scale: [0.85, 0.72, 0.95] },
        { geo: GEO.ball1, color: 0xd9363e, pos: [0, 0.9, -0.42], scale: [0.18, 0.08, 0.32] },
        { geo: GEO.ball1, color: 0x6a4a8a, pos: [0.2, 0.8, -0.2], scale: [0.12, 0.08, 0.12] },
        { geo: GEO.ball1, color: 0xff3b3b, pos: [-0.09, 0.55, 0.42], scale: [0.1, 0.1, 0.06] },
        { geo: GEO.ball1, color: 0xff3b3b, pos: [0.09, 0.55, 0.42], scale: [0.1, 0.1, 0.06] },
        { geo: GEO.ball1, color: 0xff6a5a, pos: [-0.18, 0.6, 0.38], scale: [0.06, 0.06, 0.04] },
        { geo: GEO.ball1, color: 0xff6a5a, pos: [0.18, 0.6, 0.38], scale: [0.06, 0.06, 0.04] },
        { geo: GEO.cone12, color: 0xf4f0e2, pos: [-0.08, 0.3, 0.4], scale: [0.06, 0.16, 0.06], rot: [Math.PI, 0, 0], rig: enemyRig('ear', [-0.08, 0.38, 0.4]) },
        { geo: GEO.cone12, color: 0xf4f0e2, pos: [0.08, 0.3, 0.4], scale: [0.06, 0.16, 0.06], rot: [Math.PI, 0, 0], rig: enemyRig('ear', [0.08, 0.38, 0.4]) },
      ]);
    }
    case 'kobold': return mp([
      { geo: GEO.capsule, color: 0x5a3a90, pos: [-0.12, 0.17, 0], scale: [0.13, 0.15, 0.13], rig: enemyRig('leg', [-0.12, 0.32, 0], 0.5) },
      { geo: GEO.capsule, color: 0x5a3a90, pos: [0.12, 0.17, 0], scale: [0.13, 0.15, 0.13], rig: enemyRig('leg', [0.12, 0.32, 0]) },
      { geo: GEO.capsule, color: 0x7a4fc0, pos: [0, 0.5, 0], scale: [0.36, 0.28, 0.3] },
      ...tag(enemyRig('head', [0, 0.72, 0]), [
        { geo: GEO.ball2, color: 0x9b6ae0, pos: [0, 0.96, 0.02], scale: [0.62, 0.56, 0.56] },
        { geo: GEO.cone12, color: 0xffd166, pos: [-0.15, 1.24, -0.02], scale: [0.08, 0.24, 0.08], rot: [0, 0, 0.35] },
        { geo: GEO.cone12, color: 0xffd166, pos: [0.15, 1.24, -0.02], scale: [0.08, 0.24, 0.08], rot: [0, 0, -0.35] },
        { geo: GEO.ball1, color: 0xffe14a, pos: [-0.12, 1.0, 0.27], scale: [0.14, 0.1, 0.06] },
        { geo: GEO.ball1, color: 0xffe14a, pos: [0.12, 1.0, 0.27], scale: [0.14, 0.1, 0.06] },
        { geo: GEO.box, color: 0x1a1220, pos: [-0.12, 1.0, 0.3], scale: [0.03, 0.08, 0.02] },
        { geo: GEO.box, color: 0x1a1220, pos: [0.12, 1.0, 0.3], scale: [0.03, 0.08, 0.02] },
        { geo: GEO.box, color: 0xffffff, pos: [0, 0.82, 0.27], scale: [0.22, 0.04, 0.03] },
      ]),
      { geo: GEO.cone12, color: 0x9b6ae0, pos: [-0.38, 1.02, 0], scale: [0.13, 0.42, 0.08], rot: [0, 0, 1.2], rig: enemyRig('ear', [-0.24, 1.0, 0]) },
      { geo: GEO.cone12, color: 0x9b6ae0, pos: [0.38, 1.02, 0], scale: [0.13, 0.42, 0.08], rot: [0, 0, -1.2], rig: enemyRig('ear', [0.24, 1.0, 0]) },
      { geo: GEO.capsule, color: 0x7a4fc0, pos: [0, 0.38, -0.32], scale: [0.05, 0.22, 0.05], rot: [1.1, 0, 0], rig: enemyRig('tail', [0, 0.42, -0.18]) },
      { geo: GEO.cone12, color: 0xd9363e, pos: [0, 0.55, -0.55], scale: [0.12, 0.16, 0.05], rot: [-0.5, 0, 0], rig: enemyRig('tail', [0, 0.42, -0.18]) },
      ...tag(enemyRig('arm', [0.26, 0.62, 0.05]), [
        { geo: GEO.box, color: 0xdfe6ee, pos: [0.32, 0.5, 0.28], scale: [0.04, 0.04, 0.42] },
        { geo: GEO.box, color: 0x6a4428, pos: [0.32, 0.5, 0.04], scale: [0.06, 0.06, 0.14] },
      ]),
    ]);
    case 'treasure': {
      const skin = 0x86cc4e, dark = 0x5f9a38, red = 0xc7352f, gold = 0xffcf33, coin = (x, y, z, a, b, s = 0.24) => ({ geo: GEO.cyl12, color: gold, pos: [x, y, z], scale: [s, 0.05, s], rot: [a, 0, b] });
      return mp([
        // Beine mit spitzen Schuhen
        ...[-1, 1].flatMap((k) => tag(enemyRig('leg', [k * 0.15, 0.42, 0.02], k < 0 ? 0.5 : 0), [
          { geo: GEO.capsule, color: 0x3d5f8f, pos: [k * 0.15, 0.26, 0.02], scale: [0.17, 0.17, 0.17] },
          { geo: GEO.ball1, color: 0x6a3d22, pos: [k * 0.15, 0.08, 0.1], scale: [0.2, 0.16, 0.38] },
          { geo: GEO.cone12, color: 0x6a3d22, pos: [k * 0.15, 0.13, 0.31], scale: [0.1, 0.18, 0.1], rot: [0.7, 0, 0] },
        ])),
        // rotes Wams mit Goldgürtel
        { geo: GEO.capsule, color: red, pos: [0, 0.64, 0.02], scale: [0.48, 0.26, 0.4] },
        { geo: GEO.cyl12, color: 0x4a2a18, pos: [0, 0.48, 0.02], scale: [0.5, 0.08, 0.43] },
        { geo: GEO.box, color: gold, pos: [0, 0.48, 0.24], scale: [0.14, 0.12, 0.04] },
        // Kopf: große Nase, breites Grinsen, Zipfelmütze mit Goldglocke
        ...tag(enemyRig('head', [0, 0.88, 0.04]), [
          { geo: GEO.ball2, color: skin, pos: [0, 1.16, 0.1], scale: [0.74, 0.62, 0.62] },
          { geo: GEO.ball1, color: 0x9fe065, pos: [0, 1.1, 0.46], scale: [0.18, 0.16, 0.24] },
          ...eyesAt(1.25, 0.37, 0.16, 0.19),
          { geo: GEO.box, color: dark, pos: [-0.17, 1.38, 0.38], scale: [0.2, 0.05, 0.05], rot: [0, 0, -0.35] },
          { geo: GEO.box, color: dark, pos: [0.17, 1.38, 0.38], scale: [0.2, 0.05, 0.05], rot: [0, 0, 0.35] },
          { geo: GEO.box, color: 0x3a1a14, pos: [0, 0.965, 0.385], scale: [0.36, 0.1, 0.05] },
          { geo: GEO.box, color: 0xffffff, pos: [0, 0.985, 0.4], scale: [0.32, 0.05, 0.05] },
          { geo: GEO.box, color: gold, pos: [0.09, 0.985, 0.415], scale: [0.06, 0.055, 0.04] },
          { geo: GEO.torus, color: 0xf4ead2, pos: [0, 1.4, 0.04], scale: [0.62, 0.6, 0.5], rot: [Math.PI / 2 - 0.12, 0, 0] },
          { geo: GEO.cone, color: red, pos: [0, 1.62, 0.0], scale: [0.56, 0.5, 0.54], rot: [-0.12, 0, 0] },
          { geo: GEO.cone12, color: 0xa82a26, pos: [0.13, 1.88, -0.03], scale: [0.2, 0.34, 0.2], rot: [0, 0, -1.0] },
          { geo: GEO.ball1, color: gold, pos: [0.31, 1.86, -0.03], scale: [0.15, 0.15, 0.15] },
        ]),
        ...[-1, 1].map((k) => ({ geo: GEO.cone12, color: skin, pos: [k * 0.52, 1.24, 0.06], scale: [0.18, 0.5, 0.1], rot: [0, 0, k * -1.2], rig: enemyRig('ear', [k * 0.32, 1.18, 0.06]) })),
        // ein Arm hält den Sack fest, der andere rudert
        { geo: GEO.capsule, color: red, pos: [-0.3, 0.86, 0.02], scale: [0.15, 0.15, 0.15], rot: [0, 0, 0.7] },
        { geo: GEO.capsule, color: skin, pos: [-0.33, 1.0, -0.14], scale: [0.12, 0.17, 0.12], rot: [-0.9, 0, 0.1] },
        ...tag(enemyRig('arm', [0.26, 0.84, 0.02]), [
          { geo: GEO.capsule, color: red, pos: [0.33, 0.72, 0.05], scale: [0.15, 0.15, 0.15], rot: [-0.3, 0, 0.5] },
          { geo: GEO.capsule, color: skin, pos: [0.38, 0.56, 0.16], scale: [0.12, 0.16, 0.12], rot: [-0.7, 0, 0.1] },
          { geo: GEO.ball1, color: skin, pos: [0.39, 0.46, 0.27], scale: [0.17, 0.17, 0.17] },
        ]),
        // praller Goldsack, schaukelt beim Laufen
        ...tag(enemyRig('ear', [0, 0.7, -0.24]), [
          { geo: GEO.ball2, color: 0xc99a5e, pos: [0, 0.9, -0.62], scale: [1.08, 1.0, 0.92] },
          { geo: GEO.ball1, color: 0xb18249, pos: [0, 0.62, -0.6], scale: [0.98, 0.6, 0.84] },
          { geo: GEO.box, color: 0x8f6536, pos: [0.3, 0.72, -1.0], scale: [0.2, 0.2, 0.05], rot: [0.15, -0.55, 0.2] },
          { geo: GEO.torus, color: 0x7a4a26, pos: [0, 1.33, -0.52], scale: [0.5, 0.5, 0.7], rot: [Math.PI / 2 + 0.15, 0, 0] },
          { geo: GEO.cone, color: 0xd6aa70, pos: [0, 1.46, -0.5], scale: [0.66, 0.34, 0.6], rot: [Math.PI + 0.15, 0, 0] },
          { geo: GEO.ball1, color: gold, pos: [0, 1.6, -0.5], scale: [0.5, 0.2, 0.46] },
          coin(0.14, 1.72, -0.42, 0.9, 0.3), coin(-0.15, 1.71, -0.52, -0.3, 0.9), coin(0.05, 1.74, -0.62, -0.9, -0.2),
          coin(0, 0.98, -1.09, Math.PI / 2 - 0.1, 0, 0.4), { geo: GEO.box, color: 0xd99a14, pos: [0, 0.98, -1.12], scale: [0.07, 0.2, 0.04], rot: [-0.1, 0, 0] },
        ]),
      ]);
    }
    case 'hedgehog': {
      const Sp = [];
      for (let i = 0; i < 22; i++) {
        const az = i * 2.39996, el = 0.2 + (i / 22) * 1.25;
        const d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
        if (d[2] > 0.4) continue;
        const c = [d[0] * 0.58, 0.5 + d[1] * 0.45, -0.05 + d[2] * 0.62];
        Sp.push({ geo: GEO.cone12, color: i % 3 ? 0xe8d29a : 0xb08a5a, pos: [c[0] + d[0] * 0.18, c[1] + d[1] * 0.18, c[2] + d[2] * 0.18], scale: [0.14, 0.46, 0.14], dir: d });
      }
      return mp([
        { geo: GEO.ball2, color: 0x7a5a3a, pos: [0, 0.5, -0.05], scale: [1.2, 0.95, 1.3] },
        ...Sp,
        ...tag(enemyRig('head', [0, 0.45, 0.35]), [
          { geo: GEO.ball1, color: 0xc9a07a, pos: [0, 0.42, 0.58], scale: [0.42, 0.34, 0.42] },
          { geo: GEO.ball1, color: 0x1a1a22, pos: [0, 0.45, 0.8], scale: [0.13, 0.11, 0.08] },
          { geo: GEO.ball1, color: 0x1a1a22, pos: [-0.17, 0.6, 0.52], scale: [0.09, 0.11, 0.05] },
          { geo: GEO.ball1, color: 0x1a1a22, pos: [0.17, 0.6, 0.52], scale: [0.09, 0.11, 0.05] },
        ]),
        { geo: GEO.ball1, color: 0x5a3a22, pos: [-0.3, 0.08, 0.3], scale: [0.2, 0.14, 0.24], rig: enemyRig('leg', [-0.3, 0.26, 0.3], 0.5) },
        { geo: GEO.ball1, color: 0x5a3a22, pos: [0.3, 0.08, 0.3], scale: [0.2, 0.14, 0.24], rig: enemyRig('leg', [0.3, 0.26, 0.3]) },
        { geo: GEO.ball1, color: 0x5a3a22, pos: [-0.3, 0.08, -0.35], scale: [0.2, 0.14, 0.24], rig: enemyRig('leg', [-0.3, 0.26, -0.35]) },
        { geo: GEO.ball1, color: 0x5a3a22, pos: [0.3, 0.08, -0.35], scale: [0.2, 0.14, 0.24], rig: enemyRig('leg', [0.3, 0.26, -0.35], 0.5) },
      ]);
    }
    case 'lavaSlime': return mp([
      { geo: GEO.ball2, color: 0x3a2622, pos: [0, 0.62, 0], scale: [1.6, 1.22, 1.6] },
      { geo: GEO.ball1, color: 0x2a1a18, pos: [0, 0.22, 0], scale: [1.68, 0.45, 1.68] },
      { geo: GEO.ball1, color: 0xffa040, pos: [0, 1.12, 0], scale: [0.95, 0.3, 0.95] },
      { geo: GEO.ball1, color: 0xff6a1a, pos: [0.55, 0.85, 0.35], scale: [0.36, 0.12, 0.3], rot: [0.4, 0, -0.6] },
      { geo: GEO.ball1, color: 0xff6a1a, pos: [-0.6, 0.6, -0.25], scale: [0.3, 0.12, 0.42], rot: [0, 0, 0.9] },
      { geo: GEO.ball1, color: 0xff6a1a, pos: [0.2, 0.55, -0.7], scale: [0.4, 0.14, 0.2], rot: [-0.8, 0, 0] },
      { geo: GEO.ball1, color: 0xffd36a, pos: [-0.18, 0.78, 0.68], scale: [0.2, 0.22, 0.08] },
      { geo: GEO.ball1, color: 0xffd36a, pos: [0.18, 0.78, 0.68], scale: [0.2, 0.22, 0.08] },
      { geo: GEO.ball1, color: 0x1a0a08, pos: [-0.18, 0.76, 0.72], scale: [0.1, 0.12, 0.05] },
      { geo: GEO.ball1, color: 0x1a0a08, pos: [0.18, 0.76, 0.72], scale: [0.1, 0.12, 0.05] },
      { geo: GEO.ball1, color: 0xff8a2a, pos: [0, 0.5, 0.76], scale: [0.3, 0.08, 0.05] },
    ]);
    case 'troll': return mp([
      { geo: GEO.capsule, color: 0x5a6a4a, pos: [-0.38, 0.52, 0], scale: [0.44, 0.5, 0.44], rig: enemyRig('leg', [-0.38, 1.0, 0], 0.5) },
      { geo: GEO.capsule, color: 0x5a6a4a, pos: [0.38, 0.52, 0], scale: [0.44, 0.5, 0.44], rig: enemyRig('leg', [0.38, 1.0, 0]) },
      { geo: GEO.ball2, color: 0x7a8a5a, pos: [0, 1.65, 0], scale: [1.75, 1.6, 1.3] },
      { geo: GEO.ball2, color: 0x9aa878, pos: [0, 1.5, 0.36], scale: [1.1, 1.1, 0.7] },
      { geo: GEO.rbox, color: 0x7a4f2a, pos: [0, 1.0, 0], scale: [1.25, 0.36, 1.0] },
      ...tag(enemyRig('head', [0, 2.3, 0.15]), [
        { geo: GEO.ball2, color: 0x7a8a5a, pos: [0, 2.6, 0.28], scale: [0.78, 0.68, 0.72] },
        { geo: GEO.ball1, color: 0x8a9a6a, pos: [0, 2.55, 0.66], scale: [0.26, 0.32, 0.26] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [-0.17, 2.72, 0.58], scale: [0.1, 0.09, 0.05] },
        { geo: GEO.ball1, color: 0x1a1a22, pos: [0.17, 2.72, 0.58], scale: [0.1, 0.09, 0.05] },
        { geo: GEO.box, color: 0x3a4a2a, pos: [-0.17, 2.82, 0.56], scale: [0.22, 0.06, 0.05], rot: [0, 0, -0.35] },
        { geo: GEO.box, color: 0x3a4a2a, pos: [0.17, 2.82, 0.56], scale: [0.22, 0.06, 0.05], rot: [0, 0, 0.35] },
        { geo: GEO.cone12, color: 0xf4f0e2, pos: [-0.15, 2.36, 0.58], scale: [0.07, 0.18, 0.07] },
        { geo: GEO.cone12, color: 0xf4f0e2, pos: [0.15, 2.36, 0.58], scale: [0.07, 0.18, 0.07] },
        { geo: GEO.cone12, color: 0x7a8a5a, pos: [-0.42, 2.65, 0.2], scale: [0.16, 0.32, 0.1], rot: [0, 0, 1.1] },
        { geo: GEO.cone12, color: 0x7a8a5a, pos: [0.42, 2.65, 0.2], scale: [0.16, 0.32, 0.1], rot: [0, 0, -1.1] },
      ]),
      ...tag(enemyRig('arm', [-0.95, 2.15, 0.1], 0.5), [
        { geo: GEO.capsule, color: 0x6a7a4a, pos: [-1.05, 1.62, 0.1], scale: [0.42, 0.72, 0.42], rot: [0, 0, -0.25] },
        { geo: GEO.ball2, color: 0x7a8a5a, pos: [-1.22, 0.86, 0.2], scale: [0.52, 0.52, 0.52] },
      ]),
      ...tag(enemyRig('arm', [0.95, 2.15, 0.1]), [
        { geo: GEO.capsule, color: 0x6a7a4a, pos: [1.05, 1.62, 0.1], scale: [0.42, 0.72, 0.42], rot: [0, 0, 0.25] },
        { geo: GEO.ball2, color: 0x7a8a5a, pos: [1.22, 0.86, 0.2], scale: [0.52, 0.52, 0.52] },
        { geo: GEO.dodeca, color: 0x8a8478, pos: [1.22, 1.22, 0.42], scale: [0.85, 0.8, 0.8], flat: true },
      ]),
    ]);
    case 'mimic': return mp([
      { geo: GEO.rbox, color: 0x8b5a2b, pos: [0, 0.42, 0], scale: [1.3, 0.8, 0.9] },
      { geo: GEO.rbox, color: 0xffcf4a, pos: [-0.5, 0.42, 0], scale: [0.12, 0.84, 0.94] },
      { geo: GEO.rbox, color: 0xffcf4a, pos: [0.5, 0.42, 0], scale: [0.12, 0.84, 0.94] },
      { geo: GEO.ball1, color: 0x5a0a1a, pos: [0, 0.82, 0.05], scale: [1.1, 0.12, 0.7] },
      { geo: GEO.ball1, color: 0xff7aa8, pos: [0, 0.86, 0.32], scale: [0.45, 0.12, 0.4], rig: enemyRig('tail', [0, 0.86, 0.1]) },
      ...[-0.42, -0.21, 0, 0.21, 0.42].map((x) => ({ geo: GEO.cone12, color: 0xfff6e0, pos: [x, 0.92, 0.38], scale: [0.1, 0.2, 0.1] })),
      { geo: GEO.rbox, color: 0xffcf4a, pos: [0, 0.55, 0.46], scale: [0.2, 0.22, 0.06] },
      // Deckel mit Oberzähnen und Augen: klappt am hinteren Scharnier auf
      ...tag(enemyRig('lid', [0, 0.84, -0.42]), [
        { geo: GEO.rbox, color: 0x9b6a35, pos: [0, 1.0, -0.22], scale: [1.32, 0.34, 0.92], rot: [-0.55, 0, 0] },
        { geo: GEO.rbox, color: 0xffcf4a, pos: [-0.5, 1.0, -0.22], scale: [0.12, 0.38, 0.96], rot: [-0.55, 0, 0] },
        { geo: GEO.rbox, color: 0xffcf4a, pos: [0.5, 1.0, -0.22], scale: [0.12, 0.38, 0.96], rot: [-0.55, 0, 0] },
        ...[-0.32, -0.1, 0.12, 0.34].map((x) => ({ geo: GEO.cone12, color: 0xfff6e0, pos: [x, 1.08, 0.22], scale: [0.09, 0.2, 0.09], rot: [Math.PI - 0.55, 0, 0] })),
        { geo: GEO.ball1, color: 0xffffff, pos: [-0.26, 1.28, 0.06], scale: [0.2, 0.22, 0.12] },
        { geo: GEO.ball1, color: 0xffffff, pos: [0.26, 1.28, 0.06], scale: [0.2, 0.22, 0.12] },
        { geo: GEO.ball1, color: 0x15151f, pos: [-0.26, 1.27, 0.12], scale: [0.1, 0.13, 0.08] },
        { geo: GEO.ball1, color: 0x15151f, pos: [0.26, 1.27, 0.12], scale: [0.1, 0.13, 0.08] },
      ]),
    ]);
  }
  return null;
}

// ---------- Bosse ----------
// Aufbau: root (Position, Blickrichtung) -> rig (Wippen, Stauchen, Kippen, Fallen) -> Teile.
// Beine, Arme und Kopf sind eigene Gruppen mit Drehpunkt am Gelenk (siehe renderBosses).
// Lose Teile der Bosse: [Teil, freies Ende, Feder] – schwer und träge beim Golem, wippend bei Krone und Hut
const BOSS_ARM = { k: 85, luft: 0.5, reib: 6, fall: 0, max: [0.42] };
const BOSS_SCHWUNG = {
  slimeKing: [['rig', [0, 3.4, 0], { k: 95, luft: 1.1, reib: 5, fall: 0, max: [0.24] }], ['crown', [0, 1.6, 0], { k: 130, luft: 0.8, reib: 5, fall: 0, max: [0.3], heben: 0.7 }]],
  golemLord: [['armL', [0, -2.8, 0], BOSS_ARM], ['armR', [0, -2.8, 0], BOSS_ARM], ['head', [0, 1.2, 0], { k: 190, luft: 0.4, reib: 9, fall: 0, max: [0.2] }]],
  witch: [['hem', [0, -1.2, 0], { k: 40, luft: 1.4, reib: 3, fall: 4, flattern: 0.6, max: [0.42] }], ['armL', [0, -1.1, 0.2], BOSS_ARM], ['armR', [0, -1.1, 0.2], BOSS_ARM],
    ['zopfL', [0, -0.9, 0], { k: 40, luft: 1.2, reib: 2.5, fall: 6, max: [0.6] }], ['zopfR', [0, -0.9, 0], { k: 40, luft: 1.2, reib: 2.5, fall: 6, max: [0.6] }],
    ['hat', [0, 1.8, 0], { k: 170, luft: 0.6, reib: 7, fall: 0, max: [0.16] }], ['tip', [0, 0.75, -0.5], { k: 75, luft: 1.2, reib: 3.4, fall: 0, max: [0.7] }]],
  finalBoss: [['armL', [0, -2.6, 0], BOSS_ARM], ['armR', [0, -2.6, 0], BOSS_ARM], ['club', [0, 0, 3.4], { k: 150, luft: 0.3, reib: 7, fall: 0, max: [0.25] }],
    ['head', [0, 1.4, 0], { k: 210, luft: 0.4, reib: 9, fall: 0, max: [0.16] }], ['crown', [0, 1, 0], { k: 160, luft: 0.6, reib: 6, fall: 0, max: [0.2], heben: 0.35 }]],
};
function buildBossModel(model) {
  const root = new THREE.Group(), g = new THREE.Group();
  root.add(g);
  const parts = { rig: g };
  const M = (color, o = {}) => mat(Object.assign({ color, rim: 0.25, rand: 1 }, o));
  if (model === 'slimeKing') {
    parts.body = part(g, GEO.ball3, M(0x4fc63e, { rough: 0.3, art: 'gelee' }), 4.6, 3.6, 4.6, 0, 1.75, 0);
    part(g, GEO.ball3, M(0x3fa832, { rough: 0.4, art: 'gelee' }), 4.9, 1.0, 4.9, 0, 0.45, 0);
    part(g, GEO.ball2, M(0xb6ff9a, { rough: 0.2, art: 'gelee' }), 1.4, 0.8, 1.2, 0.9, 3.0, 0.8);
    const eyes = addEyes(g, 2.3, 2.05, 0.75, 0.75);
    parts.eyes = eyes;
    part(g, GEO.ball2, M(0x1f5a1a), 1.2, 0.35, 0.2, 0, 1.45, 2.1);
    const crown = new THREE.Group(); crown.position.set(0, 3.55, 0); g.add(crown);
    parts.crown = crown;
    const gold = M(0xffcf4a, { metal: 0.55, rough: 0.3, emissive: 0x4a3000, art: 'gold' });
    part(crown, GEO.cyl12, gold, 1.9, 0.5, 1.9, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      part(crown, GEO.cone12, gold, 0.4, 0.75, 0.4, Math.cos(a) * 0.85, 0.55, Math.sin(a) * 0.85);
      part(crown, GEO.ball2, M(i % 2 ? 0xff3b6b : 0x46c2ff, { rough: 0.1, emissive: i % 2 ? 0x600020 : 0x003060, art: 'juwel' }), 0.18, 0.18, 0.18, Math.cos(a) * 0.95, 0.05, Math.sin(a) * 0.95);
    }
  } else if (model === 'golemLord') {
    const stone = M(0x6f737c, { flat: true, rough: 0.95, art: 'fels' }), stone2 = M(0x8a8e97, { flat: true, rough: 0.95, art: 'fels' }), moss = M(0x5e9c46, { rough: 1, art: 'moos' });
    const glow = new THREE.MeshStandardMaterial({ color: 0xffb13a, emissive: 0xff7a00, emissiveIntensity: 2.2 });
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-0.85, 1.9, 0); legR.position.set(0.85, 1.9, 0);
    part(legL, GEO.dodeca, stone, 1.3, 2.0, 1.4, 0, -0.95, 0);
    part(legR, GEO.dodeca, stone, 1.3, 2.0, 1.4, 0, -0.95, 0);
    g.add(legL, legR);
    parts.body = part(g, GEO.dodeca, stone2, 3.4, 2.8, 2.3, 0, 3.0, 0);
    part(g, GEO.ball2, moss, 2.9, 0.5, 1.9, 0, 4.25, -0.1);
    const head = new THREE.Group(); head.position.set(0, 4.3, 0.2); g.add(head);
    part(head, GEO.dodeca, stone2, 1.5, 1.2, 1.3, 0, 0.55, 0.15);
    part(head, GEO.ball2, glow, 0.32, 0.2, 0.1, -0.3, 0.6, 0.75);
    part(head, GEO.ball2, glow, 0.32, 0.2, 0.1, 0.3, 0.6, 0.75);
    part(g, GEO.box, glow, 0.14, 1.1, 0.06, 0.1, 3.1, 1.15, 0, 0, 0.3);
    part(g, GEO.box, glow, 0.1, 0.7, 0.06, -0.5, 2.7, 1.1, 0, 0, -0.5);
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-2.1, 3.8, 0); armR.position.set(2.1, 3.8, 0);
    for (const A of [armL, armR]) {
      part(A, GEO.dodeca, stone, 1.1, 2.9, 1.2, 0, -1.2, 0);
      part(A, GEO.dodeca, stone2, 1.5, 1.2, 1.5, 0, -2.8, 0.1);
    }
    g.add(armL, armR);
    parts.glowPts = [[-0.3, 0.6, 0.8], [0.3, 0.6, 0.8]]; // im Kopf
    Object.assign(parts, { armL, armR, legL, legR, head, glowAt: head });
  } else if (model === 'witch') {
    const robe = M(0x3b1f5c, { rough: 0.7, art: 'stoff' }), robe2 = M(0x5a2d8a, { rough: 0.7, art: 'stoff' }), skin = M(0x9bd46a, { rough: 0.6, art: 'haut' });
    const hatM = M(0x1e1530, { rough: 0.6, art: 'stoff' }), band = M(0xb04ad9), gold = M(0xffcf4a, { metal: 0.5, rough: 0.3, emissive: 0x4a3000, art: 'gold' });
    const hair = M(0x2a2a3a, { rough: 0.95, art: 'haar' }), wood = M(0x6a4428, { rough: 0.9, art: 'griff' });
    const eye = new THREE.MeshStandardMaterial({ color: 0xd9ff6a, emissive: 0xaaff33, emissiveIntensity: 2.4 });
    const orb = new THREE.MeshStandardMaterial({ color: 0xd9b8ff, emissive: 0xa050ff, emissiveIntensity: 2.6 });
    // Kleid: schwebt, unten ausgefranst
    parts.body = part(g, GEO.cone12, robe, 2.7, 3.1, 2.7, 0, 1.55, 0);
    const hem = new THREE.Group(); hem.position.set(0, 0.6, 0); g.add(hem);
    part(hem, GEO.cyl12, robe2, 2.75, 0.22, 2.75, 0, -0.5, 0);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      part(hem, GEO.cone12, robe2, 0.45, 0.6, 0.45, Math.sin(a) * 1.15, -0.8, Math.cos(a) * 1.15, Math.PI, 0, 0);
    }
    parts.hem = hem;
    part(g, GEO.capsule, robe, 1.15, 0.6, 0.95, 0, 2.95, 0);
    box(g, gold, 1.2, 0.14, 1.0, 0, 2.35, 0);
    const head = new THREE.Group(); head.position.set(0, 3.85, 0.05); g.add(head);
    part(head, GEO.ball3, skin, 1.3, 1.2, 1.2, 0, 0, 0);
    part(head, GEO.ball2, hair, 1.6, 1.35, 1.05, 0, -0.05, -0.3);
    const zopfL = new THREE.Group(), zopfR = new THREE.Group();
    zopfL.position.set(-0.62, -0.35, -0.05); zopfR.position.set(0.62, -0.35, -0.05); head.add(zopfL, zopfR);
    for (const Z of [zopfL, zopfR]) part(Z, GEO.capsule, hair, 0.32, 0.6, 0.3, 0, -0.4, 0);
    part(head, GEO.cone12, skin, 0.24, 0.62, 0.24, 0, -0.05, 0.78, 1.35, 0, 0);
    part(head, GEO.ball1, M(0x6a9a44), 0.1, 0.1, 0.1, 0.08, 0.02, 0.88);
    part(head, GEO.ball2, eye, 0.26, 0.18, 0.1, -0.27, 0.17, 0.56, 0, 0, 0.25);
    part(head, GEO.ball2, eye, 0.26, 0.18, 0.1, 0.27, 0.17, 0.56, 0, 0, -0.25);
    box(head, M(0x1a1220), 0.36, 0.06, 0.06, -0.27, 0.32, 0.56, 0, 0, 0.35);
    box(head, M(0x1a1220), 0.36, 0.06, 0.06, 0.27, 0.32, 0.56, 0, 0, -0.35);
    part(head, GEO.ball1, M(0x2a1430), 0.46, 0.1, 0.1, 0, -0.38, 0.54);
    // Hut
    const hat = new THREE.Group(); hat.position.set(0, 0.45, -0.05); hat.rotation.x = -0.12; head.add(hat);
    const tip = new THREE.Group(); tip.position.set(0, 1.75, -0.02); hat.add(tip);
    part(hat, GEO.cyl12, hatM, 2.7, 0.1, 2.7, 0, 0, 0);
    part(hat, GEO.cone12, hatM, 1.35, 2.0, 1.35, 0, 1.0, 0);
    part(tip, GEO.cone12, hatM, 0.5, 0.9, 0.5, 0, 0.4, -0.23, -0.7, 0, 0);
    part(hat, GEO.cyl12, band, 1.3, 0.24, 1.3, 0, 0.2, 0);
    box(hat, gold, 0.34, 0.3, 0.08, 0, 0.2, 0.64);
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-0.75, 3.25, 0); armR.position.set(0.75, 3.25, 0);
    for (const A of [armL, armR]) {
      part(A, GEO.capsule, robe2, 0.42, 0.55, 0.42, 0, -0.5, 0.1);
      part(A, GEO.ball2, skin, 0.36, 0.36, 0.36, 0, -1.05, 0.18);
    }
    const staff = new THREE.Group(); staff.position.set(0, -1.05, 0.2); armR.add(staff);
    part(staff, GEO.cyl12, wood, 0.14, 3.8, 0.14, 0, 0.3, 0);
    part(staff, GEO.ball2, orb, 0.6, 0.6, 0.6, 0, 2.45, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      part(staff, GEO.cone12, gold, 0.1, 0.5, 0.1, Math.sin(a) * 0.3, 2.3, Math.cos(a) * 0.3, Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
    }
    g.add(armL, armR);
    parts.glowPts = [[-0.27, 0.17, 0.6], [0.27, 0.17, 0.6]]; // im Kopf
    parts.orbPt = [0.75, 3.6, 0.4];
    Object.assign(parts, { armL, armR, head, staff, hat, tip, zopfL, zopfR, glowAt: head });
  } else if (model === 'finalBoss') {
    const skin = M(0x8e3b8f, { rough: 0.55, art: 'haut' }), skin2 = M(0xa94ca8, { rough: 0.55, art: 'haut' }), belly = M(0xe6a3c9, { rough: 0.6, art: 'haut' }), dark = M(0x2a1a2e, { art: 'leder' });
    const horn = M(0xf6efd8, { rough: 0.4, art: 'knochen' }), gold = M(0xffcf4a, { metal: 0.55, rough: 0.3, emissive: 0x4a3000, art: 'gold' });
    const eye = new THREE.MeshStandardMaterial({ color: 0xfff26b, emissive: 0xffc800, emissiveIntensity: 2.5 });
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-1.0, 1.8, 0); legR.position.set(1.0, 1.8, 0);
    part(legL, GEO.capsule, dark, 1.4, 1.1, 1.4, 0, -0.8, 0);
    part(legR, GEO.capsule, dark, 1.4, 1.1, 1.4, 0, -0.8, 0);
    g.add(legL, legR);
    parts.body = part(g, GEO.ball3, skin, 4.6, 4.2, 3.6, 0, 3.9, 0);
    part(g, GEO.ball3, belly, 3.0, 2.8, 1.2, 0, 3.6, 1.35);
    part(g, GEO.cyl12, gold, 4.2, 0.45, 3.2, 0, 2.25, 0);
    part(g, GEO.ball2, gold, 0.7, 0.7, 0.3, 0, 2.25, 1.62);
    const head = new THREE.Group(); head.position.set(0, 6.5, 0.3); g.add(head);
    part(head, GEO.ball3, skin2, 2.6, 2.1, 2.2, 0, 0, 0);
    part(head, GEO.ball2, eye, 0.5, 0.32, 0.1, -0.55, 0.25, 1.02, 0, 0, -0.2);
    part(head, GEO.ball2, eye, 0.5, 0.32, 0.1, 0.55, 0.25, 1.02, 0, 0, 0.2);
    box(head, dark, 0.7, 0.12, 0.1, -0.55, 0.5, 1.0, 0, 0, -0.35);
    box(head, dark, 0.7, 0.12, 0.1, 0.55, 0.5, 1.0, 0, 0, 0.35);
    part(head, GEO.ball2, dark, 1.4, 0.4, 0.3, 0, -0.45, 0.95);
    part(head, GEO.cone12, horn, 0.22, 0.38, 0.22, -0.4, -0.32, 1.06, Math.PI, 0, 0);
    part(head, GEO.cone12, horn, 0.22, 0.38, 0.22, 0.4, -0.32, 1.06, Math.PI, 0, 0);
    part(head, GEO.cone12, horn, 0.5, 1.5, 0.5, -1.15, 1.05, 0, 0, 0, 0.55);
    part(head, GEO.cone12, horn, 0.5, 1.5, 0.5, 1.15, 1.05, 0, 0, 0, -0.55);
    const crown = new THREE.Group(); crown.position.set(0, 1.0, 0); head.add(crown);
    part(crown, GEO.cyl12, gold, 1.6, 0.45, 1.6, 0, 0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      part(crown, GEO.cone12, gold, 0.35, 0.65, 0.35, Math.cos(a) * 0.7, 0.5, Math.sin(a) * 0.7);
    }
    const armL = new THREE.Group(), armR = new THREE.Group();
    armL.position.set(-2.5, 5.2, 0); armR.position.set(2.5, 5.2, 0);
    for (const A of [armL, armR]) {
      part(A, GEO.capsule, skin2, 1.1, 1.8, 1.1, 0, -1.2, 0);
      part(A, GEO.ball2, skin, 1.0, 1.0, 1.0, 0, -2.5, 0);
    }
    const club = new THREE.Group(); club.position.set(0, -2.6, 0.4); armR.add(club);
    part(club, GEO.cyl12, M(0x7a4f2a, { art: 'griff' }), 0.45, 3.4, 0.45, 0, 0, 1.4, Math.PI / 2, 0, 0);
    part(club, GEO.dodeca, M(0x9b6b3d, { flat: true, art: 'rinde' }), 1.9, 1.9, 2.3, 0, 0, 3.4);
    for (let i = 0; i < 6; i++) part(club, GEO.cone12, horn, 0.3, 0.6, 0.3, Math.cos(i) * 0.95, Math.sin(i) * 0.95, 3.4, Math.sin(i), 0, Math.cos(i));
    g.add(armL, armR);
    parts.glowPts = [[-0.55, 0.25, 1.05], [0.55, 0.25, 1.05]]; // im Kopf
    Object.assign(parts, { armL, armR, legL, legR, head, crown, club, glowAt: head });
  }
  const mats = new Set();
  g.traverse((o) => { if (o.material && o.material.emissive) mats.add(o.material); });
  // Grundhaltung der Gelenke merken (die Animation setzt relativ dazu)
  for (const k of ['armL', 'armR', 'legL', 'legR', 'head', 'crown', 'hem', 'staff', 'hat', 'tip', 'zopfL', 'zopfR', 'club']) {
    const o = parts[k];
    if (o) o.userData.rest = [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z];
  }
  // Nachschwingen (schwung.js), in der Reihenfolge vom Rumpf nach außen
  parts.schwung = (BOSS_SCHWUNG[model] || []).map(([k, spitze, was]) => Schwung.teil(parts[k], was, spitze));
  root.userData = { parts, mats: [...mats] };
  return root;
}

// ---------- Porträts für Menüs und HUD ----------
// Ohne Hut liegen sie als fertige Bilder bei (tools/render-helden.mjs): Der Start muss darauf nicht warten. Mit Hut
// zeichnet sie der Renderer des Spiels in einen Zwischenpuffer. Ein eigener WebGL-Kontext müsste bei jedem
// Hutwechsel alle Shader neu übersetzen und hinge über geteilte Materialien im Speicher fest.
const portraetBild = (id) => `assets/hero_${id}.webp`, hatAuf = (id) => !!(Profile.hats[id] && Profile.hats[id] !== 'none');
const Portraits = {};
for (const c of CHARACTERS) Portraits[c.id] = portraetBild(c.id);
const Portraet = {
  kit: null, bereit: false, stumm: false,
  // Kleine Bühne mit eigenem Licht. px: Kantenlänge
  buehne(px) {
    const K = this.kit, big = px * 2;
    if (K && K.px === px) return K;
    const rt = new THREE.WebGLRenderTarget(big, big, { internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace });
    rt.isXRRenderTarget = true; // wie fürs Bild auf dem Schirm: mit Tonwertkurve und sRGB statt linear
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x6a5a8a, 1.8));
    const key = new THREE.DirectionalLight(0xfff1d6, 3.2); key.position.set(2, 3, 4); scene.add(key);
    const back = new THREE.DirectionalLight(0x9fd0ff, 2.0); back.position.set(-3, 2, -3); scene.add(back);
    const raw = document.createElement('canvas'), out = document.createElement('canvas');
    raw.width = raw.height = big; out.width = out.height = px;
    return (this.kit = { px, rt, scene, cam: new THREE.PerspectiveCamera(28, 1, 0.1, 50), raw, out, clear: new THREE.Color() });
  },
  // fn mit dem Zeichenzustand der Bühne ausführen (Puffer, Tonwertkurve, durchsichtiger Grund)
  dabei(K, fn) {
    const r = W.renderer, tone = r.toneMapping, expo = r.toneMappingExposure, auto = r.autoClear, alpha = r.getClearAlpha();
    r.getClearColor(K.clear);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; r.autoClear = true;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(K.rt);
    try { return fn(r); } finally {
      r.setRenderTarget(null);
      r.toneMapping = tone; r.toneMappingExposure = expo; r.autoClear = auto;
      r.setClearColor(K.clear, alpha);
    }
  },
  held(K, id, hut) {
    const h = buildHero(id);
    attachHat(h, id, hut);
    h.rotation.y = -0.35;
    K.scene.add(h);
    const k = h.userData.kay, hat = h.userData.hat ? 1 : 0, cam = K.cam;
    if (k) {
      // KayKit: Ruhepose (erstes Bild der Idle-Animation), Ausschnitt um die Kopfmitte,
      // damit das Gesicht im runden Rahmen sitzt; hohe Kopfbedeckungen dürfen angeschnitten sein
      k.anim.t.idle = 0;
      k.anim.update(0, { speed: 0, grounded: true, vy: 0, dashing: false, dead: false, victory: false });
      h.updateMatrixWorld(true);
      const hy = k.head.getWorldPosition(new THREE.Vector3()).y + 0.45 * k.scale;
      cam.position.set(0.62, hy + 0.32 + hat * 0.1, 3.9 + hat * 0.45);
      cam.lookAt(0, hy - 0.08 + hat * 0.14, 0);
    } else {
      const hy = h.userData.head.position.y;
      cam.position.set(0.55, hy + 0.15 + hat * 0.1, 3.0 + hat * 0.35);
      cam.lookAt(0, hy - 0.12 + hat * 0.12, 0);
    }
    return h;
  },
  zeichne(id, hut, px, typ) {
    const K = this.buehne(px), big = px * 2, rc = K.raw.getContext('2d'), oc = K.out.getContext('2d');
    const img = rc.createImageData(big, big), bytes = new Uint8Array(img.data.buffer), h = this.held(K, id, hut);
    this.dabei(K, (r) => { r.render(K.scene, K.cam); r.readRenderTargetPixels(K.rt, 0, 0, big, big, bytes); });
    K.scene.remove(h);
    disposeHero(h);
    // Bildmitte leer: Auslesen klappt auf diesem Gerät nicht, dann bleibt es beim Bild ohne Hut
    if (!bytes[(big + 1) * big * 2 + 3]) { this.stumm = true; return null; }
    rc.putImageData(img, 0, 0);
    // auf halbe Größe (Kantenglättung) und umgedreht: WebGL liest von unten nach oben
    oc.setTransform(1, 0, 0, -1, 0, px);
    oc.clearRect(0, 0, px, px);
    oc.imageSmoothingEnabled = true;
    oc.drawImage(K.raw, 0, 0, px, px);
    return K.out.toDataURL(typ, 0.92);
  },
  // Bild eines Helden, wie er gerade aussieht. Mit neuem Hut wird es sofort gezeichnet
  neu(id) { Portraits[id] = (hatAuf(id) && !this.stumm && W.renderer && this.zeichne(id, Profile.hats[id], 192, 'image/png')) || portraetBild(id); },
  offen(id) { return hatAuf(id) && !this.stumm && !Portraits[id].startsWith('data:'); },
  // Im Titelbild, sobald der Spieler einen Hut hat: Shader der Bühne im Hintergrund übersetzen, dann die Helden mit
  // Hut zeichnen, einen nach dem anderen. Wer schneller im Menü ist, bekommt sein Bild trotzdem (UI.portraitImg)
  vorbereiten() {
    const hut = Object.keys(HATS).find(hatUnlocked);
    if (this.bereit || !hut || !W.renderer) return;
    this.bereit = true;
    const mit = CHARACTERS.map((c) => c.id).filter(hatAuf), id = mit[0] || CHARACTERS[0].id, K = this.buehne(192);
    const h = this.muster = this.held(K, id, hut); // bleibt: An seinen Materialien hängen die fertigen Programme
    let mats = null;
    try { mats = this.dabei(K, (r) => r.compile(K.scene, K.cam)); } catch (e) { console.warn('Porträts:', e); }
    K.scene.remove(h);
    Warmup.warten(mats).then(() => mit.forEach((x, k) => setTimeout(() => { if ((App.state === 'title' || App.state === 'select') && this.offen(x)) this.neu(x); }, 200 * k)));
  },
};
