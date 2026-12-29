'use strict';
// Titelschrift: Aus den Buchstaben der Cinzel wird ein Abstandsfeld gerechnet, daraus die Flächen eines
// Keilschnitts (wie gemeißelt). Jeder Buchstabe ist ein eigenes Feld und kann einzeln erscheinen.
const Schrift = {
  async laden() { for (const w of [600, 700, 800, 900]) { const f = new FontFace('Cinzel', `url(schrift/cinzel-latin-${w}-normal.woff2)`, { weight: String(w) }); await f.load(); document.fonts.add(f); } },
  mat: null,
  material() {
    if (this.mat) return this.mat;
    return this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      uniforms: { tG: { value: null }, tN2: { value: Rausch.t2 }, uF0: { value: V3(1, .78, .36) }, uHell: { value: V3(1.5, 1.3, .95) }, uDunkel: { value: V3(.1, .06, .035) }, uKuehl: { value: V3(.1, .16, .28) }, uStreif: { value: -9 }, uStreifK: { value: 6 }, uStreifB: { value: .05 }, uBrand: { value: 0 }, uDmax: { value: .08 }, uHof: { value: .5 }, uHofB: { value: .09 }, uTiefe: { value: 0 }, uFlucht: { value: new THREE.Vector2(.5, .6) }, uUvPx: { value: new THREE.Vector2() }, uSeite: { value: V3(.12, .06, .02) }, uGlut: { value: V3(3, .7, .12) }, uZeit: { value: 0 }, uRau: { value: .12 } },
      vertexShader: 'precision highp float;in vec3 position;in vec2 uv;in vec4 aA;out vec2 vUv;out vec4 vA;out vec2 vP;void main(){vUv=uv;vA=aA;vP=position.xy;gl_Position=vec4(position.xy*2.-1.,0.,1.);}',
      fragmentShader: `precision highp float;precision highp sampler2D;in vec2 vUv;in vec4 vA;in vec2 vP;out vec4 o;
        uniform sampler2D tG,tN2;uniform vec3 uF0,uHell,uDunkel,uKuehl,uSeite,uGlut;uniform float uStreif,uStreifK,uStreifB,uBrand,uDmax,uHof,uHofB,uTiefe,uZeit,uRau;uniform vec2 uFlucht,uUvPx;
        vec3 raum(vec3 r){float h=r.y;vec3 c=mix(uDunkel,uHell*.34,smoothstep(-.55,.3,h));c+=uHell*1.25*smoothstep(.22,.6,h)*(1.-.45*smoothstep(.8,1.,h));c+=uKuehl*smoothstep(.05,-.75,h);
          float a=atan(r.x,max(r.z,.05));c+=uHell*1.1*exp(-pow((a-.85)/.16,2.))*smoothstep(-.5,.2,h);c+=uKuehl*1.6*exp(-pow((a+1.0)/.2,2.));return c;}
        void main(){float lod=vA.z;vec4 g=lod>.01?textureLod(tG,vUv,lod):texture(tG,vUv);float d=g.b;
          float auf=vA.y,deck=g.a;if(auf<.999){float s=(1.-auf)*uDmax;deck=mix(smoothstep(s-.006,s+.006,d),g.a,smoothstep(.85,1.,auf));}
          vec2 q=vP*vec2(1920.,804.)/300.;vec3 rs=texture(tN2,q).rgb,rs2=texture(tN2,q*4.3+.3).rgb;
          vec3 N=vec3(g.rg+((rs.rg-.5)*.7+(rs2.rg-.5))*uRau,0.);N.z=sqrt(max(.04,1.-dot(N.xy,N.xy)));N=normalize(N);
          vec3 V=normalize(vec3((vP.x-.5)*-1.3,(vP.y-.35)*-.7,1.4)),R=reflect(-V,N);float nv=max(dot(N,V),0.);
          vec3 F=uF0+(1.-uF0)*pow(1.-nv,5.)*.6;vec3 c=raum(R)*F*mix(.82,1.12,rs.r);
          c*=mix(.35,1.,smoothstep(.0,.014,d));
          float sx=vP.x+N.x*.055+(vP.y-.3)*.16-uStreif;c+=uHell*F*uStreifK*exp(-sx*sx/(uStreifB*uStreifB))*(.35+.65*smoothstep(.0,.03,d));
          c+=uGlut*vA.w*(.4+smoothstep(0.,.04,d));
          float w=1.;if(uBrand>0.){float n=texture(tN2,q*.55).r*.62+texture(tN2,q*2.1).g*.38;float s=mix(.12,.92,uBrand);w=smoothstep(s,s+.02,n);float kante=smoothstep(s+.13,s+.01,n);c=mix(c,c*.12,smoothstep(s+.2,s+.05,n));c+=uGlut*kante*(1.6+2.*rs2.g);}
          deck*=w;
          vec3 aus=c*deck;float A=deck;
          if(uTiefe>0.){float s=0.,best=0.;vec2 z=(uFlucht-vP)*vec2(1920.,804.)*uTiefe;for(int i=1;i<=9;i++){float k=float(i)/9.;float b=texture(tG,vUv+vec2(z.x,-z.y)*k*uUvPx).a;if(b>best){best=b;s=k;}}best*=w*smoothstep(.6,1.,auf);vec3 sc=uSeite*mix(1.,.12,s);aus+=sc*best*(1.-A);A+=best*(1.-A);}
          float hof=uHof*exp(-max(-d,0.)/uHofB)*smoothstep(-uDmax*.98,-uDmax*.30,d)*w*smoothstep(0.,.6,auf);A+=hof*(1.-A);
          o=vec4(aus,A)*vA.x;}` });
  },
  // px: Schriftgröße in Bildpunkten bei 1920 Breite
  zeile(text, px, gewicht = 700) {
    const TR = klemm(420 / px, 1.25, 2.4), q = TR * 2, cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: true });
    const setze = () => { x.font = `${gewicht} ${px * q}px Cinzel`; x.letterSpacing = '0.01px'; x.fontKerning = 'normal'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; }; setze();
    const Z = [...text], w = Z.map((c) => x.measureText(c).width), ort = Z.map((_, i) => x.measureText(Z.slice(0, i + 1).join('')).width - w[i]), voll = x.measureText(text).width;
    const pad = Math.ceil(px * q * 0.3), satz = {}, einzel = [...new Set(Z)].filter((c) => c !== ' ');
    let X = 0, Y = 0, reihe = 0; const AB = 2048;
    for (const c of einzel) {
      setze(); const m = x.measureText(c), l = Math.ceil(m.actualBoundingBoxLeft) + pad, r = Math.ceil(m.actualBoundingBoxRight) + pad, o = Math.ceil(m.actualBoundingBoxAscent) + pad, u = Math.ceil(m.actualBoundingBoxDescent) + pad;
      const W = Math.ceil((l + r) / 2) * 2, H = Math.ceil((o + u) / 2) * 2; cv.width = W; cv.height = H; setze(); x.fillText(c, l, o);
      const D = x.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H), b = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) { a[i] = D[i * 4 + 3] > 127 ? 1 : 0; b[i] = 1 - a[i]; }
      const di = abstand(a, W, H), da = abstand(b, W, H), w2 = W / 2, h2 = H / 2, d = new Float32Array(w2 * h2), al = new Float32Array(w2 * h2);
      for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) { let s = 0, t = 0; for (let k = 0; k < 4; k++) { const n = (j * 2 + (k >> 1)) * W + i * 2 + (k & 1); s += a[n] ? di[n] - .5 : .5 - da[n]; t += D[n * 4 + 3]; } d[j * w2 + i] = s / 4 / (px * q); al[j * w2 + i] = t / 1020; }
      const gl = weichzeichnen(d, w2, h2, 1.6);
      if (X + w2 > AB) { X = 0; Y += reihe; reihe = 0; } satz[c] = { d, al, gl, w: w2, h: h2, X, Y, l: l / q, o: o / q }; X += w2; reihe = Math.max(reihe, h2);
    }
    const AH = Math.ceil((Y + reihe) / 4) * 4, T = new Uint16Array(AB * AH * 4), H = THREE.DataUtils.toHalfFloat, leer = H(-.3); for (let i = 0; i < AB * AH; i++) T[i * 4 + 2] = leer; let dm = 0;
    for (const c of einzel) { const s = satz[c]; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
      const n = j * s.w + i, o = ((s.Y + j) * AB + s.X + i) * 4; dm = Math.max(dm, s.gl[n]);
      if (s.d[n] > -.02) { const gx = (s.gl[j * s.w + Math.min(s.w - 1, i + 1)] - s.gl[j * s.w + Math.max(0, i - 1)]) * px * TR / 2, gy = (s.gl[Math.min(s.h - 1, j + 1) * s.w + i] - s.gl[Math.max(0, j - 1) * s.w + i]) * px * TR / 2; const k = .82 / Math.hypot(1, gx, gy); T[o] = H(-gx * k); T[o + 1] = H(gy * k); }
      T[o + 2] = H(klemm(s.d[n], -.3, .3)); T[o + 3] = H(s.al[n]); } }
    const tex = new THREE.DataTexture(T, AB, AH, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
    const n = Z.length, g = new THREE.BufferGeometry(), P = new Float32Array(n * 12), U = new Float32Array(n * 8), A = new Float32Array(n * 16), I = []; for (let i = 0; i < n; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aA', new THREE.BufferAttribute(A, 4)); g.setIndex(I);
    Z.forEach((c, i) => { const s = satz[c]; if (!s) return; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([a, b], k) => { U[i * 8 + k * 2] = (s.X + a * s.w) / AB; U[i * 8 + k * 2 + 1] = (s.Y + b * s.h) / AH; }); });
    const netz = new THREE.Mesh(g, this.material()); netz.frustumCulled = false; const sc = new THREE.Scene(); sc.add(netz);
    return { text, Z, px, breite: voll / q, ort: ort.map((v) => v / q), w: w.map((v) => v / q), satz, TR, AB, AH, tex, netz, sc, g, P, A, dm, zeichne(o) { Schrift.zeichne(this, o); } };
  },
  // o: x Mitte, y Grundlinie (Bildpunkte 1920×804, y nach unten), sk Größe, lauf Sperrung in em, je(i,zeichen) → {a,auf,un,glut,dx,dy,sk}, werte {Uniform: Wert}
  zeichne(L, o) {
    const n = L.Z.length, sk = o.sk ?? 1, lauf = (o.lauf ?? 0) * L.px, ges = L.breite + lauf * (n - 1), ym = -L.px * .35, dr = o.dreh || 0, cs = Math.cos(dr), sn = Math.sin(dr); let sichtbar = false;
    for (let i = 0; i < n; i++) {
      const s = L.satz[L.Z[i]], e = s ? o.je(i, L.Z[i]) : null, a = e ? klemm(e.a ?? 1) * (o.a ?? 1) : 0; if (a > 0) sichtbar = true;
      const mx = L.ort[i] + L.w[i] / 2 + lauf * i - ges / 2;
      for (let k = 0; k < 4; k++) {
        const j = i * 4 + k; if (!a) { L.P[j * 3] = L.P[j * 3 + 1] = -9; L.A[j * 4] = 0; continue; }
        const es = e.sk ?? 1; let x = -s.l + (k & 1) * s.w / L.TR - L.w[i] / 2, y = -s.o + (k >> 1) * s.h / L.TR - ym; x = mx + x * es + (e.dx || 0); y = y * es + (e.dy || 0);
        const X = (x * cs - y * sn) * sk + (o.x ?? 960), Y = (x * sn + y * cs) * sk + (o.y ?? 690) + ym;
        L.P[j * 3] = X / 1920; L.P[j * 3 + 1] = 1 - Y / 804; L.A[j * 4] = a; L.A[j * 4 + 1] = klemm(e.auf ?? 1); L.A[j * 4 + 2] = e.un || 0; L.A[j * 4 + 3] = e.glut || 0;
      }
    }
    if (!sichtbar) return; L.g.attributes.position.needsUpdate = L.g.attributes.aA.needsUpdate = true;
    const u = this.material().uniforms, st = this.stil[o.stil || 'gold']; for (const k in st) { const v = st[k]; if (Array.isArray(v)) u[k].value.set(...v); else u[k].value = v; }
    for (const k in o.werte || {}) { const v = o.werte[k]; if (Array.isArray(v)) u[k].value.set(...v); else u[k].value = v; }
    u.tG.value = L.tex; u.uDmax.value = L.dm; u.uUvPx.value.set(L.TR / L.AB / sk, L.TR / L.AH / sk); L.tex.anisotropy = 4;
    Film.R.render(L.sc, Film.schirmKam);
  },
  stil: {},
};
Schrift.stil.gold = { uF0: [1.0, .70, .27], uHell: [1.75, 1.5, 1.12], uDunkel: [.10, .055, .03], uKuehl: [.07, .11, .2], uStreif: -9, uStreifK: 5, uStreifB: .05, uBrand: 0, uHof: .55, uHofB: .07, uTiefe: 0, uSeite: [.16, .075, .02], uGlut: [3, .75, .13], uRau: .1 };
Schrift.stil.fahl = { ...Schrift.stil.gold, uF0: [.98, .86, .66], uHell: [1.45, 1.38, 1.25], uDunkel: [.09, .085, .09], uKuehl: [.12, .19, .33] };
Schrift.stil.silber = { ...Schrift.stil.gold, uF0: [.86, .9, .97], uHell: [1.35, 1.42, 1.55], uDunkel: [.05, .065, .09], uKuehl: [.12, .2, .36] };
function weichzeichnen(a, w, h, s) {
  const r = Math.ceil(s * 2.5), K = []; let S = 0; for (let i = -r; i <= r; i++) { const k = Math.exp(-i * i / (2 * s * s)); K.push(k); S += k; }
  const b = new Float32Array(w * h), c = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += K[i + r] * a[y * w + klemm(x + i, 0, w - 1)]; b[y * w + x] = v / S; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += K[i + r] * b[klemm(y + i, 0, h - 1) * w + x]; c[y * w + x] = v / S; }
  return c;
}
