'use strict';
// a1 „... Zigarettenasche.....“ – Nahaufnahme: Glut, lange Asche bricht bei 28,8 s ab, zerfällt, schwebt durch den Lichtstrahl. Maße in cm.
(() => {
  const TB = 28.8, GLUT = [.55, .36, 0], SA = [-6.3, 4.0, -2.9], SB = [.10, -.02, 0];
  const G_STRAHL = `const vec3 SA=vec3(${SA}),SB=vec3(${SB});float strahl(vec3 p){vec3 d=normalize(SB-SA),q=p-SA;float h=dot(q,d),r=length(q-d*h),R=h*.105;return smoothstep(R,R*.42,r)*step(0.,h);}`;
  const uGl = { value: 1 }, uSt = { value: 1 }, uWeg = { value: 0 };
  const glut = (t) => { // Helligkeit der Glut
    const f = 1 + .10 * Math.sin(t * 9.1) + .07 * Math.sin(t * 23.7 + 1) + .05 * Math.sin(t * 41);
    return f * (stufe(28.46, 28.78, t) * .62 + 1.25 * Math.exp(-Math.max(0, t - TB) * 3.2) * stufe(TB - .03, TB + .02, t) + .38 * stufe(TB, TB + .1, t));
  };
  Film.teil({
    id: 'a1', von: 28.5, bis: 30.9, teilbilder: 14, verschluss: .5, linse: { r: .17, f: 8.75 },
    bauen() {
      const sc = this.szene = new THREE.Scene(), z = Zufall(411); this.kam = new THREE.PerspectiveCamera(14.6, 2.39, 1, 40);
      sc.environment = Film.umgebung((s, lampe) => { lampe({ ort: [-6, 7, -7], b: 5, h: 5, farbe: [.6, .78, 1], kraft: 5, weich: .8 }); lampe({ ort: [7, 1, 5], b: 8, h: 8, farbe: [.25, .4, .7], kraft: .25, weich: 1 }); lampe({ ort: [-7, -1, 7], b: 9, h: 9, farbe: [.3, .45, .8], kraft: .22, weich: 1 }); }, 128);
      const basis = new THREE.Group(); basis.position.set(...GLUT); basis.rotation.set(.0, .30, .075, 'YZX'); basis.updateMatrixWorld(true); const M0 = basis.matrixWorld.clone(), N0 = new THREE.Matrix3().getNormalMatrix(M0); sc.add(basis);
      const biegen = (x, y) => y - .072 * Math.max(0, -x) ** 2;
      // Licht
      const sp = this.sp = new THREE.SpotLight(new THREE.Color(.72, .85, 1), 30, 0, .2, .9, 0); sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.camera.near = 3; sp.shadow.camera.far = 14; sp.shadow.bias = -.0006; sp.shadow.normalBias = .004; sp.shadow.radius = 2; sp.target.position.set(...SB); sc.add(sp, sp.target);
      const fuell = new THREE.DirectionalLight(new THREE.Color(.62, .76, 1), 1.05); fuell.position.set(-3, 2.5, 6); sc.add(fuell);
      const seite = new THREE.DirectionalLight(new THREE.Color(1, .72, .45), .30); seite.position.set(6, -1, 2); sc.add(seite);
      this.p1 = new THREE.PointLight(new THREE.Color(1, .33, .07), 1, 0, 2); this.p1.position.set(.22, .22, .72); this.p2 = new THREE.PointLight(new THREE.Color(1, .3, .06), 1, 0, 2); this.p2.position.set(.35, -.32, .15); sc.add(this.p1, this.p2);

      // --- Asche: unregelmäßige Brocken (Zellen um Zufallspunkte), die lückenlos aneinanderpassen ---
      const LA = 2.05, R = .385, P = []; for (let x = .0; x > -LA; x -= .115 + z() * .05) { const n = 5 + (z() * 3 | 0), a0 = z() * TAU; for (let i = 0; i < n; i++) { const a = a0 + (i + z() * .6) / n * TAU, r = i === 0 ? z() * .08 : .16 + z() * .16; P.push([klemm(x + (z() - .5) * .10, -LA + .02, .0), Math.cos(a) * r, Math.sin(a) * r]); } }
      const ico = kugelnetz(10), SX = 1.45, zell = this.zell = [];
      const mAsche = einbau(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .96, envMapIntensity: .8 }), {
        name: 'asche', uniforms: { uGl, uWeg }, vkopf: 'attribute vec3 ruhe;attribute float aussen;varying vec3 vRu;varying float vAu;', vert: 'vRu=ruhe;vAu=aussen;', fkopf: 'uniform float uGl,uWeg;varying vec3 vRu;varying float vAu;float ag(vec3 p){return texture(tN3,p*.62).r*.45+texture(tN3,p*1.9).a*.35+texture(tN3,p*3.7+.3).b*.2;}',
        farbe: 'float n=ag(vRu);float ring=texture(tN2,vec2(vRu.x*1.35,atan(vRu.y,vRu.z)*.16)).g;float hell=smoothstep(.30,.68,n*.7+ring*.3);vec3 grau=mix(vec3(.17,.17,.175),vec3(.70,.70,.69),hell);grau=mix(grau*.55,grau,vAu);grau*=mix(1.,.38,smoothstep(.56,.70,texture(tN3,vRu*1.1+.5).b)*vAu);diffuseColor.rgb=grau;',
        normal: 'normal=beuleH(normal,-vViewPosition,n*.075+ring*.02);',
        glut: 'float hz=smoothstep(-.62,.02,vRu.x)*mix(1.,.55,vAu);float hn=texture(tN3,vRu*.9+vec3(0.,uT*.06,0.)).r;float warm=hz*smoothstep(.40,.72,hn+hz*.12)*exp(-uWeg*1.15);totalEmissiveRadiance+=(vec3(1.,.16,.015)*1.5*warm+vec3(1.,.42,.08)*4.*warm*warm*warm)*uGl;' });
      const vw = (x, y, w, s) => fbm(x * s + 3.1, y * s, w * s, 3);
      for (let i = 0; i < P.length; i++) {
        const s = P[i], pos = [], ruhe = [], au = [];
        for (let k = 0; k < ico.p.length; k += 3) {
          const dx = ico.p[k], dy = ico.p[k + 1], dz = ico.p[k + 2]; let t = 9, aussen = 0;
          for (let j = 0; j < P.length; j++) if (j !== i) { const q = P[j], ex = (q[0] - s[0]) * SX, ey = q[1] - s[1], ez = q[2] - s[2], den = dx * ex + dy * ey + dz * ez; if (den > 1e-6) { const u = (ex * ex + ey * ey + ez * ez) / 2 / den; if (u < t) t = u; } }
          const A = dy * dy + dz * dz, B = s[1] * dy + s[2] * dz, C = s[1] * s[1] + s[2] * s[2] - R * R, u = A > 1e-9 ? (-B + Math.sqrt(Math.max(0, B * B - A * C))) / A : 9; if (u < t) { t = u; aussen = 1; }
          const vx = dx / SX; if (vx > 0) { const e = (.03 - s[0]) / vx; if (e < t) { t = e; aussen = 0; } } else if (vx < 0) { const e = (-LA - s[0]) / vx; if (e < t) { t = e; aussen = .6; } }
          t *= .985; let x = s[0] + vx * t, y = s[1] + dy * t, w = s[2] + dz * t; ruhe.push(x, y, w); au.push(aussen);
          // gemeinsame Verwerfung (gleich für Nachbarn, damit Bruchflächen passen) und raue Außenhaut
          const a1 = vw(x, y, w, 4.2) * .10 + vw(x, y, w, 13) * .040, a2 = vw(x + 9, y, w, 4.2) * .085 + vw(x + 9, y, w, 13) * .040, a3 = vw(x, y + 9, w, 4.2) * .085 + vw(x, y + 9, w, 13) * .04, rr = 1 + aussen * (fbm(x * 9, y * 3, w * 3, 3) * .13 + fbm(x * 26, y * 5, w * 5, 2) * .055); x += a1; y = (y + a2) * rr; w = (w + a3) * rr;
          pos.push(x, biegen(x, y), w);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('ruhe', new THREE.BufferAttribute(new Float32Array(ruhe), 3)); g.setAttribute('aussen', new THREE.BufferAttribute(new Float32Array(au), 1)); g.setIndex(ico.i); g.applyMatrix4(M0);
        const c = V3(s[0], biegen(s[0], s[1]), s[2]).applyMatrix4(M0); g.translate(-c.x, -c.y, -c.z); g.computeVertexNormals();
        const m = new THREE.Mesh(g, mAsche); m.castShadow = m.receiveShadow = true; m.position.copy(c); sc.add(m); zell.push({ m, c, x: s[0], r: [z(), z(), z(), z(), z(), z(), z(), z()] });
      }
      // Bruchgruppen
      const gr = this.gruppen = []; let x = .1; const enden = [-.34, -.72, -1.12, -1.55, -9]; for (const e of enden) { const L = zell.filter((c) => c.x <= x && c.x > e); x = e; if (L.length) { const m = V3(); L.forEach((c) => m.add(c.c)); m.multiplyScalar(1 / L.length); const g = { L, m, r: [z(), z(), z(), z(), z(), z()], t: TB + .30 + z() * .30 }; L.forEach((c) => { c.g = g; c.t = g.t + .12 + z() * .95; }); gr.push(g); } }
      gr[0].t = TB + .16; gr[gr.length - 1].t = TB + .62;
      const H = V3(-.02, -.36, 0).applyMatrix4(M0), achse = V3(.12, .1, 1).normalize();
      const Q = (a, w) => new THREE.Quaternion().setFromAxisAngle(a, w);
      const saeule = (t) => { const u = Math.max(0, t - TB), f = Math.max(0, u - .10); return { q: Q(achse, .16 * u + .30 * u * u), d: V3(-.05 * f, -.42 * f * f - .05 * f, .10 * f) }; };
      const punktS = (w, t) => { const s = saeule(t); return w.clone().sub(H).applyQuaternion(s.q).add(H).add(s.d); };
      const drehung = (r, st) => { const v = V3(r[0] - .5, r[1] - .5, r[2] - .5).normalize(); return { v, w: st * (.4 + r[3]) }; };
      for (const g of gr) { const e = 1e-3; g.p0 = punktS(g.m, g.t); g.v = g.p0.clone().sub(punktS(g.m, g.t - e)).multiplyScalar(1 / e); g.v.add(V3((g.r[0] - .5) * .16, (g.r[1] - .5) * .05, (g.r[2] - .3) * .22)); g.q0 = saeule(g.t).q; g.w = drehung(g.r, .55); g.a = .62 + .3 * g.r[4]; }
      const lageG = this.lageG = (g, t) => { if (t <= g.t) { const s = saeule(t); return { q: s.q, f: (w) => punktS(w, t) }; } const u = t - g.t, q = Q(g.w.v, g.w.w * u).multiply(g.q0), p = g.p0.clone().addScaledVector(g.v, u); p.y -= g.a * u * u * .5; return { q, f: (w) => w.clone().sub(g.m).applyQuaternion(q).add(p) }; };
      for (const c of zell) { const e = 1e-3, L = lageG(c.g, c.t); c.p0 = L.f(c.c); c.v = c.p0.clone().sub(lageG(c.g, c.t - e).f(c.c)).multiplyScalar(1 / e); const a = c.p0.clone().sub(L.f(c.g.m)).normalize(); c.v.addScaledVector(a, .10 + .20 * c.r[4]).add(V3((c.r[5] - .5) * .2, (c.r[6] - .5) * .12, (c.r[7] - .4) * .3)); c.q0 = L.q; c.w = drehung(c.r, 1.5); c.a = .45 + .5 * c.r[4]; }
      const lageZ = this.lageZ = (c, t) => { if (t <= c.t) { const L = lageG(c.g, t); return { p: L.f(c.c), q: L.q }; } const u = t - c.t, q = Q(c.w.v, c.w.w * u).multiply(c.q0), p = c.p0.clone().addScaledVector(c.v, u); p.y -= c.a * u * u * .5; return { p, q }; };

      // --- Glutkegel, erst nach dem Bruch frei ---
      const kegel = huelle((a, b, c) => ei(a, b, c, [-.02, 0, 0], [.50, .365, .365]) + .11 * fbm(a * 5, b * 5, c * 5, 4) + .02 * fbm(a * 19, b * 19, c * 19, 2), [-.66, -.46, -.46], [.16, .46, .46], .0135, 1.5);
      const mGlut = einbau(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95 }), { name: 'glut', uniforms: { uGl, uWeg }, vkopf: 'varying vec3 vRu;', vert: 'vRu=position;', fkopf: 'uniform float uGl,uWeg;varying vec3 vRu;',
        farbe: 'float a1=texture(tN3,vRu*.95+vec3(uT*.035,0.,0.)).r,a2=texture(tN3,vRu*2.6+vec3(0.,uT*.05,0.)).b;float hz=a1*.62+a2*.38+.10*sin(uT*7.+vRu.x*9.)*.35;float kr=smoothstep(.62,.40,hz);diffuseColor.rgb=mix(vec3(.05,.045,.045),vec3(.42,.40,.39),kr*texture(tN3,vRu*2.1).a);',
        glut: 'float he=smoothstep(.40,.72,hz)*mix(.35,1.,smoothstep(-.60,-.1,vRu.x));totalEmissiveRadiance+=(vec3(1.,.07,.005)*.9*he+vec3(1.,.26,.03)*3.4*he*he+vec3(1.,.55,.16)*9.*pow(he,6.))*uGl;' });
      const ke = new THREE.Mesh(kegel, mGlut); basis.add(ke);

      // --- Papierrohr mit Brandkante ---
      const nx = 80, na = 128, pp = [], pi = []; for (let i = 0; i <= nx; i++) for (let j = 0; j <= na; j++) { const a = j / na * TAU, u = i / nx, ra = fbm(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 4, 4) * .16, x = 7 * Math.pow(u, 2.6) + ra * Math.exp(-u * 9) + .015, r = .402 + .010 * fbm(Math.cos(a) * 2, Math.sin(a) * 2, x * 1.3, 3) - .035 * Math.exp(-x * 14); pp.push(x, Math.cos(a) * r, Math.sin(a) * r); if (i < nx && j < na) { const o = i * (na + 1) + j; pi.push(o, o + 1, o + na + 1, o + 1, o + na + 2, o + na + 1); } }
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pp), 3)); pg.setIndex(pi); pg.computeVertexNormals();
      const mPap = einbau(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .82, side: THREE.DoubleSide }), { name: 'papier', uniforms: { uGl }, vkopf: 'varying vec3 vRu;', vert: 'vRu=position;', fkopf: 'uniform float uGl;varying vec3 vRu;',
        farbe: 'float pw=atan(vRu.y,vRu.z);float f1=texture(tN2,vec2(vRu.x*.9,pw*.32)).g,f2=texture(tN2,vec2(vRu.x*3.1,pw*1.1)).r;float lin=.5+.5*sin(vRu.x*62.8);vec3 pc=vec3(.80,.79,.765)*(.90+.10*lin)*(.90+.2*f2);float br=vRu.x+(f1-.5)*.16;pc=mix(pc,vec3(.36,.19,.075),smoothstep(.42,.13,br));pc=mix(pc,vec3(.018,.013,.011),smoothstep(.17,.055,br));diffuseColor.rgb=pc;',
        normal: 'normal=beule(normal,vec3(cos(vRu.x*62.8)*.5,0.,0.)+vec3(f2-.5),.035);',
        glut: 'float ka=smoothstep(.075,.0,br-.012)*smoothstep(.35,.6,f1+.12);totalEmissiveRadiance+=(vec3(1.,.36,.06)*7.*ka+vec3(1.,.27,.05)*.55*exp(-max(vRu.x,0.)/.13)*smoothstep(.02,.16,br))*uGl;' });
      const pa = new THREE.Mesh(pg, mPap); pa.castShadow = pa.receiveShadow = true; basis.add(pa);

      // --- Flocken ---
      const NF = 520, fg = flocke(z), mF = new THREE.MeshStandardMaterial({ color: new THREE.Color(.52, .51, .49), roughness: 1, side: THREE.DoubleSide, envMapIntensity: .7 }); const fl = this.fl = new THREE.InstancedMesh(fg, mF, NF); fl.frustumCulled = false; fl.receiveShadow = true; sc.add(fl); this.fD = [];
      for (let i = 0; i < NF; i++) { const c = zell[(z() * zell.length) | 0], tb = TB + .02 + Math.pow(z(), 1.5) * 1.75, L = lageZ(c, tb), p = L.p.add(V3(z() - .5, z() - .5, z() - .5).multiplyScalar(.55)); this.fD.push({ tb, p, v: V3((z() - .5) * 1.1, (z() - .42) * .8, (z() - .35) * 1.3), a: V3(z() - .5, z() - .5, z() - .5).normalize(), w: (z() - .5) * 5, w0: z() * 9, s: .012 + .050 * Math.pow(z(), 2.6), f: .05 + z() * .22, ph: [z() * 9, z() * 9, z() * 9], bz: .5 + z() }); }
      this.O = new THREE.Object3D();

      // --- Rauch: gefaltete dünne Schleier, Dichte aus der Projektion ---
      const rn = 30, rm = 300, ru = [], ri = []; for (let j = 0; j <= rm; j++) for (let i = 0; i <= rn; i++) { ru.push(i / rn, j / rm); if (i < rn && j < rm) { const o = j * (rn + 1) + i; ri.push(o, o + 1, o + rn + 1, o + 1, o + rn + 2, o + rn + 1); } }
      const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ru.length / 2 * 3), 3)); rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ru), 2)); rg.setIndex(ri);
      for (let k = 0; k < 2; k++) {
        const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...Film.uK, uGl, uSt, k: { value: k } },
          vertexShader: `varying vec2 vU;varying vec3 vP;uniform float uT,k;void main(){vU=uv;float a=uv.y*2.6,t=uT*.9;vec3 p=vec3(${GLUT[0]}-.12+k*.13,${GLUT[1]}+.18,-.06+.05*k)+vec3((uv.x-.5)*(.17+.05*k),0.,(uv.x-.5)*.10);float h=a*.95;p.y+=h;float g=smoothstep(.0,1.5,h);
            p.x+=.05*h*sin(h*2.1-t*1.7+k*2.)+g*.16*sin(h*3.4-t*2.3+uv.x*2.6+k*1.3)+g*g*.10*sin(h*7.1-t*3.1+uv.x*5.+k*4.);p.z+=g*.20*cos(h*2.9-t*2.1+uv.x*3.2+k);p.x+=g*g*.09*sin(p.z*9.+h*3.-t)-.09*h*h*.4;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
          fragmentShader: `varying vec2 vU;varying vec3 vP;uniform float uS,uGl,uSt;${G_HILFE}${G_STRAHL}void main(){vec2 a=dFdx(vU),b=dFdy(vU);float d=abs(a.x*b.y-a.y*b.x)*uS*uS*4200.;d=1.-exp(-d*1.6);float r=smoothstep(0.,.18,vU.x)*smoothstep(1.,.82,vU.x)*smoothstep(0.,.03,vU.y)*smoothstep(1.,.35,vU.y);float h=length(vP-vec3(${GLUT}));vec3 c=vec3(.50,.68,1.)*(.05+.95*strahl(vP))*uSt*1.15+vec3(1.,.30,.05)*uGl*.55*exp(-h*4.2);gl_FragColor=vec4(c*d*r*2.6,0.);}` });
        const s = new THREE.Mesh(rg, m); s.frustumCulled = false; s.renderOrder = 20; sc.add(s);
      }
      // Funken und Staub
      sc.add(Film.staub({ n: 130, saat: 5, uniforms: { uGl }, zusatz: 'uniform float uGl;', kern: .9, groesse: '.0045+.007*aR.z*aR.z', ort: `float a=t-${TB}-s.x*s.x*.9;a=max(a,0.);vec3 d=normalize(vec3(s.y*2.-1.45,s.z*2.-.95,r.w*2.-.7));float v=1.0+3.6*s.w*s.w;vec3 p=vec3(${GLUT})+vec3(-.10-.3*r.y*r.y,(r.x-.5)*.5,(s.w-.5)*.5)+d*v*(1.-exp(-2.4*a))/2.4;p.y+=.10*a-.12*a*a*(r.z-.35);p+=.10*a*vec3(sin(t*3.1+r.y*40.),sin(t*2.3+r.z*40.),cos(t*2.7+r.x*40.));return p;`,
        hell: `float a=t-${TB}-s.x*s.x*.9;if(a<0.)return vec3(0.);float l=.35+1.5*r.x;float q=exp(-a/l*1.6)*(.65+.35*sin(t*31.+r.y*50.))*smoothstep(l*1.9,l*.9,a);return mix(vec3(1.,.13,.01),vec3(1.,.55,.16),q)*q*26.;` }));
      sc.add(Film.staub({ n: 1500, saat: 9, uniforms: { uSt, uGl }, zusatz: 'uniform float uSt,uGl;' + G_STRAHL, groesse: '.0035+.008*aR.x*aR.x*aR.x', ort: 'vec3 p=vec3(s.x*9.-4.5,s.y*4.6-2.2,s.z*7.8-4.6);p+=.10*vec3(sin(t*.7+r.x*30.),sin(t*.55+r.y*30.),cos(t*.6+r.z*30.));p.y-=(t-28.5)*(.03+.09*r.w);return p;', hell: `float h=length(p-vec3(${GLUT}));return vec3(.55,.74,1.)*strahl(p)*uSt*(1.4+3.*r.y)+vec3(1.,.35,.08)*uGl*.22/(h*h+.12);` }));

      this.vol = Film.nebel(G_STRAHL + `uniform float uSt,uGl,uLg;
        float seg(vec3 p,vec3 d,vec3 a,vec3 b){vec3 u=b-a,w=p-a;float A=dot(u,u),B=dot(u,d),C=dot(d,d),D=dot(u,w),E=dot(d,w),q=A*C-B*B;float s=clamp((C*D-B*E)/max(q,1e-4),0.,1.);float t=max((B*s-E)/C,0.);return length(w+d*t-u*s);}
        vec4 nebel(vec3 ro,vec3 rd,float L,float j){float a=(3.0-ro.z)/rd.z,b=min((-5.2-ro.z)/rd.z,L);vec3 s=vec3(0.);if(b>a){float n=20.,h=(b-a)/n;vec3 li=normalize(SA-SB);for(float i=0.;i<n;i++){vec3 p=ro+rd*(a+(i+j)*h);float k=strahl(p);if(k>.003){vec3 q=p*vec3(.105,.085,.105)+vec3(uT*.010,-uT*.016,.2);float r=texture(tN3,q).r*.65+texture(tN3,q*2.7+.4).g*.35;r=.25+1.75*smoothstep(.36,.68,r);float sch=smoothstep(.36,.47,seg(p,li,vec3(${GLUT})-vec3(uLg,.02,-.2*uLg),vec3(${GLUT})+vec3(4.,.32,-1.25)));s+=vec3(.36,.55,.95)*k*r*h*mix(.10,1.,sch);}}s*=.13*uSt;}
        s+=vec3(1.,.24,.035)*uGl*.0105*punktnebel(ro,rd,min(L,30.),vec3(${GLUT})+vec3(-.12,0.,.1));return vec4(s,1.);}`, { uSt, uGl, uLg: this.uLg = { value: 1.9 } });
      this.z = Schrift.zeile('... Zigarettenasche.....', 119, 600);
    },
    stelle(t, j) {
      const g = glut(t), st = .30 * stufe(28.5, 28.8, t) + .70 * stufe(TB - .02, TB + .55, t); uGl.value = g; uSt.value = st; uWeg.value = Math.max(0, t - TB); this.uLg.value = misch(1.9, .5, stufe(TB, TB + .5, t));
      this.sp.intensity = 34 * st; this.sp.position.set(SA[0] + (j.l1 - .5) * .5, SA[1] + (j.l2 - .5) * .5, SA[2]); this.p1.intensity = .42 * g; this.p2.intensity = .22 * g;
      for (const c of this.zell) { const L = this.lageZ(c, t); c.m.position.copy(L.p); c.m.quaternion.copy(L.q); }
      const O = this.O; this.fD.forEach((f, i) => { const u = t - f.tb; if (u <= 0) O.scale.setScalar(0); else { const e = (1 - Math.exp(-2.2 * u)) / 2.2, w = Math.min(1, u * 1.5) * .10; O.position.set(f.p.x + f.v.x * e + w * Math.sin(t * 1.3 * f.bz + f.ph[0]), f.p.y + f.v.y * e - f.f * u - .10 * u * u + w * .6 * Math.sin(t * 1.9 * f.bz + f.ph[1]), f.p.z + f.v.z * e + w * Math.cos(t * 1.1 * f.bz + f.ph[2])); O.quaternion.setFromAxisAngle(f.a, f.w0 + f.w * u); O.scale.setScalar(f.s * stufe(0, .12, u)); } O.updateMatrix(); this.fl.setMatrixAt(i, O.matrix); }); this.fl.instanceMatrix.needsUpdate = true;
      const k = (t - 28.5) / 2.4; this.kam.position.set(misch(-.10, .10, k), misch(.10, -.10, weich(k)), misch(9.15, 8.75, k)); this.kam.lookAt(misch(.02, .10, k), misch(.02, -.20, weich(k)), 0); this.linse.f = misch(8.85, 8.55, k); // Schärfe wandert mit der Asche
    },
    nach(t) { const st = stufe(TB, TB + .06, t) * Math.exp(-Math.max(0, t - TB) * 7); return { bel: 1.15, ab: stufe(28.5, 28.7, t) * (1 - stufe(30.74, 30.895, t)), boden: { y: 668, h: 92, k: .58 * stufe(28.95, 29.7, t) }, glanz: .16, glanzweite: .86, vig: .62, streif: [.10 + .3 * st, .035 + .1 * st, .01], streifAb: 1.2, ca: .008 }; },
    schrift(t) {
      const s = [28.60, 28.69, 28.78]; for (let i = 0; i < 15; i++) s.push(28.83 + i * .060); for (let i = 0; i < 5; i++) s.push(29.80 + i * .115);
      let n = -1; const L = this.z, st = L.Z.map((c) => (c === ' ' ? 0 : s[++n]));
      L.zeichne({ x: 960, y: 706, lauf: misch(.004, .034, (t - 28.5) / 2.4), stil: 'fahl', je: (i) => auftritt(t, st[i]), werte: { uBrand: lin(30.52, 30.90, t), uStreif: misch(-.2, 1.5, lin(29.7, 30.7, t)), uStreifK: 3.2, uStreifB: .07 } });
    },
  });
  // gleichmäßige Kugelpunkte mit Dreiecken
  function kugelnetz(d) { const g = new THREE.IcosahedronGeometry(1, d).attributes.position.array, m = new Map(), p = [], ix = []; for (let k = 0; k < g.length; k += 3) { const s = `${Math.round(g[k] * 1e4)},${Math.round(g[k + 1] * 1e4)},${Math.round(g[k + 2] * 1e4)}`; let n = m.get(s); if (n === undefined) { n = p.length / 3; m.set(s, n); const l = Math.hypot(g[k], g[k + 1], g[k + 2]); p.push(g[k] / l, g[k + 1] / l, g[k + 2] / l); } ix.push(n); } return { p, i: ix }; }
  // kleine gewölbte Ascheflocke mit rauem Rand
  function flocke(z) { const p = [0, 0, .12], ix = [], n = 14; for (let r = 1; r < 3; r++) for (let i = 0; i < n; i++) { const a = i / n * TAU, l = (r === 2 ? .62 + z() * .6 : .5), x = Math.cos(a) * l, y = Math.sin(a) * l * .72; p.push(x, y, .12 - .38 * x * x + .22 * x * y + (z() - .5) * .12); } for (let i = 0; i < n; i++) { const k = (i + 1) % n; ix.push(0, 1 + i, 1 + k, 1 + i, 1 + n + i, 1 + k, 1 + k, 1 + n + i, 1 + n + k); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }
})();
