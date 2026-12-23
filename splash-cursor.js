/*!
 * SplashCursor — WebGL Fluid Simulation
 * Movaix Studio homepage cursor effect
 * Vanilla JS / WebGL — no dependencies
 *
 * Physics: Navier-Stokes incompressible fluid on GPU
 */

(function initSplashCursor() {

  /* ── Config ──────────────────────────────── */
  const C = {
    DENSITY_DISSIPATION : 0.50,
    VELOCITY_DISSIPATION: 2.50,
    PRESSURE_ITERATIONS : 20,
    CURL                : 3,
    SPLAT_RADIUS        : 0.11,
    SPLAT_FORCE         : 7000,
    COLOR_UPDATE_SPEED  : 8,
    RAINBOW_MODE        : true,
    BASE_COLOR          : [0.66, 0.33, 0.97],   // #A855F7 in [0-1]
    SIM_RESOLUTION      : 128,
    DYE_RESOLUTION      : 768,
  };
  const introSplats = 6;
  let hue = 0;
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches;

  /* ── Canvas setup ────────────────────────── */
  const canvas = document.createElement('canvas');
  canvas.id = 'splashCanvas';
  Object.assign(canvas.style, {
    position      : 'fixed',
    top           : '0', left: '0',
    width         : '100%', height: '100%',
    pointerEvents : 'none',
    zIndex        : '9999',
    mixBlendMode  : 'screen',
    opacity       : '0.75',
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  /* ── WebGL context ───────────────────────── */
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: false,
    antialias: false, preserveDrawingBuffer: false,
  }) || canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: false,
  });

  // A lightweight coloured trail for browsers without floating-point WebGL.
  function useCanvasTrail() {
    const layer = canvas.cloneNode();
    layer.id = touchOnly ? 'touchTrailCanvas' : 'splashCanvas';
    layer.style.filter = 'blur(7px)';
    canvas.replaceWith(layer);
    const ctx = layer.getContext('2d');
    if (!ctx) return;
    // The WebGL intro consumes the first few colours before the first move.
    if (!hue) hue = introSplats * C.COLOR_UPDATE_SPEED * 0.004;
    const trail = [];
    let frame = 0;
    function draw(now) {
      ctx.clearRect(0, 0, layer.width, layer.height);
      while (trail.length && now - trail[0].time > 450) trail.shift();
      ctx.lineCap = 'round';
      let prev;
      for (const {x,y,time,color} of trail) {
        const fade = 1 - Math.max(0, now - time) / 450;
        ctx.beginPath();
        if (prev && time - prev.time < 100) ctx.moveTo(prev.x, prev.y);
        else ctx.moveTo(x, y);
        ctx.lineTo(x, y);
        ctx.strokeStyle = color;
        ctx.lineWidth = 32 * fade + 1;
        ctx.globalAlpha = 0.9 * fade;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.stroke();
        prev = {x,y,time};
      }
      frame = trail.length ? requestAnimationFrame(draw) : 0;
    }
    function fit() {
      const ratio = touchOnly ? Math.min(1,1000 / Math.max(layer.clientWidth,layer.clientHeight)) : 1;
      layer.width = Math.max(1,Math.round(layer.clientWidth * ratio));
      layer.height = Math.max(1,Math.round(layer.clientHeight * ratio));
    }
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('pointermove', e => {
      if (touchOnly ? e.pointerType !== 'touch' : e.pointerType === 'touch') return;
      const rgb = nextColor().map(channel => Math.round(channel * 255));
      const color = `rgb(${rgb.join(',')})`;
      const ratio = layer.width / layer.clientWidth;
      trail.push({x:e.clientX*ratio,y:e.clientY*ratio,time:performance.now(),color});
      if (trail.length > 40) trail.shift();
      if (!frame) frame = requestAnimationFrame(draw);
    }, {passive:true});
  }

  if (touchOnly || !gl) return useCanvasTrail();
  const isWebGL2 = !!gl.texImage3D;
  const halfFloat = gl.HALF_FLOAT || gl.getExtension('OES_texture_half_float')?.HALF_FLOAT_OES;
  const renderable = isWebGL2 ? gl.getExtension('EXT_color_buffer_float') :
    gl.getExtension('EXT_color_buffer_half_float');
  if (!halfFloat || !renderable) return useCanvasTrail();
  const linearFiltering = isWebGL2 || gl.getExtension('OES_texture_half_float_linear');

  /* ── Resize ──────────────────────────────── */
  function resize() {
    // Soft fluid does not need a multi-megapixel buffer on high-DPI displays.
    const scale = Math.min(1, 1600 / Math.max(canvas.clientWidth, canvas.clientHeight));
    canvas.width  = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
  }
  resize();
  window.addEventListener('resize', resize);

  /* ── Shader helpers ──────────────────────── */
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error('SplashCursor shader: ' + gl.getShaderInfoLog(s));
    }
    return s;
  }
  function program(vSrc, fSrc) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER,   vSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('SplashCursor program: ' + gl.getProgramInfoLog(p));
    }
    // Cache uniform locations lazily
    const locs = {};
    return {
      prog: p,
      use()  { gl.useProgram(p); },
      uni(name) {
        if (!(name in locs)) locs[name] = gl.getUniformLocation(p, name);
        return locs[name];
      },
    };
  }

  /* ── Common vertex shader ────────────────── */
  const V_QUAD = `
    precision highp float;
    attribute vec2 aPos;
    varying vec2 vUv;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
    uniform vec2 texelSize;
    void main(){
      vUv = aPos * 0.5 + 0.5;
      vL = vUv - vec2(texelSize.x, 0.0);
      vR = vUv + vec2(texelSize.x, 0.0);
      vT = vUv + vec2(0.0, texelSize.y);
      vB = vUv - vec2(0.0, texelSize.y);
      gl_Position = vec4(aPos, 0.0, 1.0);
    }`;

  /* ── Fragment shaders ────────────────────── */
  const F_SPLAT = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2  uPoint;
    uniform vec2  uDelta;
    uniform vec3  uColor;
    uniform float uRadius;
    uniform float uAspect;
    varying vec2  vUv;
    void main(){
      vec2 p = vUv - uPoint.xy;
      p.x *= uAspect;
      // Use the original round brush, bridging gaps only on fast moves.
      vec2 segment = uDelta * vec2(uAspect, 1.0);
      float span = max(length(segment), 1e-5);
      float bridge = max(0.0, 1.0 - 1.6 * sqrt(uRadius) / span);
      float t = clamp(-dot(p, segment) / (span * span), 0.0, bridge);
      p += t * segment;
      float splat = exp(-dot(p,p) / uRadius);
      vec3 base = texture2D(uTex, vUv).xyz;
      gl_FragColor = vec4(base + splat * uColor, 1.0);
    }`;

  const F_ADVECT = `
    precision highp float;
    uniform sampler2D uVelocity;
    uniform sampler2D uSource;
    uniform vec2  texelSize;
    uniform float dt;
    uniform float dissipation;
    varying vec2 vUv;
    void main(){
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vec2 coord = vUv - dt * vel * texelSize;
      gl_FragColor = dissipation * texture2D(uSource, coord);
    }`;

  const F_DIVERGENCE = `
    precision mediump float;
    uniform sampler2D uVelocity;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
    void main(){
      float L = texture2D(uVelocity, vL).x;
      float R = texture2D(uVelocity, vR).x;
      float T = texture2D(uVelocity, vT).y;
      float B = texture2D(uVelocity, vB).y;
      float div = 0.5 * (R - L + T - B);
      gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
    }`;

  const F_CURL = `
    precision mediump float;
    uniform sampler2D uVelocity;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
    void main(){
      float L = texture2D(uVelocity, vL).y;
      float R = texture2D(uVelocity, vR).y;
      float T = texture2D(uVelocity, vT).x;
      float B = texture2D(uVelocity, vB).x;
      float curl = R - L - T + B;
      gl_FragColor = vec4(curl, 0.0, 0.0, 1.0);
    }`;

  const F_VORTICITY = `
    precision highp float;
    uniform sampler2D uVelocity;
    uniform sampler2D uCurl;
    uniform float curl;
    uniform float dt;
    varying vec2 vUv;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
    void main(){
      float L = texture2D(uCurl, vL).x;
      float R = texture2D(uCurl, vR).x;
      float T = texture2D(uCurl, vT).x;
      float B = texture2D(uCurl, vB).x;
      float C = texture2D(uCurl, vUv).x;
      vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
      float len = max(length(force), 0.0001);
      force = force / len * curl * C;
      vec2 vel = texture2D(uVelocity, vUv).xy;
      gl_FragColor = vec4(vel + force * dt, 0.0, 1.0);
    }`;

  const F_PRESSURE = `
    precision mediump float;
    uniform sampler2D uPressure;
    uniform sampler2D uDivergence;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB; varying vec2 vUv;
    void main(){
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      float div = texture2D(uDivergence, vUv).x;
      float p = (L + R + T + B - div) * 0.25;
      gl_FragColor = vec4(p, 0.0, 0.0, 1.0);
    }`;

  const F_GRADIENT = `
    precision mediump float;
    uniform sampler2D uPressure;
    uniform sampler2D uVelocity;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB; varying vec2 vUv;
    void main(){
      float L = texture2D(uPressure, vL).x;
      float R = texture2D(uPressure, vR).x;
      float T = texture2D(uPressure, vT).x;
      float B = texture2D(uPressure, vB).x;
      vec2 vel = texture2D(uVelocity, vUv).xy;
      vel -= vec2(R - L, T - B) * 0.5;
      gl_FragColor = vec4(vel, 0.0, 1.0);
    }`;

  const F_DISPLAY = `
    precision highp float;
    uniform sampler2D uDye;
    varying vec2 vUv;
    void main(){
      // Preserve each colour channel under screen blending. Overlapping
      // pastels brighten towards white without darkening the background.
      vec3 c = clamp(texture2D(uDye, vUv).rgb, 0.0, 1.0);
      float light = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c / max(light, 0.001), light);
    }`;

  /* ── Compile programs ────────────────────── */
  const pSplat     = program(V_QUAD, F_SPLAT);
  const pAdvect    = program(V_QUAD, F_ADVECT);
  const pDiverg    = program(V_QUAD, F_DIVERGENCE);
  const pCurl      = program(V_QUAD, F_CURL);
  const pVort      = program(V_QUAD, F_VORTICITY);
  const pPressure  = program(V_QUAD, F_PRESSURE);
  const pGradient  = program(V_QUAD, F_GRADIENT);
  const pDisplay   = program(V_QUAD, F_DISPLAY);

  /* ── Full-screen quad ────────────────────── */
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  function bindQuad(p) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    const loc = gl.getAttribLocation(p.prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  }

  /* ── FBO helpers ─────────────────────────── */
  function makeTex(w, h, internalFmt, fmt, type, filter) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, w, h, 0, fmt, type, null);
    return t;
  }

  function makeFBO(w, h, internalFmt, fmt, type, filter) {
    const tex = makeTex(w, h, internalFmt, fmt, type, filter);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return {
      fbo, tex, w, h,
      attach(slot) {
        gl.activeTexture(gl.TEXTURE0 + slot);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        return slot;
      },
    };
  }

  function makeDoubleFBO(w, h, iFmt, fmt, type, filter) {
    let a = makeFBO(w, h, iFmt, fmt, type, filter);
    let b = makeFBO(w, h, iFmt, fmt, type, filter);
    return {
      get read()  { return a; },
      get write() { return b; },
      swap()      { [a, b] = [b, a]; },
    };
  }

  /* ── Choose texture formats ──────────────── */
  const RGBA16F  = isWebGL2 ? 0x881A : gl.RGBA;   // GL_RGBA16F
  const RG16F    = isWebGL2 ? 0x822F : gl.RGBA;   // GL_RG16F
  const R16F     = isWebGL2 ? 0x822D : gl.RGBA;   // GL_R16F
  const RGBA     = gl.RGBA;
  const RG       = isWebGL2 ? 0x8227 : gl.RGBA;   // GL_RG
  const RED      = isWebGL2 ? 0x1903 : gl.RGBA;   // GL_RED
  const fType    = halfFloat;
  const fFilter  = linearFiltering ? gl.LINEAR : gl.NEAREST;

  const simW = C.SIM_RESOLUTION, simH = C.SIM_RESOLUTION;
  const dyeW = C.DYE_RESOLUTION, dyeH = C.DYE_RESOLUTION;

  let velocity  = makeDoubleFBO(simW, simH, isWebGL2 ? RG16F  : RGBA, isWebGL2 ? RG   : RGBA, fType, fFilter);
  let dye       = makeDoubleFBO(dyeW, dyeH, isWebGL2 ? RGBA16F: RGBA, RGBA,               fType, fFilter);
  let pressure  = makeDoubleFBO(simW, simH, isWebGL2 ? R16F   : RGBA, isWebGL2 ? RED  : RGBA, fType, gl.NEAREST);
  let divergence= makeFBO      (simW, simH, isWebGL2 ? R16F   : RGBA, isWebGL2 ? RED  : RGBA, fType, gl.NEAREST);
  let curlFBO   = makeFBO      (simW, simH, isWebGL2 ? R16F   : RGBA, isWebGL2 ? RED  : RGBA, fType, gl.NEAREST);

  /* ── Blit helper ─────────────────────────── */
  function blit(target) {
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function texelSize(fbo) {
    return [1 / fbo.w, 1 / fbo.h];
  }

  /* ── Splat ───────────────────────────────── */
  function splat(x, y, dx, dy, color) {
    const aspect = canvas.width / canvas.height;
    const force = Math.min(8 * C.SPLAT_FORCE, 2000 / Math.max(0.001, Math.hypot(dx,dy)));

    // velocity splat
    pSplat.use();
    bindQuad(pSplat);
    gl.uniform1i(pSplat.uni('uTex'),    velocity.read.attach(0));
    gl.uniform1f(pSplat.uni('uAspect'), aspect);
    gl.uniform2f(pSplat.uni('uPoint'),  x, y);
    gl.uniform2f(pSplat.uni('uDelta'), dx, dy);
    gl.uniform3f(pSplat.uni('uColor'),  dx * force, dy * force, 0);
    gl.uniform1f(pSplat.uni('uRadius'), C.SPLAT_RADIUS / 100);
    gl.uniform2fv(pSplat.uni('texelSize'), texelSize(velocity.read));
    blit(velocity.write);
    velocity.swap();

    // dye splat
    gl.uniform1i(pSplat.uni('uTex'),    dye.read.attach(0));
    gl.uniform3f(pSplat.uni('uColor'),  color[0], color[1], color[2]);
    gl.uniform1f(pSplat.uni('uRadius'), C.SPLAT_RADIUS / 100);
    gl.uniform2fv(pSplat.uni('texelSize'), texelSize(dye.read));
    blit(dye.write);
    dye.swap();
  }

  /* ── Rainbow color generator ─────────────── */
  function nextColor() {
    if (!C.RAINBOW_MODE) return C.BASE_COLOR;
    hue = (hue + C.COLOR_UPDATE_SPEED * 0.004) % 1;
    const h6 = hue * 6;
    const i  = h6 | 0;
    const f  = h6 - i;
    const q  = 1 - f, t = f;
    const vals = [
      [1,t,0],[q,1,0],[0,1,t],[0,q,1],[t,0,1],[1,0,q]
    ];
    const rgb = vals[i % 6];
    // Push toward white: pastelStrength 0=vivid, 1=white
    const p = 0.42;
    return rgb.map(v => v * (1 - p) + p);
  }

  /* ── Pointer tracking ────────────────────── */
  let pointer = null, previous = null;
  let frame = 0, lastInput = 0;

  function trackPointer(e) {
    if (e.pointerType === 'touch' || !canvas.clientWidth || !canvas.clientHeight) return;
    pointer = {x: e.clientX / canvas.clientWidth, y: 1 - e.clientY / canvas.clientHeight};
    const now = performance.now();
    if (now - lastInput > 180) previous = null;
    lastInput = now;
    if (!frame) frame = requestAnimationFrame(render);
  }

  // No touch listeners or gesture cancellation, even after rotation or resizing.
  window.addEventListener('pointermove', trackPointer, { passive:true });
  window.addEventListener('pointerdown', trackPointer, { passive:true });
  document.documentElement.addEventListener('pointerleave', () => { previous = null; });
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', trackPointer);
    window.removeEventListener('pointerdown', trackPointer);
    window.removeEventListener('resize', resize);
    useCanvasTrail();
  }, { once:true });

  /* ── Main simulation step ────────────────── */
  let lastT = 0;

  function step(dt, idle) {
    gl.disable(gl.BLEND);

    const simTS = texelSize(velocity.read);

    // 1. Curl
    pCurl.use();
    bindQuad(pCurl);
    gl.uniform2fv(pCurl.uni('texelSize'), simTS);
    gl.uniform1i(pCurl.uni('uVelocity'), velocity.read.attach(0));
    blit(curlFBO);

    // 2. Vorticity confinement
    pVort.use();
    bindQuad(pVort);
    gl.uniform2fv(pVort.uni('texelSize'), simTS);
    gl.uniform1i(pVort.uni('uVelocity'), velocity.read.attach(0));
    gl.uniform1i(pVort.uni('uCurl'),     curlFBO.attach(1));
    gl.uniform1f(pVort.uni('curl'),      C.CURL);
    gl.uniform1f(pVort.uni('dt'),        dt);
    blit(velocity.write);
    velocity.swap();

    // 3. Divergence
    pDiverg.use();
    bindQuad(pDiverg);
    gl.uniform2fv(pDiverg.uni('texelSize'), simTS);
    gl.uniform1i(pDiverg.uni('uVelocity'), velocity.read.attach(0));
    blit(divergence);

    // 4. Pressure solve (Jacobi)
    pPressure.use();
    bindQuad(pPressure);
    gl.uniform2fv(pPressure.uni('texelSize'), simTS);
    gl.uniform1i(pPressure.uni('uDivergence'), divergence.attach(1));
    for (let i = 0; i < C.PRESSURE_ITERATIONS; i++) {
      gl.uniform1i(pPressure.uni('uPressure'), pressure.read.attach(0));
      blit(pressure.write);
      pressure.swap();
    }

    // 5. Gradient subtraction
    pGradient.use();
    bindQuad(pGradient);
    gl.uniform2fv(pGradient.uni('texelSize'), simTS);
    gl.uniform1i(pGradient.uni('uPressure'), pressure.read.attach(0));
    gl.uniform1i(pGradient.uni('uVelocity'), velocity.read.attach(1));
    blit(velocity.write);
    velocity.swap();

    // 6. Advect velocity
    pAdvect.use();
    bindQuad(pAdvect);
    gl.uniform2fv(pAdvect.uni('texelSize'), simTS);
    gl.uniform1i(pAdvect.uni('uVelocity'), velocity.read.attach(0));
    gl.uniform1i(pAdvect.uni('uSource'),   velocity.read.attach(0));
    gl.uniform1f(pAdvect.uni('dt'),        dt);
    gl.uniform1f(pAdvect.uni('dissipation'), 1 - C.VELOCITY_DISSIPATION * dt);
    blit(velocity.write);
    velocity.swap();

    // 7. Keep the colour close to the pointer as it spreads.
    gl.uniform2fv(pAdvect.uni('texelSize'), texelSize(dye.read));
    gl.uniform1i(pAdvect.uni('uVelocity'), velocity.read.attach(0));
    gl.uniform1i(pAdvect.uni('uSource'),   dye.read.attach(1));
    // Fade the dye itself after a pause so moving again can't relight an old trail.
    const decay = idle > 400 ? 3 : C.DENSITY_DISSIPATION;
    gl.uniform1f(pAdvect.uni('dissipation'), 1 - decay * dt);
    blit(dye.write);
    dye.swap();
  }

  /* ── Render loop ─────────────────────────── */
  function render(ts) {
    frame = 0;
    const dt = Math.min((ts - lastT) / 1000, 0.016);
    lastT = ts;

    if (pointer) {
      const {x,y} = pointer;
      const dx = previous ? x - previous.x : 0;
      const dy = previous ? y - previous.y : 0;
      splat(x, y, dx, dy, nextColor());
      previous = pointer;
      pointer = null;
    }
    step(dt, ts - lastInput);

    // Write straight alpha once. The browser composites this layer over the page.
    pDisplay.use();
    bindQuad(pDisplay);
    gl.uniform1i(pDisplay.uni('uDye'), dye.read.attach(0));
    blit(null);

    if (ts - lastInput < 3200) {
      frame = requestAnimationFrame(render);
    } else {
      // Let the GPU rest once the trail has faded.
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, dye.read.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }

  // Start with a brief burst of colour before the first pointer movement.
  for (let i = 0; i < introSplats; i++) {
    const angle = (i / introSplats) * Math.PI * 2;
    splat(
      0.5 + Math.cos(angle) * 0.15,
      0.5 + Math.sin(angle) * 0.15,
      Math.cos(angle) * 0.025,
      Math.sin(angle) * 0.025,
      nextColor()
    );
  }
  lastInput = performance.now();
  frame = requestAnimationFrame(render);
})();
