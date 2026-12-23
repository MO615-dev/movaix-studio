/* LUSION ABOUT — main.js */
(function () {

  // ── Custom Cursor
  const dot  = Object.assign(document.createElement('div'), { className: 'cursor' });
  const ring = Object.assign(document.createElement('div'), { className: 'cursor-ring' });
  document.body.append(dot, ring);
  let mx = innerWidth/2, my = innerHeight/2, rx = mx, ry = my;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; });
  (function tick() {
    rx += (mx-rx)*0.12; ry += (my-ry)*0.12;
    dot.style.cssText  = `left:${mx}px;top:${my}px`;
    ring.style.cssText = `left:${rx}px;top:${ry}px`;
    requestAnimationFrame(tick);
  })();

  // ── Menu
  const menuBtn     = document.getElementById('menuBtn');
  const menuOverlay = document.getElementById('menuOverlay');
  menuBtn.addEventListener('click', () => menuOverlay.classList.toggle('open'));

  // ── Scroll bar
  const fill = document.getElementById('scrollBarFill');
  addEventListener('scroll', () => {
    fill.style.height = (scrollY / (document.body.scrollHeight - innerHeight) * 100) + '%';
  });

  // ── THREE setup
  const canvas = document.getElementById('webgl');
  const W = () => innerWidth, H = () => innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(W(), H());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene  = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(0x050508, 0.016);

  const camera = new THREE.PerspectiveCamera(65, W()/H(), 0.1, 500);
  camera.position.set(0, 3, 20);

  addEventListener('resize', () => {
    camera.aspect = W()/H();
    camera.updateProjectionMatrix();
    renderer.setSize(W(), H());
  });

  // ── Noise
  function hash(n){ const x=Math.sin(n)*43758.5453; return x-Math.floor(x); }
  function noise(x,y,z){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
    const fx=x-ix,fy=y-iy,fz=z-iz;
    const ux=fx*fx*(3-2*fx),uy=fy*fy*(3-2*fy),uz=fz*fz*(3-2*fz);
    const v = (a,b,c,d,e,f,g,h2) =>
      a*(1-ux)*(1-uy)*(1-uz)+b*ux*(1-uy)*(1-uz)+c*(1-ux)*uy*(1-uz)+d*ux*uy*(1-uz)+
      e*(1-ux)*(1-uy)*uz+f*ux*(1-uy)*uz+g*(1-ux)*uy*uz+h2*ux*uy*uz;
    return v(
      hash(ix+iy*57+iz*113),hash(ix+1+iy*57+iz*113),
      hash(ix+(iy+1)*57+iz*113),hash(ix+1+(iy+1)*57+iz*113),
      hash(ix+iy*57+(iz+1)*113),hash(ix+1+iy*57+(iz+1)*113),
      hash(ix+(iy+1)*57+(iz+1)*113),hash(ix+1+(iy+1)*57+(iz+1)*113)
    );
  }
  function fbm(x,y,z,o=5){
    let v=0,a=0.5;
    for(let i=0;i<o;i++){v+=a*noise(x,y,z);x*=2;y*=2;z*=2;a*=0.5;}
    return v;
  }

  // ── PHASE 1 — Particle Cloud
  const N = 9000;
  const pGeo = new THREE.BufferGeometry();
  const pos  = new Float32Array(N*3);
  const scl  = new Float32Array(N);
  for(let i=0;i<N;i++){
    const r=4+Math.random()*9, th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    pos[i*3]   = r*Math.sin(ph)*Math.cos(th)+(Math.random()-.5)*3;
    pos[i*3+1] = r*Math.sin(ph)*Math.sin(th)+4+(Math.random()-.5)*3;
    pos[i*3+2] = r*Math.cos(ph)+(Math.random()-.5)*3;
    scl[i] = 0.4+Math.random()*1.4;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aScale',   new THREE.BufferAttribute(scl, 1));

  const pMat = new THREE.ShaderMaterial({
    uniforms: { uTime:{ value:0 }, uOpa:{ value:1 } },
    vertexShader:`
      attribute float aScale;
      uniform float uTime;
      varying float vA;
      void main(){
        vec3 p=position;
        p.x+=sin(uTime*.5+position.y*.3)*.18;
        p.y+=cos(uTime*.4+position.x*.25)*.14;
        p.z+=sin(uTime*.35+position.z*.2)*.12;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_PointSize=aScale*(450./-mv.z);
        gl_Position=projectionMatrix*mv;
        vA=smoothstep(-20.,0.,mv.z)*aScale*.55;
      }`,
    fragmentShader:`
      uniform float uOpa;
      varying float vA;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        if(length(uv)>.5)discard;
        float a=smoothstep(.5,0.,length(uv))*vA*uOpa;
        vec3 c=mix(vec3(.7,.8,1.),vec3(1.),smoothstep(.35,0.,length(uv)));
        gl_FragColor=vec4(c,a);
      }`,
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending
  });
  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  // ── PHASE 2 — Terrain
  const tGeo = new THREE.PlaneGeometry(90, 90, 130, 130);
  tGeo.rotateX(-Math.PI/2);
  const tv = tGeo.attributes.position.array;
  for(let i=0;i<tv.length;i+=3){
    const x=tv[i], z=tv[i+2];
    let h = fbm(x*.035, 0, z*.035, 5)*18 - 3;
    const c = Math.abs(x)/12;
    const f = Math.max(0, 1-c);
    h *= (1-f*.9);
    if(Math.abs(x)<10) h = Math.min(h,-0.5);
    tv[i+1] = h - 6;
  }
  tGeo.computeVertexNormals();

  const tMat = new THREE.MeshStandardMaterial({
    color: 0x1e1e24, roughness: 0.92, metalness: 0.05,
    transparent: true, opacity: 0
  });
  const terrain = new THREE.Mesh(tGeo, tMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // ── Ground scatter rocks
  const phase2 = new THREE.Group();
  scene.add(phase2);

  const rockMat = new THREE.MeshStandardMaterial({
    color:0x2a2a34, roughness:0.95, metalness:0.02,
    transparent:true, opacity:0
  });
  for(let i=0;i<120;i++){
    const r = 0.08+Math.random()*0.35;
    const g = [new THREE.DodecahedronGeometry(r,0), new THREE.OctahedronGeometry(r,0), new THREE.BoxGeometry(r,r*.6,r*.8)];
    const m = new THREE.Mesh(g[Math.floor(Math.random()*3)], rockMat);
    // ground rocks
    if(i<70){
      m.position.set((Math.random()-.5)*26,(tv[1]-6)+r*.5,(Math.random()-.5)*18);
      m.position.y = -6 + r*.5;
    } else {
      // floating debris
      m.position.set((Math.random()-.5)*38, 2+Math.random()*16, (Math.random()-.5)*22);
      m.userData.float = { s:0.3+Math.random()*.6, a:0.05+Math.random()*.1, o:Math.random()*Math.PI*2, y:m.position.y };
    }
    m.rotation.set(Math.random()*6, Math.random()*6, Math.random()*6);
    m.userData.rot = (Math.random()-.5)*.005;
    m.castShadow = true;
    phase2.add(m);
  }

  // ── Astronaut
  const astMat  = new THREE.MeshStandardMaterial({ color:0xd0d4e0, roughness:.85, metalness:.08, transparent:true, opacity:0 });
  const astMat2 = new THREE.MeshStandardMaterial({ color:0xb0b4c4, roughness:.88, metalness:.05, transparent:true, opacity:0 });
  const visorM  = new THREE.MeshStandardMaterial({ color:0x0a1520, roughness:.1,  metalness:.6,  transparent:true, opacity:0 });

  const astronaut = new THREE.Group();
  const add = (geo, mat, px,py,pz, rx=0,ry=0,rz=0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(px,py,pz);
    m.rotation.set(rx,ry,rz);
    m.castShadow = true;
    astronaut.add(m);
  };
  add(new THREE.SphereGeometry(.3,16,16), astMat,  0,1.72,0);
  add(new THREE.SphereGeometry(.235,10,8), visorM,  0,1.72,.14, .3,0,0);
  add(new THREE.CylinderGeometry(.24,.21,.74,12), astMat,  0,1.12,0);
  add(new THREE.BoxGeometry(.3,.42,.15), astMat2, 0,1.14,-.22);
  add(new THREE.CylinderGeometry(.2,.18,.3,10),  astMat,  0,.73,0);
  add(new THREE.CylinderGeometry(.11,.1,.62,8),  astMat,  -.14,.36,0);
  add(new THREE.CylinderGeometry(.11,.1,.62,8),  astMat,   .14,.36,0);
  add(new THREE.BoxGeometry(.15,.1,.24), astMat2, -.14,.03,.04);
  add(new THREE.BoxGeometry(.15,.1,.24), astMat2,  .14,.03,.04);
  add(new THREE.CylinderGeometry(.09,.08,.58,8),  astMat, -.32,1.08,0, 0,0,.28);
  add(new THREE.CylinderGeometry(.09,.08,.58,8),  astMat,  .32,1.08,0, 0,0,-.28);

  astronaut.position.set(0, -6.5, -2);
  astronaut.scale.setScalar(2.4);
  scene.add(astronaut);

  // All astro meshes — for opacity sync
  const astMats = [astMat, astMat2, visorM];

  // ── Lights
  scene.add(new THREE.AmbientLight(0x0a0a14, 0.5));

  const spot = new THREE.SpotLight(0xc8deff, 0, 70, Math.PI*.1, 0.4, 1.2);
  spot.position.set(0, 32, -2);
  spot.target.position.set(0, -6, -2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024,1024);
  scene.add(spot, spot.target);

  const fill1 = new THREE.DirectionalLight(0x3a4a70, 0);
  fill1.position.set(6, 10, 12);
  scene.add(fill1);
  const rim1 = new THREE.PointLight(0x1a2e60, 0, 40);
  rim1.position.set(-18, 6, 0);
  scene.add(rim1);
  const rim2 = new THREE.PointLight(0x1a2e60, 0, 40);
  rim2.position.set(18, 6, 0);
  scene.add(rim2);

  // Beam cone
  const beamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(.08,2.8,32,24,1,true),
    new THREE.MeshBasicMaterial({ color:0x99bbff, transparent:true, opacity:0, side:THREE.BackSide, blending:THREE.AdditiveBlending, depthWrite:false })
  );
  beamMesh.position.set(0,16,-2);
  scene.add(beamMesh);

  // Ground dust
  const dustGeo = new THREE.BufferGeometry();
  const dp = new Float32Array(1600*3);
  for(let i=0;i<1600;i++){
    dp[i*3]   = (Math.random()-.5)*22;
    dp[i*3+1] = -6 + Math.random()*.9;
    dp[i*3+2] = -10 + Math.random()*16;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp,3));
  const dustMat = new THREE.PointsMaterial({ color:0x8899bb, size:.045, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false });
  scene.add(new THREE.Points(dustGeo, dustMat));

  // ── GSAP Scroll
  gsap.registerPlugin(ScrollTrigger);

  const heroTitle  = document.getElementById('heroTitle');
  const bottomHero = document.getElementById('bottomHero');
  const crafting   = document.getElementById('craftingText');

  const S = {
    camY:3, camZ:20, lookY:3,
    particleOpa:1, phase2Opa:0,
    spotInt:0, fillInt:0, rimInt:0, beamOpa:0, dustOpa:0,
    fogD:0.016,
  };

  gsap.timeline({
    scrollTrigger:{ trigger:'#main', start:'top top', end:'+=450%', scrub:2 }
  })
  .to(S, { particleOpa:0, duration:3 }, 0)
  .to(S, { camZ:24, camY:10, lookY:-2, duration:3 }, 0)
  .to(S, { phase2Opa:1, duration:2.5 }, 1.5)
  .to(S, { spotInt:10, fillInt:.7, rimInt:1, duration:2.5 }, 1.8)
  .to(S, { beamOpa:.065, dustOpa:.6, duration:2 }, 2)
  .to(S, { camZ:20, camY:9, duration:2 }, 3)
  .to(S, { fogD:0.022, duration:2 }, 2)
  .to(heroTitle,  { opacity:0, duration:1.5 }, .5)
  .to(bottomHero, { opacity:0, duration:1.5 }, .5)
  .to(crafting,   { opacity:1, duration:1.5 }, 2);

  // Intro
  gsap.from('.ht',{ y:20,opacity:0,stagger:.1,duration:1.2,ease:'power3.out',delay:.5 });
  gsap.from(['.logo','.menu-btn'],{ opacity:0,y:-10,duration:1,ease:'power2.out',delay:.2 });

  // Section reveals
  document.querySelectorAll('.cap-item,.award-item,.about-body,.section-eyebrow').forEach(el=>{
    gsap.from(el,{
      scrollTrigger:{ trigger:el, start:'top 88%' },
      y:36,opacity:0,duration:.9,ease:'power3.out'
    });
  });

  // ── Render Loop
  const clock = new THREE.Clock();
  const lk = new THREE.Vector3();

  function render() {
    requestAnimationFrame(render);
    const t = clock.getElapsedTime();

    pMat.uniforms.uTime.value = t;
    pMat.uniforms.uOpa.value  = S.particleOpa;

    // Phase 2 opacity
    tMat.opacity = S.phase2Opa;
    rockMat.opacity = S.phase2Opa;
    astMats.forEach(m => m.opacity = S.phase2Opa);
    dustMat.opacity = S.dustOpa;
    beamMesh.material.opacity = S.beamOpa;

    // Lights
    spot.intensity  = S.spotInt;
    fill1.intensity = S.fillInt;
    rim1.intensity  = S.rimInt;
    rim2.intensity  = S.rimInt;
    scene.fog.density = S.fogD;

    // Camera
    const mxN = (mx/W()-.5), myN = (my/H()-.5);
    camera.position.set(S.camY*0+mxN*.6, S.camY-myN*.4, S.camZ);
    lk.set(mxN*.3, S.lookY, 0);
    camera.lookAt(lk);

    // Animate debris
    phase2.children.forEach(m => {
      m.rotation.y += m.userData.rot;
      if(m.userData.float) {
        const f = m.userData.float;
        m.position.y = f.y + Math.sin(t*f.s+f.o)*f.a;
      }
    });

    // Astronaut breathing
    astronaut.rotation.y = Math.sin(t*.2)*.05;

    renderer.render(scene, camera);
  }
  render();

})();
