'use strict';
// Rechenwerk: Jedes Bild entsteht aus n Teilbildern (Kantenglättung, Schärfentiefe durch wandernde Linse,
// Bewegungsunschärfe über die Zeit, weiches Licht), dazu Lichtnebel in Viertelauflösung, danach
// Überstrahlung, Strahlen, Filmkurve, Korn und Kinobalken. Alles hängt nur von der Bildnummer ab.
const G_HILFE = `
#define PI 3.14159265359
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hg(float c,float g){float k=g*g;return (1.-k)/(12.566*pow(1.+k-2.*g*c,1.5));}
// Streulicht einer Punktlampe entlang des Sehstrahls (geschlossen gelöst)
float punktnebel(vec3 ro,vec3 rd,float L,vec3 p){vec3 q=ro-p;float b=dot(rd,q),c=dot(q,q),s=1./sqrt(max(c-b*b,1e-5));return s*(atan((L+b)*s)-atan(b*s));}
`;
const G_VOLL = 'precision highp float;in vec3 position;out vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const Film = {
  FPS: 60, VON: 28, BILDER: 840, teile: [], uT: { value: 0 },
  teil(o) { this.teile.push(o); },
  voll(fs, uniforms = {}, mehr = {}) {
    return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: G_VOLL, uniforms, depthTest: false, depthWrite: false,
      fragmentShader: 'precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;in vec2 v;out vec4 o;\n' + G_HILFE + fs, ...mehr });
  },
  ziel(b, h, typ = THREE.HalfFloatType, mehr = {}) { return new THREE.WebGLRenderTarget(b, h, { type: typ, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...mehr }); },
  lauf(mat, rt) { this.schirm.material = mat; this.R.setRenderTarget(rt); this.R.render(this.schirmSzene, this.schirmKam); },

  async starten(canvas, S) {
    this.S = S; const b = this.b = Math.round(1920 * S), h = this.h = 2 * Math.round(402 * S); this.vh = 2 * Math.round(540 * S);
    canvas.width = b; canvas.height = this.vh;
    const R = this.R = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.setPixelRatio(1); R.setSize(b, this.vh, false); R.autoClear = false; R.setClearColor(0, 1); R.info.autoReset = true;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = true;
    R.getContext().getExtension('EXT_float_blend'); R.getContext().getExtension('OES_texture_float_linear');
    this.schirmSzene = new THREE.Scene(); this.schirmKam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.schirm = new THREE.Mesh(g, null); this.schirm.frustumCulled = false; this.schirmSzene.add(this.schirm);
    Rausch.bauen();
    // Zwischenbilder
    this.rtHaupt = this.ziel(b, h, THREE.HalfFloatType, { depthBuffer: true, depthTexture: new THREE.DepthTexture(b, h, THREE.UnsignedIntType) });
    this.rtSumme = this.ziel(b, h, THREE.FloatType); this.rtStaub = this.ziel(b, h, THREE.FloatType, { depthBuffer: true, depthTexture: this.rtHaupt.depthTexture }); this.uGew = { value: 1 }; this.rtBild = this.ziel(b, h, THREE.FloatType);
    this.vb = Math.ceil(b / 4); this.vhh = Math.ceil(h / 4); this.rtVol = this.ziel(this.vb, this.vhh);
    this.gl = []; for (let i = 0, x = b, y = h; i < 7; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); this.gl.push({ a: this.ziel(x, y), b: this.ziel(x, y), x, y }); }
    const q = this.gl[1]; this.rtS1 = this.ziel(q.x, q.y); this.rtS2 = this.ziel(q.x, q.y); const q2 = this.gl[2]; this.rtA1 = this.ziel(q2.x, q2.y); this.rtA2 = this.ziel(q2.x, q2.y);
    const T = (v = null) => ({ value: v });
    this.mSumme = this.voll('uniform sampler2D tM,tV;uniform float uG,uVol;uniform vec2 uVs;void main(){vec4 c=texture(tM,v);if(uVol>.5){vec4 n=texture(tV,v*uVs);c.rgb=c.rgb*n.a+n.rgb;}o=vec4(min(c.rgb,vec3(400.))*uG,uG);}',
      { tM: T(this.rtHaupt.texture), tV: T(this.rtVol.texture), uG: T(1), uVol: T(0), uVs: T(new THREE.Vector2(b / 4 / this.vb, h / 4 / this.vhh)) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    // Rest der Schärfentiefe glätten: kleiner Kreis, Größe nach Unschärfe
    this.mUnscharf = this.voll(`uniform sampler2D tM,tT;uniform float uNah,uWeit,uF,uCoc,uMax;uniform vec2 uGr;
      float tiefe(vec2 p){float d=texture(tT,p).r;return d>.99999?-1.:uNah*uWeit/(uWeit-d*(uWeit-uNah));}
      float coc(float z){return z<0.?0.:uCoc*abs(1./uF-1./z);}
      void main(){float c0=min(coc(tiefe(v))*.42,uMax);vec3 s=texture(tM,v).rgb;float w=1.;
        for(int i=0;i<10;i++){float r=sqrt((float(i)+.7)/10.),a=float(i)*2.39996;float R=max(c0,1.)*r;vec2 p=v+vec2(cos(a),sin(a))*R/uGr;float c=min(coc(tiefe(p))*.42,uMax);float g=smoothstep(R-1.2,R+.2,c)*step(.6,c0+c);s+=texture(tM,p).rgb*g;w+=g;}
        o=vec4(s/w,1.);}`, { tM: T(), tT: T(this.rtHaupt.depthTexture), uNah: T(1), uWeit: T(100), uF: T(10), uCoc: T(1), uMax: T(9 * S), uGr: T(new THREE.Vector2(b, h)) });
    this.mPlus = this.voll('uniform sampler2D tM;void main(){o=vec4(texture(tM,v).rgb,0.);}', { tM: T(this.rtStaub.texture) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.mAb = this.voll('uniform sampler2D tM;uniform vec2 uP;uniform float uK;void main(){vec3 c=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 s=texture(tM,v+(vec2(x,y)*2.-1.)*uP).rgb;c+=uK>0.?s/(1.+max(s.r,max(s.g,s.b))*uK):s;}o=vec4(c*.25,1.);}', { tM: T(), uP: T(new THREE.Vector2()), uK: T(0) });
    this.mAuf = this.voll('uniform sampler2D tM,tG;uniform vec2 uP;uniform float uW;void main(){vec3 c=vec3(0.);c+=texture(tG,v).rgb*4.;c+=(texture(tG,v+vec2(uP.x,0.)).rgb+texture(tG,v-vec2(uP.x,0.)).rgb+texture(tG,v+vec2(0.,uP.y)).rgb+texture(tG,v-vec2(0.,uP.y)).rgb)*2.;c+=texture(tG,v+uP).rgb+texture(tG,v-uP).rgb+texture(tG,v+vec2(uP.x,-uP.y)).rgb+texture(tG,v+vec2(-uP.x,uP.y)).rgb;o=vec4(texture(tM,v).rgb+c/16.*uW,1.);}', { tM: T(), tG: T(), uP: T(new THREE.Vector2()), uW: T(1) });
    // Lichtstrahlen: vom Lichtpunkt weg verwischt (zwei Durchgänge)
    this.mStrahl = this.voll('uniform sampler2D tM;uniform vec2 uL;uniform float uK,uSch,uAb,uJ;void main(){vec3 c=vec3(0.);float w=0.;vec2 d=(uL-v);for(int i=0;i<12;i++){float s=(float(i)+uJ)/12.;float g=exp(-s*uAb);vec3 k=texture(tM,clamp(v+d*s*uK,.001,.999)).rgb;c+=max(k-uSch,0.)*g;w+=g;}o=vec4(c/w,1.);}', { tM: T(), uL: T(new THREE.Vector2()), uK: T(1), uSch: T(0), uAb: T(1), uJ: T(.5) });
    this.mStreif = this.voll('uniform sampler2D tM;uniform float uD,uSch;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-5;i<=5;i++){float g=exp(-float(i*i)*.11);c+=max(texture(tM,v+vec2(float(i)*uD,0.)).rgb-uSch,0.)*g;w+=g;}o=vec4(c/w,1.);}', { tM: T(), uD: T(.001), uSch: T(0) });
    this.mFertig = this.voll(`uniform sampler2D tM,tG,tS,tA;uniform float uBel,uGl,uGlF,uVig,uCa,uKorn,uSaat,uSaett,uAb,uBlitz,uKalt;uniform vec3 uSf,uAf;uniform vec2 uGr;
      vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){vec2 r=v-.5;r.x*=1.15;float rr=dot(r,r);vec2 ca=(v-.5)*rr*uCa;
        vec3 c=vec3(texture(tM,v+ca).r,texture(tM,v).g,texture(tM,v-ca).b);
        vec3 gz=texture(tG,v).rgb;gz=mix(gz,dot(gz,vec3(.30,.59,.11))*vec3(1.10,1.,.80),uGlF);c=mix(c,gz,uGl)+dot(texture(tS,v).rgb,vec3(.30,.59,.11))*uSf+texture(tA,v).rgb*uAf+uBlitz*vec3(1.,.74,.42)*(.30+1.1*exp(-dot((v-vec2(.5,.62))*vec2(2.4,1.),(v-vec2(.5,.62))*vec2(2.4,1.))*2.6));
        c*=uBel*uAb*mix(1.,smoothstep(1.05,.12,rr*2.1),uVig);
        float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,uSaett),0.);
        c=aces(c*1.35);
        l=dot(c,vec3(.2126,.7152,.0722));c*=mix(vec3(1.),mix(vec3(.86,.98,1.16),vec3(1.03,1.,.95),smoothstep(.0,.55,l)),uKalt);
        c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
        vec2 p=floor(v*uGr);float a=h12(p+uSaat*vec2(17.13,9.71)),b=h12(p*1.03+uSaat*vec2(5.37,23.9)+71.);float n=(a+b-1.);
        float n2=h12(floor(p*.5)+uSaat*vec2(3.1,7.7))-.5;float g=(n*.75+n2*.5)*uKorn*mix(.55,1.,smoothstep(0.,.25,l))*mix(1.,.45,smoothstep(.45,1.,l))*smoothstep(0.,.02,uAb);
        o=vec4(clamp(c+g+(b-.5)/255.,0.,1.),1.);}`,
      { tM: T(), tG: T(this.gl[0].b.texture), tS: T(this.rtS2.texture), tA: T(this.rtA1.texture), uBel: T(1), uGl: T(.1), uGlF: T(0), uVig: T(.4), uCa: T(.004), uKorn: T(.05), uSaat: T(0), uSaett: T(1), uAb: T(1), uBlitz: T(0), uKalt: T(1), uSf: T(V3()), uAf: T(V3()), uGr: T(new THREE.Vector2(b, h)) });
    // gemeinsame Werte für Teilchen (Kamera ohne wandernde Linse, eigene Unschärfescheiben)
    this.uK = { uVP0: { value: new THREE.Matrix4() }, uPx: { value: 1 }, uCoc: { value: 0 }, uF: { value: 10 }, uT: this.uT, tN2: { value: Rausch.t2 }, tN3: { value: Rausch.t3 }, tNo: { value: Rausch.tN }, uS: { value: S }, uGew: this.uGew };
    this.uV = { tTiefe: { value: this.rtHaupt.depthTexture }, uInv: { value: new THREE.Matrix4() }, uAuge: { value: V3() }, uJ: { value: new THREE.Vector2() }, uJt: { value: 0 }, uGr: { value: new THREE.Vector2(b, h) } };
    await Schrift.laden();
  },

  // Lichtnebel-Durchgang: glsl enthält  vec4 nebel(vec3 ro, vec3 rd, float L, float j)  → rgb Streulicht, a Durchlass
  nebel(glsl, uniforms = {}) {
    return this.voll(`uniform sampler2D tTiefe,tN2,tNo;uniform sampler3D tN3;uniform mat4 uInv;uniform vec3 uAuge;uniform vec2 uJ,uGr;uniform float uJt,uT;\n${glsl}
      void main(){vec2 px=(floor(gl_FragCoord.xy)+uJ)*4.;vec2 uv=px/uGr;float d=texelFetch(tTiefe,ivec2(clamp(px,vec2(0.),uGr-1.)),0).r;vec4 h=uInv*vec4(uv*2.-1.,d*2.-1.,1.);vec3 rd=h.xyz/h.w-uAuge;float L=length(rd);rd/=L;if(d>=.999999)L=1e9;
      o=nebel(uAuge,rd,L,fract(ign(gl_FragCoord.xy)+uJt));}`, { ...this.uK, ...this.uV, ...uniforms });
  },
  // Schwebeteilchen: ort/hell sind GLSL-Rümpfe mit s, r (Zufall 0..1) und t
  staub({ n, saat = 1, pos = null, ort, hell, groesse = '.01', uniforms = {}, kern = 0.7, zusatz = '', fragment = '', tiefe = true, mind = 0.6 }) {
    const z = Zufall(saat), g = new THREE.BufferGeometry(), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) { a[i] = z(); b[i] = z(); }
    g.setAttribute('position', new THREE.BufferAttribute(pos || new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 4)); g.setAttribute('aR', new THREE.BufferAttribute(b, 4));
    const m = new THREE.ShaderMaterial({ uniforms: { ...this.uK, ...uniforms }, transparent: true, depthWrite: false, depthTest: tiefe, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `precision highp sampler3D;attribute vec4 aS,aR;uniform mat4 uVP0;uniform float uPx,uCoc,uF,uT,uS,uGew;uniform sampler2D tN2;uniform sampler3D tN3;varying vec3 vH;varying float vR;\n${G_HILFE}${zusatz}
        vec3 ort(vec4 s,vec4 r,float t){${ort}} vec3 hell(vec3 p,vec4 s,vec4 r,float t){${hell}}
        void main(){vec3 p=ort(aS,aR,uT);vec4 c=uVP0*vec4(p,1.);float z=c.w;vH=vec3(0.);vR=1.;if(z<.05){gl_Position=vec4(9.);gl_PointSize=1.;return;}
        float r0=(${groesse})*uPx/z,k=uCoc*abs(1./uF-1./z),R=sqrt(r0*r0+k*k+${mind.toFixed(2)}*uS*${mind.toFixed(2)}*uS);R=min(R,240.*uS);vec3 h=hell(p,aS,aR,uT);float A=r0*r0/(R*R);if(max(h.r,max(h.g,h.b))*A<.0004){gl_Position=vec4(9.);gl_PointSize=1.;return;}
        vH=h*A*uGew;vR=R;gl_PointSize=2.*R+2.;gl_Position=c;}`,
      fragmentShader: `varying vec3 vH;varying float vR;void main(){float d=length(gl_PointCoord-.5)*(2.*vR+2.)/vR;${fragment || `float a=vR<2.2?exp(-d*d*2.2)*1.6:(1.-smoothstep(1.-1.6/vR,1.+.4/vR,d))*mix(${kern.toFixed(2)},1.15,d*d);`}gl_FragColor=vec4(vH*a,0.);}` });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.layers.set(1); return p;
  },
  // Spiegelnde Umgebung aus einer kleinen Lichtszene
  umgebung(bau, n = 512) {
    const sc = new THREE.Scene(); bau(sc, (o) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(o.b, o.h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { f: { value: V3(...o.farbe).multiplyScalar(o.kraft) }, w: { value: new THREE.Vector2(o.weich ?? .25, o.weichY ?? o.weich ?? .25) } },
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform vec3 f;uniform vec2 w;void main(){vec2 e=min(u,1.-u)*2.;vec2 k=smoothstep(vec2(0.),w,e);gl_FragColor=vec4(f*k.x*k.y,1.);}' }));
      m.position.set(...o.ort); m.lookAt(0, 0, 0); if (o.dreh) m.rotateZ(o.dreh); sc.add(m); return m;
    });
    const rt = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType }); this.R.setClearColor(0, 1);
    const ac = this.R.autoClear; this.R.autoClear = true; new THREE.CubeCamera(.1, 2000, rt).update(this.R, sc); const e = new THREE.PMREMGenerator(this.R).fromCubemap(rt.texture).texture; this.R.autoClear = ac; return e;
  },
  himmelskugel(sc, glsl) { const m = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;${G_HILFE}void main(){vec3 r=normalize(d);vec3 c=vec3(0.);${glsl}gl_FragColor=vec4(c,1.);}` })); m.renderOrder = -9; sc.add(m); return m; },

  kamera(T, j) {
    const c = T.kam, e = c.projectionMatrix.elements, L = T.linse || { r: 0, f: 10 };
    c.aspect = 1920 / 804; c.updateProjectionMatrix(); c.updateMatrixWorld(true);
    const P0 = e[0], P1 = e[5]; this.uK.uVP0.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.uK.uPx.value = P1 * this.h / 2; this.uK.uCoc.value = P0 * L.r * this.b / 2; this.uK.uF.value = L.f;
    if (L.r > 0) { const m = c.matrixWorld.elements, dx = L.r * j.lx, dy = L.r * j.ly; c.position.x += m[0] * dx + m[4] * dy; c.position.y += m[1] * dx + m[5] * dy; c.position.z += m[2] * dx + m[6] * dy; e[8] -= P0 * dx / L.f; e[9] -= P1 * dy / L.f; }
    e[8] += j.ax * 2 / this.b; e[9] += j.ay * 2 / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(true);
    this.uV.uAuge.value.setFromMatrixPosition(c.matrixWorld); this.uV.uInv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
  },

  bild(i, opt = {}) {
    const t = this.VON + i / this.FPS, T = this.teile.find((x) => t >= x.von - 1e-6 && t < x.bis - 1e-6), R = this.R;
    if (T && !T.fertig) { T.bauen(); T.fertig = true; }
    // Erst die ruhige Lage zur Bildzeit einstellen: nach() und schrift() lesen daraus, das Ergebnis hängt so nie vom vorigen Bild ab
    const ruhe = { k: 0, n: 1, lx: 0, ly: 0, ax: 0, ay: 0, l1: .5, l2: .5, z: 0 }, lage = () => { this.uT.value = t; T.stelle(t, ruhe); this.kamera(T, ruhe); };
    if (T) lage();
    const nb = T ? T.nach(t) : null, ab = nb ? (nb.ab ?? 1) : 0;
    if (!T || ab <= 0) { R.setRenderTarget(null); R.setScissorTest(false); R.setViewport(0, 0, this.b, this.vh); R.setClearColor(0, 1); R.clear(); return { leer: true }; }
    const n = opt.n || T.teilbilder || 16, vs = T.verschluss ?? 0.5;
    R.setClearColor(0, 1); R.setRenderTarget(this.rtSumme); R.clear(); R.setRenderTarget(this.rtStaub); R.clear(); this.uGew.value = (nb.abS ?? 1) / n;
    for (let k = 0; k < n; k++) {
      const rl = Math.sqrt((k + 0.5) / n), al = k * 2.399963, zt = ((k * 0.61803398875 + 0.5) % 1); // Zeit unabhängig vom Ort auf der Linse
      const j = { k, n, lx: rl * Math.cos(al), ly: rl * Math.sin(al), ax: halton(k + 1, 2) - .5, ay: halton(k + 1, 3) - .5, l1: halton(k + 1, 5), l2: halton(k + 1, 7), z: zt };
      const ts = t + zt * vs / this.FPS; this.uT.value = ts;
      T.stelle(ts, j); this.kamera(T, j);
      if (T.vorher) T.vorher(R, j);
      R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = k % (T.schattenTakt || 4) === 0;
      R.setRenderTarget(this.rtHaupt); R.setClearColor(0, 1); R.clear(); R.render(T.szene, T.kam);
      let vol = 0;
      if (T.vol) { this.uV.uJ.value.set(halton(k + 1, 2), halton(k + 1, 3)); this.uV.uJt.value = ((k + .5) / n + i * 0.61803398875) % 1; this.lauf(T.vol, this.rtVol); vol = 1; }
      this.mSumme.uniforms.uG.value = (nb.abS ?? 1) / n; this.mSumme.uniforms.uVol.value = vol; this.lauf(this.mSumme, this.rtSumme);
      if (T.kam.layers.mask !== 1) T.kam.layers.set(0);
      const hg = T.szene.background, m = T.staubMal || 1; T.szene.background = null; R.shadowMap.needsUpdate = false; this.uGew.value = (nb.abS ?? 1) / n / m;
      for (let q = 0; q < m; q++) { if (q) { const tq = ts + q / m * vs / this.FPS / n; this.uT.value = tq; T.stelle(tq, j); this.kamera(T, j); } T.kam.layers.set(1); R.setRenderTarget(this.rtStaub); R.render(T.szene, T.kam); T.kam.layers.set(0); } // schnelle Lichtpunkte feiner verteilen
      T.szene.background = hg;
    }
    lage();
    // Schärfentiefe glätten
    let bild = this.rtSumme;
    if (T.linse && T.linse.r > 0 && T.linse.glatt !== false) { const u = this.mUnscharf.uniforms; u.tM.value = bild.texture; u.uNah.value = T.kam.near; u.uWeit.value = T.kam.far; u.uF.value = T.linse.f; u.uCoc.value = this.uK.uCoc.value; this.lauf(this.mUnscharf, this.rtBild); bild = this.rtBild; }
    this.lauf(this.mPlus, bild);
    // Strahlen vor der Schrift
    const F = this.mFertig.uniforms;
    if (nb.strahlen) {
      const s = nb.strahlen; this.runter(bild, 2, 0); const u = this.mStrahl.uniforms;
      u.uL.value.set(s.x, s.y); u.tM.value = this.gl[1].a.texture; u.uK.value = s.weit ?? .9; u.uSch.value = s.ab ?? .5; u.uAb.value = s.daempf ?? 1.6; u.uJ.value = .5; this.lauf(this.mStrahl, this.rtS1);
      u.tM.value = this.rtS1.texture; u.uK.value = (s.weit ?? .9) / 12; u.uSch.value = 0; u.uAb.value = 0; this.lauf(this.mStrahl, this.rtS2); F.uSf.value.set(...s.farbe);
    } else F.uSf.value.set(0, 0, 0);
    if (nb.boden) { // weicher Schatten hinter der Schriftzeile: Mitte und halbe Höhe in Bildpunkten (von 804), Stärke
      if (!this.mBoden) this.mBoden = this.voll('uniform vec3 uB;void main(){float e=((1.-v.y)*804.-uB.x)/uB.y;o=vec4(vec3(1.-uB.z*exp(-e*e)),1.);}', { uB: { value: V3() } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation });
      this.mBoden.uniforms.uB.value.set(nb.boden.y, nb.boden.h, nb.boden.k); this.lauf(this.mBoden, bild);
    }
    if (T.schrift) { this.R.setRenderTarget(bild); T.schrift(t, bild); }
    // Überstrahlung
    this.runter(bild, 7, nb.feuer ?? .02);
    const G = this.gl, w = nb.glanzweite ?? .82; let sum = 1;
    for (let l = 5; l >= 0; l--) { const u = this.mAuf.uniforms; u.tM.value = G[l].a.texture; u.tG.value = l === 5 ? G[6].a.texture : G[l + 1].b.texture; u.uP.value.set(1 / G[l + 1].x, 1 / G[l + 1].y); u.uW.value = w; this.lauf(this.mAuf, G[l].b); sum = sum * w + 1; }
    if (nb.streif) {
      const u = this.mStreif.uniforms, px = 1 / G[2].x; u.tM.value = G[2].a.texture; u.uD.value = px * 1.5; u.uSch.value = nb.streifAb ?? 1.5; this.lauf(this.mStreif, this.rtA1);
      u.tM.value = this.rtA1.texture; u.uD.value = px * 5; u.uSch.value = 0; this.lauf(this.mStreif, this.rtA2); u.tM.value = this.rtA2.texture; u.uD.value = px * 15; this.lauf(this.mStreif, this.rtA1); F.uAf.value.set(...nb.streif);
    } else F.uAf.value.set(0, 0, 0);
    F.tM.value = bild.texture; F.uBel.value = nb.bel ?? 1; F.uGl.value = nb.glanz ?? .12; F.uGlF.value = nb.glanzfahl ?? 0; F.uVig.value = nb.vig ?? .5; F.uCa.value = nb.ca ?? .006; F.uKorn.value = nb.korn ?? .055; F.uSaat.value = (i * 7.31) % 97; F.uSaett.value = nb.saett ?? 1; F.uAb.value = ab; F.uBlitz.value = nb.blitz ?? 0; F.uKalt.value = nb.kalt ?? 1;
    this.mAuf.uniforms.uW.value = 1; F.uGl.value /= 1; this.glNorm(sum);
    R.setRenderTarget(null); R.setScissorTest(false); R.setViewport(0, 0, this.b, this.vh); R.setClearColor(0, 1); R.clear();
    R.setViewport(0, (this.vh - this.h) / 2, this.b, this.h); this.lauf(this.mFertig, null); R.setViewport(0, 0, this.b, this.vh);
    return { teil: T.id, n };
  },
  glNorm(sum) { if (!this.rtGl) { this.rtGl = this.ziel(this.gl[0].x, this.gl[0].y); this.mMal = this.voll('uniform sampler2D tM;uniform float uK;void main(){o=vec4(texture(tM,v).rgb*uK,1.);}', { tM: { value: null }, uK: { value: 1 } }); this.mFertig.uniforms.tG.value = this.rtGl.texture; } this.mMal.uniforms.tM.value = this.gl[0].b.texture; this.mMal.uniforms.uK.value = 1 / sum; this.lauf(this.mMal, this.rtGl); },
  runter(bild, n, feuer) { let q = bild, x = this.b, y = this.h; const u = this.mAb.uniforms; for (let l = 0; l < n; l++) { u.tM.value = q.texture; u.uP.value.set(1 / x, 1 / y); u.uK.value = l === 0 ? feuer : 0; this.lauf(this.mAb, this.gl[l].a); q = this.gl[l].a; x = this.gl[l].x; y = this.gl[l].y; } },
};

// Eigene Farben, Unebenheiten und Glut in die Standard-Oberflächen einsetzen
function einbau(m, o) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uT: Film.uT, tN3: { value: Rausch.t3 }, tN2: { value: Rausch.t2 }, tNo: { value: Rausch.tN } }, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;' + (o.vkopf || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vert || ''));
    if (o.vnormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnormal);
    const kopf = `#include <common>\nprecision highp sampler3D;uniform float uT;uniform sampler3D tN3;uniform sampler2D tN2,tNo;uniform mat3 normalMatrix;
      vec3 beule(vec3 n,vec3 g,float k){vec3 w=normalMatrix*g;return normalize(n-k*(w-dot(w,n)*n));}
      vec3 beuleH(vec3 n,vec3 p,float h){vec3 a=dFdx(p),b=dFdy(p),u=cross(b,n),w=cross(n,a);float d=dot(a,u);return normalize(abs(d)*n-sign(d)*(dFdx(h)*u+dFdy(h)*w));}\n${o.fkopf || ''}`;
    let f = s.fragmentShader.replace('#include <common>', kopf);
    for (const [k, stelle] of [['farbe', 'color_fragment'], ['rau', 'roughnessmap_fragment'], ['metall', 'metalnessmap_fragment'], ['normal', 'normal_fragment_maps'], ['glut', 'emissivemap_fragment'], ['licht', 'lights_fragment_end']]) if (o[k]) f = f.replace(`#include <${stelle}>`, `#include <${stelle}>\n${o[k]}`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => o.name; return m;
}
// Buchstaben nacheinander sichtbar machen: s = Startzeit des Buchstabens
function auftritt(t, s, dauer = .42) {
  const k = (t - s) / dauer; if (k <= 0) return { a: 0 };
  const e = aus(k, 2.4); return { a: klemm(k * 2.2), auf: .35 + .65 * e, un: (1 - e) * 2.2, dy: (1 - e) * 7, glut: Math.exp(-Math.max(0, k) * 2.6) * .30 * klemm(k * 4) };
}
