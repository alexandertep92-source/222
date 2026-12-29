'use strict';
// a3 „ein benutzter Löffel.....“ – Der Löffel schwebt mit der Spitze nach unten im Lichtkegel einer dunklen Halle und dreht sich;
// Schokopudding mit Vanillesoße klebt daran, bei 33,5 s löst sich ein Tropfen. Maße in cm.
(() => {
  const VON = 32.5, TR = 33.50, LB = 6.5, WB = 2.25, XM = 3.5, TIEF = 1.25;
  const uKr = { value: 1 }, uSM = { value: new THREE.Matrix4() }, tSch = { value: null };
  const G_KEGEL = 'float kegel(vec3 p){float h=42.-p.y;float R=.25+h*.150;vec2 q=p.xz-vec2(0.,mix(-3.,1.5,clamp(h/42.,0.,1.)));float r=length(q);return smoothstep(R,R*.80,r)*mix(.42,1.25,smoothstep(R,0.,r))*step(0.,h);}';
  // --- Form des Löffels: x = Länge (0 Spitze … 16,6 Stielende), y = Breite, z = Höhe (hohle Seite oben) ---
  const maxi = (a, b, k) => -rund(-a, -b, k), ab = (x) => (x < XM ? (XM - x) / XM : (x - XM) / (LB - XM));
  const breite = (x) => { const a = ab(x), wb = a < 1 ? WB * Math.sqrt(1 - a * a) : 0; let wh = kurve([[5.4, .40], [6.6, .33], [8.2, .27], [9.4, .30], [11.8, .52], [14.1, .82], [15.2, .90]], x); if (x > 15.2) wh = .90 * Math.sqrt(Math.max(0, 1 - ((x - 15.2) / 1.4) ** 2)); return x < 4.6 ? wb : maxi(wb, wh * stufe(4.2, 5.4, x), .16); };
  const rho2 = (x, y) => ab(x) ** 2 + (y / WB) ** 2;
  const weichpos = (v, k) => .5 * (v + Math.sqrt(v * v + k * k));
  const mitte = (x, y) => .98 * stufe(5.0, 9.8, x) - .0095 * Math.max(0, x - 10) ** 2 + .05 * Math.max(0, x - 14.6) ** 2 - TIEF * weichpos(1 - rho2(x, y), .10) * (x < 7.5 ? 1 : 0) * (1 - stufe(6.2, 7.5, x));
  const dicke = (x) => .070 + .11 * stufe(4.6, 7, x) - .05 * stufe(9, 14, x);
  const oben = (x, y) => mitte(x, y) + dicke(x);
  // Puddingschicht
  const fleck = (x, y) => {
    const q = Math.sqrt(rho2(x, y)), n1 = fbm(x * .8 + 3, y * .8, 2.3, 4), n2 = fbm(x * 2.4, y * 2.4 + 9, 7.7, 3), dx = x - 2.35, dy = y - .10, r = Math.hypot(dx, dy * 1.15), w = Math.atan2(dy, dx);
    const klecks = .66 * Math.exp(-(r * r) / 2.3), wirbel = .115 * Math.cos(w * 2 - r * 4.6 + .6) * Math.exp(-(r * r) / 1.9) * stufe(.12, .75, r), nase = .36 * Math.exp(-(r * r) / .085) + .10 * Math.exp(-(r * r) / .4);
    const rand = .98 - q + .30 * n1 - .34 * stufe(3.5, 5.9, x) + .05 * n2, m = klemm(rand / .20);
    return { T: (klecks + wirbel + nase + .11 + .03 * n2) * Math.sqrt(m * (2 - m)) - (m <= 0 ? .06 : 0), m };
  };
  const sosse = (x, y) => { const n = fbm(x * .75 + 11, y * .75, 4.4, 3), band = (cx, cy, dx, dy, l, b) => { const p = (x - cx) * dx + (y - cy) * dy, q = -(x - cx) * dy + (y - cy) * dx + .28 * Math.sin(p * 1.7 + 1) + .5 * n; return Math.exp(-((p / l) ** 4)) * Math.exp(-((q / b) ** 2)); }; return stufe(.34, .52, band(3.35, -.45, .80, .60, 1.55, .36) + .9 * band(1.25, .55, .5, -.86, .75, .30)); };

  Film.teil({
    id: 'a3', von: 32.5, bis: 34.3, teilbilder: 14, verschluss: .5, linse: { r: .16, f: 17 },
    bauen() {
      const sc = this.szene = new THREE.Scene(); this.kam = new THREE.PerspectiveCamera(48, 2.39, 1, 900);
      sc.environment = Film.umgebung((s, lampe) => {
        Film.himmelskugel(s, 'c=mix(vec3(.006,.009,.016),vec3(.030,.036,.055),smoothstep(-.4,.6,r.y));');
        lampe({ ort: [0, 60, 0], b: 34, h: 34, farbe: [1, .84, .56], kraft: 11, weich: .8 });
        for (const [w, f, k] of [[-2.45, [1, .72, .34], 7], [-1.75, [1, .74, .38], 9], [-1.05, [1, .76, .42], 5], [.75, [.42, .64, 1], 3.4], [1.45, [.40, .62, 1], 5], [2.25, [.5, .7, 1], 3], [3.0, [1, .75, .4], 4]]) lampe({ ort: [Math.sin(w) * 60, 16, Math.cos(w) * 60], b: 9, h: 62, farbe: f, kraft: k, weich: .35, weichY: .5 });
        lampe({ ort: [-14, 26, 55], b: 44, h: 26, farbe: [1, .86, .66], kraft: .95, weich: .8 }); lampe({ ort: [0, -50, 20], b: 80, h: 80, farbe: [1, .62, .28], kraft: .12, weich: 1 });
      }, 512);
      const dreh = this.dreh = new THREE.Group(), neig = this.neig = new THREE.Group(), basis = new THREE.Group(); neig.position.set(0, 1.6, 0); neig.add(dreh); dreh.add(basis); sc.add(neig);
      basis.matrixAutoUpdate = false; basis.matrix.makeBasis(V3(0, 1, 0), V3(-1, 0, 0), V3(0, 0, 1)); basis.matrix.setPosition(0, -8.2, 0);
      // Silber
      const NX = 560, NP = 104, P = [], I = []; for (let i = 0; i <= NX; i++) { const u = i / NX, x = klemm(16.6 * (u < .12 ? u * u / .24 + .0004 : u - .06 + (u - .12) * .0681), .002, 16.597), w = Math.max(.004, breite(x)), d = dicke(x); for (let k = 0; k < NP; k++) { const f = k / NP * TAU, c = Math.cos(f), s = Math.sin(f), y = w * Math.sign(c) * Math.pow(Math.abs(c), .86), e = Math.abs(y) / w, h = d * Math.pow(Math.max(0, 1 - e ** 5), .5); let z = mitte(x, y) + (s >= 0 ? h : -h); if (s > 0) { z += .042 * Math.exp(-(((e - .80) / .075) ** 2)) * stufe(8.2, 10.2, x) * (1 - stufe(15.8, 16.4, x)); const r = Math.hypot((x - 14.75) * .85, y); z += (.045 * Math.exp(-(((r - .40) / .055) ** 2)) + .06 * Math.exp(-((r / .17) ** 2))) * stufe(13.4, 14, x); } P.push(x, y, z); if (i < NX) { const a = i * NP + k, b = i * NP + (k + 1) % NP; I.push(a, b, a + NP, b, b + NP, a + NP); } } }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); lg.setIndex(I); lg.computeVertexNormals();
      const mL = einbau(new THREE.MeshStandardMaterial({ color: new THREE.Color(.93, .915, .885), metalness: 1, roughness: .15, envMapIntensity: 1.25 }), { name: 'silber', vkopf: 'varying vec3 vRu;', vert: 'vRu=position;', fkopf: 'varying vec3 vRu;',
        rau: 'float w1=texture(tN2,vRu.xy*.13).g,w2=texture(tN2,vRu.xy*vec2(.05,.9)+.3).a;float fett=smoothstep(.45,.75,w1)*smoothstep(8.5,5.,vRu.x);roughnessFactor=.115+.17*fett+.05*w2;', farbe: 'diffuseColor.rgb*=mix(vec3(1.),vec3(.93,.86,.76),smoothstep(6.2,4.5,vRu.x)*.35);', normal: 'normal=beuleH(normal,-vViewPosition,texture(tN2,vRu.xy*.21).r*.010+texture(tN2,vRu.xy*vec2(.10,1.1)).a*.0011);' });
      const lo = new THREE.Mesh(lg, mL); lo.castShadow = lo.receiveShadow = true; basis.add(lo); lo.material.side = THREE.DoubleSide;
      // Pudding
      const nx = 300, ny = 170, pp = [], pf = [], pi = [], tt = []; for (let i = 0; i <= nx; i++) { const x = .03 + 5.95 * i / nx; for (let k = 0; k <= ny; k++) { const w = Math.sqrt(Math.max(.0001, 1 - ab(x) ** 2)) * WB * .985, y = w * (k / ny * 2 - 1), f = fleck(x, y), s = f.T > 0 ? sosse(x, y) : 0; tt.push(f.T); pp.push(x, y, oben(x, y) + f.T + .045 * s * klemm(f.m * 2)); pf.push(s); } }
      for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) { const a = i * (ny + 1) + k; if (Math.max(tt[a], tt[a + 1], tt[a + ny + 1], tt[a + ny + 2]) > 0) pi.push(a, a + ny + 1, a + 1, a + 1, a + ny + 1, a + ny + 2); }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pp), 3)); pg.setAttribute('soss', new THREE.BufferAttribute(new Float32Array(pf), 1)); pg.setIndex(pi); pg.computeVertexNormals();
      const speise = (name, mit) => einbau(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .38, clearcoat: 1, clearcoatRoughness: .10, envMapIntensity: .75, side: THREE.DoubleSide }), { name, vkopf: (mit ? 'attribute float soss;' : '') + 'varying vec3 vRu;varying float vSo;', vert: `vRu=position;vSo=${mit ? 'soss' : '0.'};`, fkopf: 'varying vec3 vRu;varying float vSo;',
        farbe: 'float so=smoothstep(.30,.70,vSo);diffuseColor.rgb=mix(vec3(.118,.040,.0145)*(.85+.3*texture(tN2,vRu.xy*.17).r),vec3(.74,.50,.165),so);', normal: 'normal=beuleH(normal,-vViewPosition,texture(tN2,vRu.xy*.10+vRu.z*.1).r*.035);', glut: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.13,.08);' });
      const mP = speise('pudding', true), mT = speise('tropfen', false), pu = new THREE.Mesh(pg, mP); pu.castShadow = pu.receiveShadow = true; basis.add(pu);
      const wulst = huelle((x, y, z) => rund(rund(ei(x, y, z, [.52, .05, -.17], [.62, .90, .19]), ei(x, y, z, [.02, .05, -.14], [.26, .60, .30]), .3), ei(x, y, z, [.26, -.05, -.40], [.40, .36, .13]), .25) + .05 * fbm(x * 1.6, y * 1.6, z * 1.6, 3), [-.7, -1.25, -.9], [1.4, 1.25, .6], .036, 1.3);
      const wu = new THREE.Mesh(wulst, mT); wu.castShadow = wu.receiveShadow = true; basis.add(wu);
      // Tropfen (Drehkörper, Umriss ändert sich mit der Zeit)
      const tn = this.tn = 64, ts = 40, mach = () => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((tn + 1) * ts * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((tn + 1) * ts * 3), 3)); for (let i = 0; i < tn; i++) for (let k = 0; k < ts; k++) { const a = i * ts + k, b = i * ts + (k + 1) % ts; ix.push(a, b, a + ts, b, b + ts, a + ts); } g.setIndex(ix); const m = new THREE.Mesh(g, mT); m.frustumCulled = false; m.castShadow = true; sc.add(m); return m; };
      this.faden = mach(); this.perle = mach(); this.spitze = new THREE.Object3D(); this.spitze.position.set(-.16, .0, -.22); basis.add(this.spitze);
      this.koerper = (m, r, y0, y1) => { const p = m.geometry.attributes.position.array, n = m.geometry.attributes.normal.array, e = (y1 - y0) / tn; for (let i = 0; i <= tn; i++) { const y = y0 + e * i, q = Math.max(0, r(y)), d = (r(y + e * .3) - r(y - e * .3)) / (e * .6), l = Math.hypot(1, d); for (let k = 0; k < ts; k++) { const a = k / ts * TAU, o = (i * ts + k) * 3; p[o] = Math.cos(a) * q; p[o + 1] = y; p[o + 2] = Math.sin(a) * q; n[o] = Math.cos(a) / l; n[o + 1] = -d / l; n[o + 2] = Math.sin(a) / l; } } m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; };
      // Licht
      const sp = this.sp = new THREE.SpotLight(new THREE.Color(1, .84, .60), 30, 0, .17, .8, 0); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.camera.near = 30; sp.shadow.camera.far = 90; sp.shadow.bias = -.0004; sp.shadow.normalBias = .03; sp.position.set(0, 66, -3); sp.target.position.set(0, 0, 1); sc.add(sp, sp.target);
      const f1 = new THREE.DirectionalLight(new THREE.Color(1, .86, .68), .85); f1.position.set(-10, 10, 24); sc.add(f1); const f2 = new THREE.DirectionalLight(new THREE.Color(.45, .65, 1), .7); f2.position.set(18, 4, 4); sc.add(f2);
      // --- Halle: Spitzbögen hintereinander, im Dunst verschwindend ---
      const wand = (b, h, dick) => { const s = new THREE.Shape(); s.moveTo(-460, -80); s.lineTo(460, -80); s.lineTo(460, 420); s.lineTo(-460, 420); s.closePath(); const l = new THREE.Path(), r = b * 2; l.moveTo(-b, -80); for (let i = 0; i <= 32; i++) { const a = i / 32 * Math.PI / 3; l.lineTo(-b + r - Math.cos(a) * r, h + Math.sin(a) * r); } for (let i = 32; i >= 0; i--) { const a = i / 32 * Math.PI / 3; l.lineTo(b - r + Math.cos(a) * r, h + Math.sin(a) * r); } l.lineTo(b, -80); l.closePath(); s.holes.push(l); return new THREE.ExtrudeGeometry(s, { depth: dick, bevelEnabled: true, bevelSize: 2.4, bevelThickness: 3, bevelSegments: 3 }); };
      const G_DUNST = 'vec3 dunst(vec3 p){vec2 q=(p.xy-vec2(0.,14.))/vec2(120.,120.);float g=exp(-dot(q,q)*.9);return mix(vec3(.006,.012,.026),vec3(.046,.098,.19),g)*(.35+.65*smoothstep(-70.,30.,p.y));}';
      const vert = 'varying vec3 vP,vN;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}';
      const mW = this.mW = new THREE.ShaderMaterial({ uniforms: { ...Film.uK, uKr }, vertexShader: vert, fragmentShader: `varying vec3 vP,vN;uniform float uKr;uniform sampler2D tN2;${G_DUNST}void main(){vec3 N=normalize(vN);float d=length(cameraPosition-vP);float st=texture2D(tN2,vec2(vP.x+vP.z,vP.y)*.0075).r;vec2 fu=abs(fract(vec2((vP.x+vP.z)/46.+step(.5,fract(vP.y/44.))*.5,vP.y/22.))-.5);float fuge=smoothstep(.495,.47,fu.x)*smoothstep(.495,.455,fu.y);
        vec3 L=vec3(0.,-4.,0.)-vP;float l=length(L);L/=l;vec3 H=normalize(vec3(0.,20.,-520.)-vP);vec3 c=vec3(.12,.115,.11)*(.45+1.1*st)*(.74+.26*fuge)*(vec3(1.,.66,.32)*max(dot(N,L)*.8+.2,0.)*uKr*1400./(l*l+900.)+vec3(.22,.40,.75)*1.5*max(dot(N,H)+.12,0.)+vec3(.012,.02,.04));gl_FragColor=vec4(mix(c,dunst(vP),1.-exp(-max(d-80.,0.)*.0034)),1.);}` });
      for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(wand(40 + k * 1.0, 2 + k * 3, 17), mW); m.position.z = -72 - k * 74; sc.add(m); }
      const ende = new THREE.Mesh(new THREE.PlaneGeometry(1400, 900), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: `varying vec3 vP,vN;${G_DUNST}void main(){gl_FragColor=vec4(dunst(vP)*1.15,1.);}` })); ende.position.z = -500; sc.add(ende);
      const bod = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.ShaderMaterial({ uniforms: { ...Film.uK, uKr }, vertexShader: vert, fragmentShader: `varying vec3 vP,vN;uniform float uKr;uniform sampler2D tN2,tNo;${G_DUNST}void main(){float r=length(vP.xz);float st=texture2D(tN2,vP.xz*.008).r;vec2 f=abs(fract(vP.xz/26.)-.5);float fu=smoothstep(.49,.46,max(f.x,f.y));vec3 V=normalize(cameraPosition-vP);vec3 c=vec3(1.,.66,.32)*(.50*smoothstep(15.,7.,r)+.16*exp(-r*r/2600.))*uKr*(.35+.8*st)*(.6+.4*fu)*.35;float sp=pow(max(1.-V.y,0.),4.);c+=vec3(.115,.215,.38)*exp(-vP.x*vP.x/3400.)*sp*(.25+.75*st)*(.5+.5*fu);float d=length(cameraPosition-vP);gl_FragColor=vec4(mix(c,dunst(vP),1.-exp(-max(d-70.,0.)*.0042)),1.);}` })); bod.rotation.x = -Math.PI / 2; bod.position.set(0, -44, -300); sc.add(bod);
      sc.add(Film.staub({ n: 1700, saat: 31, uniforms: { uKr }, zusatz: 'uniform float uKr;' + G_KEGEL, groesse: '.010+.030*aR.x*aR.x*aR.x', ort: `vec3 p=vec3((s.x-.5)*34.,s.y*30.-13.,s.z*34.-16.);float w=t*.10*(r.w-.3);p.xz=mat2(cos(w),-sin(w),sin(w),cos(w))*p.xz;p+=.4*vec3(sin(t*.8+r.x*30.),sin(t*.6+r.y*30.)-.4*(t-${VON})*r.y,cos(t*.7+r.z*30.));return p;`, hell: 'float f=.5+.5*sin(t*(1.5+4.*r.y)+r.z*40.);return vec3(1.,.80,.50)*(kegel(p)*2.6+.05)*uKr*(.4+2.*f*f)+vec3(.2,.32,.6)*.05;' }));
      this.vol = Film.nebel('#include_pack\n'.replace('#include_pack', 'float auspacken(vec4 v){return dot(v,vec4(255./256./16777216.,255./256./65536.,255./256./256.,255./256.));}') + G_KEGEL + `uniform float uKr;uniform mat4 uSM;uniform sampler2D tSch;vec4 nebel(vec3 ro,vec3 rd,float L,float j){vec3 s=vec3(0.);float a=max((14.-ro.z)/rd.z,1.5),b=min((-19.-ro.z)/rd.z,L);if(b>a){float n=26.,h=(b-a)/n;for(float i=0.;i<n;i++){vec3 p=ro+rd*(a+(i+j)*h);float k=kegel(p);if(k>.004){vec4 q=uSM*vec4(p,1.);q.xyz/=q.w;float sch=(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)?step(q.z-.0008,auspacken(texture(tSch,q.xy))):1.;vec3 m=p*vec3(.020,.012,.020)+vec3(uT*.010,uT*.026,.4);float r=texture(tN3,m).r*.6+texture(tN3,m*2.8+.2).g*.4;r=.35+1.6*smoothstep(.36,.66,r);float st=.62+.75*texture(tN2,vec2(atan(p.x,p.z+3.)*.5,.7)).g;s+=vec3(1.,.57,.20)*k*sch*r*st*h*mix(.30,1.7,smoothstep(-13.,15.,p.y));}}s*=.0120*uKr;}return vec4(s,1.);}`, { uKr, uSM, tSch });
      this.z = Schrift.zeile('....32€.....ein benutzter Löffel.....', 98, 700); this.z2 = Film.teile.find((x) => x.id === 'a2');
      this.vorn = Schrift.zeile('....32€.....', 236, 700);
    },
    tropf(t) { // Umriss von Faden und Tropfen
      const u = t - TR, R = .34; let r1, r2 = null, y2 = 0;
      const wachs = stufe(VON - .6, TR, t), ell = .42 + .98 * wachs * wachs;
      if (u < 0) { const hals = .20 * Math.pow(klemm(-u / .55), .8), top = .40; r1 = [(y) => { const k = y + ell, bulb = Math.abs(k) < R ? Math.sqrt(R * R - k * k) : 0, h = y > 0 ? top : top * Math.exp(y / .20) + hals * stufe(-ell - R, -ell, y); return y < -ell ? bulb : maxi(bulb, h, .07); }, .25, -ell - R]; }
      else { const z = .95 * Math.exp(-u * 9) + .34, sp = .40; r1 = [(y) => (y > 0 ? sp : sp * Math.sqrt(Math.max(0, 1 - (y / z) ** 2)) * misch(1, Math.exp(y / .20), Math.exp(-u * 7))), .25, -z]; const s = .62 * Math.exp(-u * 8), q = 1 + .13 * Math.sin(u * 24) * Math.exp(-u * 3.5); r2 = [(y) => { const a = R / Math.sqrt(q), b = R * q; if (y <= 0) return a * Math.sqrt(Math.max(0, 1 - (y / b) ** 2)); const h = b + s; return a * Math.pow(Math.max(0, 1 - (y / h) ** 2), .5 + 2.2 * s) ; }, R * q + s, -R * q]; y2 = -ell - 3.6 * u * u - .22 * u; }
      return { r1, r2, y2 };
    },
    stelle(t, j) {
      const u = t - VON, k = u / 1.8; uKr.value = stufe(-.02, .05, u) * (1 + 1.5 * Math.exp(-u * 8)); this.sp.intensity = 6.8 * uKr.value; this.sp.position.set((j.l1 - .5) * 2.4, 66, -3 + (j.l2 - .5) * 2.4);
      this.neig.rotation.set(-.72 + .03 * Math.sin(u * 1.7), 0, .055 + .02 * Math.sin(u * 1.2)); this.neig.position.y = 1.55 + .12 * Math.sin(u * 1.6); this.dreh.rotation.y = -2.02 + 2.42 * aus(k, 1.75);
      this.kam.position.set(misch(2.0, -1.3, weich(k)), misch(-2.5, -1.5, weich(k)), misch(23.4, 21.2, k)); this.kam.lookAt(misch(.30, -.12, k), misch(-2.55, -2.12, k), 0); this.kam.rotateZ(misch(.012, -.012, k)); this.kam.updateMatrixWorld(); this.neig.updateMatrixWorld(true);
      const o = this.spitze.getWorldPosition(V3()); this.linse.f = V3().copy(o).add(V3(0, 1.6, .2)).applyMatrix4(this.kam.matrixWorldInverse).z * -1;
      const T = this.tropf(t); this.koerper(this.faden, ...T.r1); this.faden.position.copy(o); this.perle.visible = !!T.r2; if (T.r2) { this.koerper(this.perle, ...T.r2); this.perle.position.set(o.x, o.y + T.y2, o.z); }
    },
    vorher(R) { if (this.sp.shadow.map) { tSch.value = this.sp.shadow.map.texture; uSM.value.copy(this.sp.shadow.matrix); } else { R.shadowMap.needsUpdate = true; R.setRenderTarget(Film.rtHaupt); R.render(this.szene, this.kam); tSch.value = this.sp.shadow.map.texture; uSM.value.copy(this.sp.shadow.matrix); } },
    nach(t) { const u = t - VON; return { bel: 1.18, abS: 1 - stufe(34.10, 34.285, t), ab: 1 - stufe(34.16, 34.295, t), blitz: .03 * Math.exp(-u * 20), glanz: .15, glanzweite: .86, vig: .55, streif: [.045 + .22 * Math.exp(-u * 6), .032 + .15 * Math.exp(-u * 6), .015 + .07 * Math.exp(-u * 6)], streifAb: 3, ca: .007 }; },
    schrift(t) {
      const L = this.z, A = this.vorn, u = t - VON, e = weich(aus(u / .46, 1.5)), lauf = misch(.004, .018, u / 1.8), la = .022;
      const x3 = (i) => L.ort[i] + L.w[i] / 2 + lauf * L.px * i - (L.breite + lauf * L.px * (L.Z.length - 1)) / 2, x2 = (i) => A.ort[i] + A.w[i] / 2 + la * A.px * i - (A.breite + la * A.px * 11) / 2;
      L.zeichne({ x: 960, y: 706, lauf, stil: 'gold', je: (i) => { if (i < 12) return { a: 1, auf: 1, dx: (x2(i) - x3(i)) * (1 - e), dy: (1 - e) * (722 - A.px * .35 - 706 + L.px * .35), sk: misch(A.px / L.px, 1, e) }; return auftritt(t, i < 32 ? 32.63 + (i - 12) * .047 : 33.70 + (i - 32) * .09, .40); }, werte: { uStreif: misch(-.2, 1.4, lin(33.65, 34.25, t)), uStreifK: 3.6, uStreifB: .07, uTiefe: .030 / misch(A.px / L.px, 1, e), uFlucht: [.5, .75], uHof: .75 } });
    },
  });
})();
