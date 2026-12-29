'use strict';
// a2 „....32€.....“ – Zwanziger, Zehner und Zwei-Euro-Münze sinken in goldenes Licht; die Münze schlägt bei 31,7 s auf. Maße in cm.
(() => {
  const VON = 30.9, AUF = 31.7, MZ = 5.2; // Aufschlag der Münze
  const G_SCHACHT = `float schacht(vec3 p){float R=mix(12.5,5.,clamp(p.y/55.,0.,1.));float r=length(p.xz-vec2(0.,-11.));return smoothstep(R,R*.30,r);}
    float schein(vec3 p){return .07+schacht(p)*.93;}`;
  const uKr = { value: 1 }, uSp = { value: 1 }, uAuf = { value: -1 };
  Film.teil({
    id: 'a2', von: 30.9, bis: 32.5, teilbilder: 13, verschluss: .5, linse: { r: .34, f: 29 }, schattenTakt: 99,
    bauen() {
      const sc = this.szene = new THREE.Scene(); this.kam = new THREE.PerspectiveCamera(24, 2.39, 1, 200); const oben = this.oben = new THREE.Group(); sc.add(oben);
      const env = Film.umgebung((s, lampe) => {
        Film.himmelskugel(s, 'c=mix(vec3(.010,.012,.018),vec3(.10,.065,.03),smoothstep(-.1,.9,r.y));');
        lampe({ ort: [0, 60, -14], b: 46, h: 46, farbe: [1, .74, .36], kraft: 9, weich: .7 }); lampe({ ort: [-26, 26, 44], b: 36, h: 40, farbe: [1, .80, .50], kraft: 3.4, weich: .6 }); lampe({ ort: [4, -2, 60], b: 130, h: 64, farbe: [1, .74, .42], kraft: 1.25, weich: .85 });
        lampe({ ort: [42, 10, 22], b: 10, h: 50, farbe: [.80, .84, 1], kraft: 1.1, weich: .5 }); lampe({ ort: [-50, 6, -10], b: 8, h: 46, farbe: [1, .78, .4], kraft: 3.2, weich: .5 }); lampe({ ort: [0, 10, -60], b: 60, h: 26, farbe: [1, .7, .3], kraft: 1.1, weich: .9 });
      }, 256); sc.environment = env;
      // --- Scheine: eigene Zeichnung, Papier mit Durchlicht ---
      const T = { uL: { value: V3(0, 52, -26) }, uKr, uSp };
      const machSchein = (tex, b, h, f) => {
        const g = new THREE.PlaneGeometry(b, h, 72, 40), u = { ...Film.uK, ...T, tS: { value: tex }, uB: { value: new THREE.Vector4() }, uFolie: { value: V3(...f) }, uGrB: { value: new THREE.Vector2(b, h) } };
        const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: `varying vec2 vU;varying vec3 vP,vN,vT,vB;uniform vec4 uB;
          vec3 biege(vec2 p){vec2 a=normalize(vec2(.86,.5)),c=vec2(-a.y,a.x);float s=dot(p,a),q=dot(p,c);return vec3(p,uB.x*s*s*.030+uB.y*.55*sin(s*.44+uB.z)+uB.w*q*q*.045+.10*sin(p.y*1.3+uB.z*1.7)*uB.y);}
          void main(){vU=uv;vec3 p=biege(position.xy),a=biege(position.xy+vec2(.05,0.))-p,b=biege(position.xy+vec2(0.,.05))-p;vec3 n=normalize(cross(a,b));vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=normalize(transpose(inverse(mat3(modelMatrix)))*n);vT=mat3(modelMatrix)*vec3(1.,0.,0.);vB=mat3(modelMatrix)*vec3(0.,1.,0.);gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader: `varying vec2 vU;varying vec3 vP,vN,vT,vB;uniform sampler2D tS,tN2,tNo;uniform vec3 uL,uFolie;uniform float uKr,uSp;uniform vec2 uGrB;${G_HILFE}${G_SCHACHT}
          void main(){vec3 P=vP;P.y*=uSp;vec4 kn=texture2D(tNo,vU*vec2(.62,.34)+.17),k2=texture2D(tNo,vU*vec2(1.7,.95)+.4);float fz=(vU.x-.5)*90.,fy=(vU.y-.52)*70.;vec2 kw=(kn.xy-.5)*.62+(k2.xy-.5)*.34;kw.x+=.30*fz*exp(-fz*fz);kw.y+=.16*fy*exp(-fy*fy);vec3 N=normalize(normalize(vN)-vT*kw.x-vB*kw.y);N.y*=uSp;vec3 A=cameraPosition;vec3 V=normalize(A-P);if(uSp<0.)V=normalize(vec3(A.x,-A.y,A.z)-P);if(dot(N,V)<0.)N=-N;vec3 T=texture2D(tS,vU).rgb;float fa=texture2D(tN2,vU*vec2(3.1,1.7)).g;vec3 L=normalize(uL-P);float ra=length(P.xz-vec2(0.,-11.));float d=dot(N,L),k=(.16+1.55*exp(-ra*ra/92.))*uKr;vec3 g=vec3(1.,.70,.36);T=mix(T,vec3(dot(T,vec3(.3,.6,.1))),.10)*(.80+.28*kn.z);
          vec3 c=T*g*(max(d,0.)*1.6+.05)*k*1.2;c+=T*mix(T,vec3(1.),.25)*g*max(-d+.12,0.)*2.5*k*(.72+.5*fa);
          c+=T*(vec3(1.,.80,.56)*.36*pow(max(dot(N,normalize(vec3(-sign(P.x)*.62,.42,.66))),0.),1.6)+vec3(.40,.60,1.)*.13*max(dot(N,normalize(vec3(sign(P.x)*.9,.1,.35))),0.))*uKr;
          vec3 H=normalize(L+V);c+=g*pow(max(dot(N,H),0.),18.)*.30*k;
          float fo=smoothstep(uFolie.x-.002,uFolie.x,vU.x)*smoothstep(uFolie.y,uFolie.y-.002,vU.x);if(fo>0.){vec3 R=reflect(-V,N);float q=R.x*2.3+R.y*3.1+vU.y*2.4;vec3 ir=.55+.45*cos(6.283*(q+vec3(0.,.33,.67)));float gl=pow(.5+.5*sin(R.y*5.+R.x*3.+1.),4.);c=mix(c,(vec3(.55,.5,.42)*.4+ir*.5)*(.22+1.9*gl)*uKr*g,fo*.88);}
          float rand=max(abs(vU.x-.5)*2.,1.-(1.-abs(vU.y-.5)*2.)*uGrB.y/uGrB.x);c*=mix(1.,1.25,smoothstep(.985,1.,rand));gl_FragColor=vec4(c,1.);}` });
        const n = new THREE.Mesh(g, m); n.frustumCulled = false; oben.add(n); return n;
      };
      this.s20 = machSchein(banknote('20', { h: 208, d: 224 }, 'besen', 71), 13.3, 7.2, [.905, .945, 0]);
      this.s10 = machSchein(banknote('10', { h: 8, d: 350 }, 'loeffel', 72), 12.7, 6.7, [.905, .945, 0]);
      // --- Münze ---
      const mz = this.muenze = new THREE.Group(), R = 1.42, H = .25, pr = muenzbild(), mM = new THREE.MeshStandardMaterial({ metalness: 1, roughness: .27, map: pr.farbe, normalMap: pr.normal, roughnessMap: pr.rau, envMapIntensity: 1.5 }); mM.normalScale.set(1.15, 1.15);
      const seite = einbau(new THREE.MeshStandardMaterial({ color: new THREE.Color(.80, .78, .73), metalness: 1, roughness: .3, envMapIntensity: 1.35 }), { name: 'riffel', vkopf: 'varying vec3 vRu;', vert: 'vRu=position;', fkopf: 'varying vec3 vRu;', normal: 'float rw=atan(vRu.y,vRu.x);normal=beule(normal,vec3(-sin(rw),cos(rw),0.)*cos(rw*150.),.55);' });
      for (const k of [1, -1]) { const s = new THREE.Mesh(new THREE.CircleGeometry(R - .012, 96), mM); s.position.z = k * H / 2; if (k < 0) s.rotation.y = Math.PI; mz.add(s); const w = new THREE.Mesh(new THREE.TorusGeometry(R - .025, .028, 10, 128), new THREE.MeshStandardMaterial({ color: new THREE.Color(.82, .80, .75), metalness: 1, roughness: .2, envMapIntensity: 1.5 })); w.position.z = k * (H / 2 - .012); mz.add(w); }
      const cy = new THREE.CylinderGeometry(R, R, H - .02, 220, 1, true); cy.rotateX(Math.PI / 2); mz.add(new THREE.Mesh(cy, seite)); oben.add(mz);
      const kl = this.kl = new THREE.SpotLight(new THREE.Color(1, .76, .42), 14, 0, .5, .9, 0); kl.position.set(3, 52, -24); kl.target.position.set(0, 0, 0); sc.add(kl, kl.target); const vl = new THREE.DirectionalLight(new THREE.Color(1, .84, .6), 1.1); vl.position.set(-12, 14, 26); sc.add(vl);
      // --- Boden: nasser schwarzer Stein, gespiegeltes Bild, Wellenring vom Aufschlag ---
      this.rtSp = Film.ziel(Film.b, Film.h, THREE.HalfFloatType, { depthBuffer: true });
      const bo = this.boden = new THREE.Mesh(new THREE.PlaneGeometry(400, 260), new THREE.ShaderMaterial({ uniforms: { ...Film.uK, tSp: { value: this.rtSp.texture }, uGr: Film.uV.uGr, uKr, uAuf, uZ: this.uZ = { value: new THREE.Vector2() } }, vertexShader: 'varying vec3 vP;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `varying vec3 vP;uniform sampler2D tSp,tNo,tN2;uniform vec2 uGr,uZ;uniform float uKr,uAuf,uT;${G_HILFE}${G_SCHACHT}
          void main(){vec3 V=normalize(cameraPosition-vP);vec4 a=texture2D(tNo,vP.xz*.035),b=texture2D(tNo,vP.zx*.12+.3);vec2 n=(a.xy-.5)*.055+(b.xy-.5)*.035;float nass=smoothstep(.36,.60,a.z*.6+b.z*.4);n*=mix(1.5,.35,nass);
            vec2 d=vP.xz-vec2(0.,${MZ});float r=length(d);if(uAuf>0.){float w=0.;for(float i=0.;i<2.;i++){float T=uAuf-i*.13;if(T>0.){float c=r-T*6.5;w+=sin(c*4.2)*exp(-c*c*.55)*exp(-T*1.7)/(1.+r*.22)*(1.-.45*i);}}n+=d/max(r,.05)*w*.115;}
            float nv=max(V.y,0.02);vec2 uv=gl_FragCoord.xy/uGr;vec2 q=n*vec2(.42,1.5)*mix(1.,.5,smoothstep(20.,80.,length(cameraPosition-vP)))+uZ*mix(2.6,.6,nass);vec3 sp=texture2D(tSp,clamp(uv+q,.001,.999)).rgb;
            float f=.035+.965*pow(1.-nv,5.);f=mix(f*.35,f,nass);vec3 st=mix(vec3(.010,.010,.012),vec3(.045,.036,.028),b.z)*mix(1.3,.55,nass);float k=schacht(vP);vec3 g=vec3(1.,.62,.25);
            vec3 c=st*g*(k*6.5+.05)*uKr;vec3 N=normalize(vec3(-n.x*6.,1.,-n.y*6.)),L=normalize(vec3(0.,30.,-26.)-vP),H=normalize(L+V);c+=g*pow(max(dot(N,H),0.),180.)*nass*2.2*uKr;c+=g*k*.05*uKr*nass;
            c+=sp*f*.62;c*=smoothstep(130.,50.,length(vP));gl_FragColor=vec4(c,1.);}` })); bo.rotation.x = -Math.PI / 2; sc.add(bo);
      // --- Goldstaub ---
      const kopf = 'uniform float uKr,uAuf;' + G_SCHACHT;
      sc.add(Film.staub({ n: 2300, saat: 21, uniforms: { uKr, uAuf }, zusatz: kopf, groesse: '.012+.045*aR.x*aR.x*aR.x', ort: 'vec3 p=vec3((s.x-.5)*46.,s.y*20.-.2,s.z*52.-30.);p.y=mod(p.y-(t-30.9)*(.35+1.4*r.w),20.);p+=.35*vec3(sin(t*.9+r.x*30.),sin(t*.7+r.y*30.),cos(t*.8+r.z*30.));return p;', hell: 'float f=.45+.55*sin(t*(2.+5.*r.y)+r.z*40.);return vec3(1.,.60,.22)*(schacht(p)*3.6+.10)*uKr*(.35+2.2*f*f)*smoothstep(0.,.5,p.y);' }));
      sc.add(Film.staub({ n: 420, saat: 22, uniforms: { uKr, uAuf }, zusatz: kopf, kern: .9, groesse: '.008+.022*aR.z*aR.z', ort: `float a=max(t-${AUF}-r.w*.02,0.);float w=s.x*6.2832;vec3 d=vec3(cos(w),.25+1.1*s.y*s.y,sin(w));float v=4.+22.*s.z*s.z;vec3 p=vec3(0.,.05,${MZ})+d*v*(1.-exp(-3.6*a))/3.6;p.y=max(.02,p.y-1.6*a*a);return p;`, hell: `float a=t-${AUF}-r.w*.02;if(a<0.)return vec3(0.);float l=.35+.75*r.x;return mix(vec3(1.,.42,.08),vec3(1.,.80,.42),exp(-a*3.))*42.*exp(-a/l*2.2)*(.6+.4*sin(t*40.+r.y*60.));` }));
      this.vol = Film.nebel(G_SCHACHT + `uniform float uKr;vec4 nebel(vec3 ro,vec3 rd,float L,float j){float a=max((16.-ro.z)/rd.z,2.),b=min((-34.-ro.z)/rd.z,L);vec3 s=vec3(0.);if(b>a){float n=20.,h=(b-a)/n;for(float i=0.;i<n;i++){vec3 p=ro+rd*(a+(i+j)*h);float k=schacht(p);vec3 q=p*vec3(.016,.010,.016)+vec3(uT*.012,uT*.02,.1);float r=texture(tN3,q).r*.6+texture(tN3,q*2.9+.4).g*.4;r=.30+1.7*smoothstep(.36,.66,r);float st=.70+.55*texture(tN2,vec2(atan(p.x,p.z+11.)*.42,.3)).g;s+=mix(vec3(.09,.14,.27)*.16,vec3(1.,.55,.185)*st,k)*r*h*(k+.12)*(.45+.55*smoothstep(-1.,16.,p.y));}s*=.0150*uKr;}return vec4(s,1.);}`, { uKr });
      this.z = Schrift.zeile('....32€.....', 236, 700);
    },
    stelle(t, j) {
      const u = t - VON, kr = (1 + 1.1 * Math.exp(-u * 9)) * stufe(-.02, .05, u) * (1 + .35 * Math.exp(-Math.max(0, t - AUF) * 6) * stufe(AUF - .01, AUF + .03, t)); uKr.value = kr; uAuf.value = t - AUF;
      const fall = (A, T0, v) => A * Math.exp(-u / T0) - v * u;
      const n = (m, x, y, z, ph, o) => { m.position.set(x + .8 * Math.sin(u * 1.9 + ph) + (o.x || 0) * u, y, z); m.rotation.set(o.nick + .20 * Math.sin(u * 2.1 + ph * 1.7), o.gier + .26 * Math.sin(u * 1.55 + ph), o.roll + .13 * Math.cos(u * 1.9 + ph)); m.material.uniforms.uB.value.set(.55 + .5 * Math.sin(u * 2.4 + ph), .75 + .35 * Math.sin(u * 1.7 + ph * 2.), u * 3.2 + ph, .35 * Math.sin(u * 2 + ph)); };
      n(this.s20, -11.3, 6.95 + fall(6.8, .20, .95), -13.5, .4, { nick: -.20, gier: .30, roll: .10, x: .25 }); n(this.s10, 11.3, 6.75 + fall(10.5, .22, .80), -12.0, 2.3, { nick: -.18, gier: -.34, roll: -.13, x: -.2 });
      // Münze: taumelt, trifft auf der Kante auf, dreht sich langsam zum Betrachter
      const m = this.muenze, a = t - AUF, R = 1.42; if (a < 0) { const h = -a; m.position.set(-.35 * h, R + 13.5 * h * h * 1.1 + 9.0 * h, MZ - 1.2 * h); m.rotation.set(-h * 9.4, -1.25 - h * 2.0, h * .9, 'YXZ'); }
      else { const h1 = .30, hop = a < h1 ? 1.5 * 4 * (a / h1) * (1 - a / h1) * .30 : a < .44 ? .10 * 4 * ((a - h1) / .14) * (1 - (a - h1) / .14) : 0; m.position.set(.0, R + hop, MZ); m.rotation.set(-.05 * Math.exp(-a * 3) * Math.sin(a * 26), -1.25 + (1.25 + Math.PI * 2 + .30) * (1 - Math.exp(-a * 5.2)) - .42 * a, .03 * Math.exp(-a * 4) * Math.sin(a * 31), 'YXZ'); }
      const st = Math.exp(-Math.max(0, a) * 9) * (a > 0 ? 1 : 0); const kz = misch(31.4, 28.9, u / 1.6); this.kam.position.set(misch(-1.3, 1.0, weich(u / 1.6)) + st * .08 * Math.sin(a * 95), 2.5 + st * .08 * Math.cos(a * 80), kz); this.kam.lookAt(this.kam.position.x * .35, 2.5 - (kz + 10) * .040, -10); this.linse.f = kz - MZ + 3.2;
      this.uZ.value.set((j.l1 - .5) * .006, (j.l2 - .5) * .034);
    },
    vorher(R) { // Spiegelbild: alles über dem Boden gekippt zeichnen
      this.oben.scale.y = -1; uSp.value = -1; this.oben.updateMatrixWorld(true); this.boden.visible = false; R.setRenderTarget(this.rtSp); R.setClearColor(0, 1); R.clear(); const v = []; this.szene.children.forEach((c) => { if (c.isPoints) { v.push(c); c.visible = false; } }); R.render(this.szene, this.kam); v.forEach((c) => { c.visible = true; }); this.boden.visible = true; this.oben.scale.y = 1; uSp.value = 1; this.oben.updateMatrixWorld(true);
    },
    nach(t) { const u = t - VON, a = t - AUF, st = a > 0 ? Math.exp(-a * 9) : 0; return { bel: 1.12, kalt: .5, abS: 1 - stufe(32.32, 32.49, t), blitz: .035 * Math.exp(-u * 18), glanz: .15 + .06 * st, glanzweite: .86, vig: .55, streif: [.16 + .4 * st, .10 + .25 * st, .035 + .08 * st], streifAb: 1.4, ca: .007 }; },
    plan: [30.93, 30.98, 31.03, 31.08, 31.06, 31.24, 31.70, 31.96, 32.05, 32.14, 32.23, 32.32],
    schrift(t) { this.z.zeichne({ x: 960, y: 722, lauf: misch(.006, .022, (t - VON) / 1.6), stil: 'gold', je: (i) => auftritt(t, this.plan[i], .36), werte: { uStreif: misch(-.1, 1.3, lin(31.68, 32.35, t)), uStreifK: 4, uStreifB: .08, uTiefe: .030, uFlucht: [.5, .75], uHof: .75 } }); },
  });

  // Erfundene Geldscheine: Linienmuster, große Zahl, Medaillon mit Besen bzw. Löffel
  function banknote(zahl, f, bild, saat) {
    const B = 2048, H = 1109, c = document.createElement('canvas'); c.width = B; c.height = H; const x = c.getContext('2d'), z = Zufall(saat), hs = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;
    x.fillStyle = '#f3ecdc'; x.fillRect(0, 0, B, H); const g = x.createLinearGradient(0, 0, B, H * .4); g.addColorStop(0, hs(f.h, 58, 62)); g.addColorStop(.45, hs(f.d, 48, 82)); g.addColorStop(.75, hs(f.h, 52, 70)); g.addColorStop(1, hs(f.d, 60, 60)); x.fillStyle = g; x.fillRect(34, 34, B - 68, H - 68);
    x.save(); x.beginPath(); x.rect(34, 34, B - 68, H - 68); x.clip();
    for (let k = 0; k < 46; k++) { x.beginPath(); x.strokeStyle = hs(k % 2 ? f.h : f.d, 60, 36, .34); x.lineWidth = 2; for (let i = 0; i <= 260; i++) { const u = i / 260, X = u * B, Y = H * (.5 + .46 * Math.sin(u * 6.6 + k * .137) * Math.cos(u * 2.1 + k * .05) + .05 * Math.sin(u * 25 + k * .4)); i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
    const rose = (cx, cy, r, n, m, fa) => { for (let k = 0; k < m; k++) { x.beginPath(); x.strokeStyle = fa; x.lineWidth = 2; for (let i = 0; i <= 420; i++) { const a = i / 420 * TAU, q = r * (.62 + .36 * Math.cos(n * a + k * TAU / m)) * (1 + .05 * Math.cos(3 * n * a)); const X = cx + Math.cos(a) * q, Y = cy + Math.sin(a) * q; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); } };
    rose(B * .335, H * .5, H * .56, 9, 12, hs(f.d, 65, 34, .34)); rose(B * .735, H * .5, H * .49, 14, 9, hs(f.h, 70, 30, .36));
    // Medaillon
    const mx = B * .735, my = H * .5, mr = H * .325; x.fillStyle = hs(f.d, 42, 90); x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.fill(); x.save(); x.clip(); x.strokeStyle = hs(f.h, 55, 34, .55); x.lineWidth = 2.4; for (let i = 0; i < 150; i++) { const a = i / 150 * TAU; x.beginPath(); x.moveTo(mx + Math.cos(a) * mr * .1, my + Math.sin(a) * mr * .1); x.lineTo(mx + Math.cos(a) * mr, my + Math.sin(a) * mr); x.stroke(); } x.restore();
    x.lineWidth = 13; x.strokeStyle = hs(f.h, 62, 26); x.beginPath(); x.arc(mx, my, mr, 0, TAU); x.stroke(); x.lineWidth = 4; x.beginPath(); x.arc(mx, my, mr * 1.08, 0, TAU); x.stroke(); for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; x.beginPath(); x.arc(mx + Math.cos(a) * mr * 1.15, my + Math.sin(a) * mr * 1.15, 7, 0, TAU); x.fillStyle = hs(f.h, 62, 30); x.fill(); }
    x.save(); x.translate(mx, my); x.rotate(.62); x.fillStyle = hs(f.h, 66, 19); x.strokeStyle = hs(f.d, 40, 93); x.lineWidth = 9; x.lineJoin = 'round';
    if (bild === 'besen') { x.beginPath(); x.rect(-13, -mr * .92, 26, mr * 1.2); x.stroke(); x.fill(); x.beginPath(); x.moveTo(-34, mr * .20); x.lineTo(34, mr * .20); x.lineTo(112, mr * .86); x.quadraticCurveTo(0, mr * .98, -112, mr * .86); x.closePath(); x.stroke(); x.fill(); x.strokeStyle = hs(f.d, 45, 86); x.lineWidth = 5; for (let i = -5; i <= 5; i++) { x.beginPath(); x.moveTo(i * 6, mr * .27); x.lineTo(i * 19, mr * .86); x.stroke(); } x.lineWidth = 8; x.beginPath(); x.moveTo(-42, mr * .31); x.lineTo(42, mr * .31); x.moveTo(-54, mr * .41); x.lineTo(54, mr * .41); x.stroke(); }
    else { x.beginPath(); x.ellipse(0, mr * .50, 72, 112, 0, 0, TAU); x.stroke(); x.fill(); x.beginPath(); x.moveTo(-13, mr * .3); x.lineTo(-24, -mr * .74); x.quadraticCurveTo(0, -mr * .93, 24, -mr * .74); x.lineTo(13, mr * .3); x.closePath(); x.stroke(); x.fill(); x.strokeStyle = hs(f.d, 45, 86); x.lineWidth = 6; x.beginPath(); x.ellipse(-4, mr * .52, 48, 84, 0, .5, 2.7); x.stroke(); }
    x.restore();
    // Zahlen
    const zahlen = (s, X, Y, px, al) => { x.font = `900 ${px}px Cinzel`; x.textAlign = al; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.strokeStyle = '#fbf6e8'; x.lineWidth = px * .085; x.strokeText(s, X, Y); const q = x.createLinearGradient(0, Y - px * .7, 0, Y); q.addColorStop(0, hs(f.h, 72, 30)); q.addColorStop(1, hs(f.h, 78, 14)); x.fillStyle = q; x.fillText(s, X, Y); };
    zahlen(zahl, B * .335, H * .735, H * .72, 'center'); zahlen(zahl + '€', B * .885, H * .205, H * .135, 'right'); zahlen(zahl + '€', 92, H * .93, H * .12, 'left');
    x.fillStyle = '#cfc6b4'; x.fillRect(B * .905, 34, B * .04, H - 68); x.strokeStyle = hs(f.h, 60, 28); x.lineWidth = 9; x.strokeRect(56, 56, B - 112, H - 112); x.lineWidth = 3; x.strokeRect(74, 74, B - 148, H - 148);
    x.restore(); for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${z() < .5 ? '60,45,30' : '255,250,235'},${z() * .10})`; x.fillRect(z() * B, z() * H, 1 + z() * 5, 1 + z() * 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
  }
  // Münze: silberner Ring, goldener Kern, große 2, Perlenkranz
  function muenzbild() {
    const N = 1024, mach = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c.getContext('2d', { willReadFrequently: true }); }, kreis = (x, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(N / 2, N / 2, r * N / 2, 0, TAU); x.fill(); };
    const h = mach(); h.fillStyle = '#000'; h.fillRect(0, 0, N, N); kreis(h, 1, 'rgb(205,205,205)'); kreis(h, .925, 'rgb(88,88,88)'); kreis(h, .70, 'rgb(150,150,150)'); kreis(h, .675, 'rgb(98,98,98)'); h.fillStyle = 'rgb(190,190,190)'; for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; h.save(); h.translate(N / 2 + Math.cos(a) * N * .405, N / 2 + Math.sin(a) * N * .405); h.rotate(a + .6); h.beginPath(); h.ellipse(0, 0, 24, 9.5, 0, 0, TAU); h.fill(); h.restore(); }
    h.strokeStyle = 'rgb(118,118,118)'; h.lineWidth = 3; for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; h.beginPath(); h.moveTo(N / 2 + Math.cos(a) * N * .15, N / 2 + Math.sin(a) * N * .15); h.lineTo(N / 2 + Math.cos(a) * N * .325, N / 2 + Math.sin(a) * N * .325); h.stroke(); }
    h.font = `900 ${N * .60}px Cinzel`; h.textAlign = 'center'; h.fillStyle = h.strokeStyle = 'rgb(222,222,222)'; h.lineWidth = 16; h.lineJoin = 'round'; h.strokeText('2', N / 2, N * .708); h.fillText('2', N / 2, N * .708);
    const D = h.getImageData(0, 0, N, N).data, H = new Float32Array(N * N), z = Zufall(5); for (let i = 0; i < N * N; i++) H[i] = D[i * 4] / 255; const W = weichzeichnen(H, N, N, 2.6), n = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
    const kratz = mach(); kratz.fillStyle = '#808080'; kratz.fillRect(0, 0, N, N); for (let i = 0; i < 900; i++) { kratz.strokeStyle = z() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.16)'; kratz.lineWidth = .8 + z() * 1.4; const a = z() * TAU, X = z() * N, Y = z() * N, l = 20 + z() * 160; kratz.beginPath(); kratz.moveTo(X, Y); kratz.quadraticCurveTo(X + Math.cos(a) * l * .5 + z() * 14, Y + Math.sin(a) * l * .5, X + Math.cos(a) * l, Y + Math.sin(a) * l); kratz.stroke(); } const K = kratz.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, l = y * N + Math.max(0, x - 1), q = y * N + Math.min(N - 1, x + 1), o = Math.max(0, y - 1) * N + x, u = Math.min(N - 1, y + 1) * N + x; const gx = (W[q] - W[l]) * 10 + (K[q * 4] - K[l * 4]) / 255 * .5, gy = (W[u] - W[o]) * 10 + (K[u * 4] - K[o * 4]) / 255 * .5, m = 1 / Math.hypot(gx, gy, 1); const Y = (N - 1 - y) * N + x; n[Y * 4] = 127.5 - gx * m * 127; n[Y * 4 + 1] = 127.5 + gy * m * 127; n[Y * 4 + 2] = 127.5 + m * 127; n[Y * 4 + 3] = 255; r[Y * 4 + 1] = 255 * klemm(.72 + (H[i] < .42 ? .5 : 0) + (K[i * 4] / 255 - .5) * .8); r[Y * 4 + 2] = 255; r[Y * 4 + 3] = 255; }
    const f = mach(); kreis(f, 1, 'rgb(226,224,218)'); kreis(f, .69, 'rgb(250,205,112)');
    const tx = (d) => { const t = new THREE.DataTexture(d, N, N); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }, fa = new THREE.CanvasTexture(f.canvas); fa.colorSpace = THREE.SRGBColorSpace; return { normal: tx(n), rau: tx(r), farbe: fa };
  }
})();
