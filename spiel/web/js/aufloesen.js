'use strict';
// ---------- Auflösen (Dissolve) ----------
// Besiegte Bosse, Elite-Gegner, Trolle, Mimiks und der Schatzkobold zerfallen: Ein verschlungenes Muster frisst
// Löcher in den Körper, von unten nach oben, der Rand davor verkohlt und glüht, und Funken steigen auf.
// Bosse: seeThrough (gfx.js) baut den Teil in ihre Materialien ein; der Regler ist m.userData.auf.
// Gegner: Wer sich auflöst, wechselt aus der großen Menge in ein kleines eigenes InstancedMesh (CrowdMesh). Nur
// dessen Material wirft Bildpunkte weg – die Menge behält ihre schnelle Tiefenprüfung.
const AUF_GLSL = `
  float aufMuster(vec3 p) { // zwei verschränkte Wellengitter, 0…1
    float a = dot(sin(p * 2.1), cos(p.zxy * 2.7 + 1.3)), b = dot(sin(p * 5.3 + a), cos(p.yzx * 4.7));
    return clamp(0.5 + a * 0.19 + b * 0.09, 0.0, 1.0);
  }
`;
// Nach dem Verwerfen steht in „aufG“, wie nah der Rand ist: 0 = am Loch, 1 = unberührt
const aufVerwerfen = (k, p, h) => `
      float aufG = 1.0;
      if (${k} > 0.0) {
        aufG = (aufMuster(${p}) * 0.7 + clamp(${h}, 0.0, 1.0) * 0.3 - ${k} * 1.1 + 0.05) * 7.0;
        if (aufG < 0.0) discard;
      }`;
const AUF_GLUT = `
      if (aufG < 1.0) {
        diffuseColor.rgb *= mix(0.12, 1.0, aufG * aufG);
        float aufR = 1.0 - smoothstep(0.0, 0.55, aufG);
        totalEmissiveRadiance += uAufFarbe * aufR * aufR;
      }`;
// Ganzes Modell (Boss): Muster und Höhe in Weltmaßen, damit es über alle Körperteile zusammenpasst
const AUF_WELT = aufVerwerfen('uAuf.x', 'vWPos', '(vWPos.y - uAuf.y) * uAuf.z');
const AUF_FARBEN = { slimeKing: [0.9, 2.4, 0.3], golemLord: [3, 1.1, 0.15], witch: [1.9, 0.5, 3], finalBoss: [3, 0.7, 1.6], elite: [3, 1.35, 0.2] };
const AUF_FUNKEN = { slimeKing: 0x9dff4a, golemLord: 0xffa030, witch: 0xc58bff, finalBoss: 0xff7ad0, elite: 0xffb63a };

const Aufloesen = {
  weg: {}, DAUER: 1.15, // so lange liegt und zerfällt ein Gegner
  // Regler für ein ganzes Modell: x Fortschritt 0…1, y Höhe des Bodens, z 1/Höhe
  regler(art) { return { uAuf: { value: new THREE.Vector4() }, uAufFarbe: { value: new THREE.Vector3(...(AUF_FARBEN[art] || AUF_FARBEN.elite)) } }; },
  // Wer zerfällt? Besondere Gegner – aber nichts Durchscheinendes (Geist, Irrlicht); für alle anderen bleibt die Staubwolke
  passt(e) { return (e.elite || e.type === 'treasure' || e.type === 'mimic' || e.type === 'troll') && e.type !== 'ghost' && e.type !== 'wisp'; },
  zeit(e) { return this.passt(e) ? this.DAUER : DYING_TIME; },
  // Fortschritt eines fallenden Gegners: erst fliegen und aufschlagen, dann zerfallen
  stand(e) { return clamp((this.DAUER - e.dyingT - 0.22) / (this.DAUER - 0.24), 0, 1); },
  // Dieselbe Verformung und Farbe wie in der Menge, dazu das Auflösen. Der Blitz-Kanal der Instanz trägt den Fortschritt
  material(m) {
    m.userData.aufU = this.regler('elite');
    return crowdPatch(m, 'auf', (sh) => {
      Object.assign(sh.uniforms, m.userData.aufU);
      sh.vertexShader = 'varying vec3 vAufP;\n' + sh.vertexShader.replace('#include <project_vertex>', 'vAufP = transformed;\n#include <project_vertex>');
      sh.fragmentShader = 'uniform vec4 uAuf; uniform vec3 uAufFarbe; varying vec3 vAufP;\n' + AUF_GLSL + sh.fragmentShader.replace(/vCrowdFlash \*/g, '0.0 *')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + aufVerwerfen('vCrowdFlash', 'vAufP * 1.6', 'vAufP.y * uAuf.z'))
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + AUF_GLUT);
    });
  },
  // Das kleine Mesh eines Typs, beim ersten Mal angelegt (Geometrie und Programm sind schon da)
  mesh(type) {
    const I = Enemies.inst[type], S = Enemies.skins[type];
    let w = this.weg[type];
    if (w && w.vorlage === I.mesh.geometry) return w;
    if (w) w.dispose();
    w = this.weg[type] = new CrowdMesh(I.mesh.geometry, this.material(S ? Crowd.skinMaterial(S.T, S.cfg.look || {}) : Enemies.formMaterial(type)), 6, { skin: !!S });
    w.vorlage = I.mesh.geometry; w.end();
    w.mesh.material.userData.aufU.uAuf.value.z = 1 / Math.max(0.3, S ? S.T.height : ENEMIES[type].h);
    return w;
  },
  // Je Bauart eines schon im Ladebildschirm: Dann ist ihr Programm fertig, bevor der erste zerfällt
  vorbereiten() {
    this.mesh('troll');
    for (const id in Enemies.skins) { this.mesh(id); break; }
  },
  // Aufsteigende Glut über einem zerfallenden Körper
  funken(x, y, z, r, h, art, n) {
    ohneSpielzufall(() => {
      for (let i = 0; i < n; i++) spawnSpark(x + fxRand(-r, r), y + fxRand(0, h), z + fxRand(-r, r), fxRand(-0.6, 0.6), fxRand(1.2, 3.4), fxRand(-0.6, 0.6), fxRand(0.5, 1.1), fxRand(0.16, 0.4), AUF_FUNKEN[art] || AUF_FUNKEN.elite, -1.2);
    });
  },
};
