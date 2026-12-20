/*!
 * SplashCursor — WebGL Fluid Simulation
 * Movaix Studio homepage cursor effect
 * Vanilla JS / WebGL — no dependencies
 *
 * Physics: Navier-Stokes incompressible fluid on GPU
 * Parameters match the React SplashCursor component API
 */

(function initSplashCursor(cfg) {
  if (matchMedia('(max-width: 900px) and (hover: none) and (pointer: coarse)').matches) return;

  /* ── Config ──────────────────────────────── */
  const C = Object.assign({
    DENSITY_DISSIPATION : 0.50,
    VELOCITY_DISSIPATION: 2.50,
    PRESSURE            : 0.20,
    PRESSURE_ITERATIONS : 20,
    CURL                : 3,
    SPLAT_RADIUS        : 0.11,
    SPLAT_FORCE         : 7000,
    COLOR_UPDATE_SPEED  : 8,
    SHADING             : true,
    RAINBOW_MODE        : true,
    BASE_COLOR          : [0.66, 0.33, 0.97],   // #A855F7 in [0-1]
    SIM_RESOLUTION      : 128,
    DYE_RESOLUTION      : 1024,
  }, cfg);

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
  document.body.prepend(canvas);

  /* ── WebGL context ───────────────────────── */
  const gl = canvas.getContext('webgl2', {
    alpha: true, premultipliedAlpha: false,
    antialias: false, preserveDrawingBuffer: false,
  }) || canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: false,
  });

  if (!gl) { console.warn('SplashCursor: WebGL not supported'); return; }

  gl.getExtension('OES_texture_half_float');
  gl.getExtension('OES_texture_half_float_linear');
  gl.getExtension('EXT_color_buffer_float');
  const halfFloat = gl.HALF_FLOAT || (gl.getExtension('OES_texture_half_float') || {}).HALF_FLOAT_OES;
  const linearFiltering = gl.getExtension('OES_texture_half_float_linear') ||
                          gl.getExtension('OES_texture_float_linear');

  /* ── Resize ──────────────────────────────── */
  function resize() {
    canvas.width  = canvas.clientWidth  * devicePixelRatio | 0;
    canvas.height = canvas.clientHeight * devicePixelRatio | 0;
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
  const F_COPY = `
    precision mediump float;
    uniform sampler2D uTex;
    varying vec2 vUv;
    void main(){ gl_FragColor = texture2D(uTex, vUv); }`;

  const F_SPLAT = `
    precision highp float;
    uniform sampler2D uTex;
    uniform vec2  uPoint;
    uniform vec3  uColor;
    uniform float uRadius;
    uniform float uAspect;
    varying vec2  vUv;
    void main(){
      vec2 p = vUv - uPoint.xy;
      p.x *= uAspect;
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
    uniform vec2 texelSize;
    uniform float shading;
    varying vec2 vUv;
    varying vec2 vL; varying vec2 vR; varying vec2 vT; varying vec2 vB;
    void main(){
      vec3 c = texture2D(uDye, vUv).rgb;
      if(shading > 0.5){
        vec3 lc = texture2D(uDye, vL).rgb;
        vec3 rc = texture2D(uDye, vR).rgb;
        vec3 tc = texture2D(uDye, vT).rgb;
        vec3 bc = texture2D(uDye, vB).rgb;
        float dx = length(rc) - length(lc);
        float dy = length(tc) - length(bc);
        vec3 n = normalize(vec3(dx, dy, length(texelSize)));
        vec3 light = vec3(0.0, 0.0, 1.0);
        float diff = clamp(dot(n, light), 0.0, 1.0) * 0.5 + 0.5;
        c *= diff;
      }
      /* Keep only the colour, make black areas fully transparent */
      float brightness = max(c.r, max(c.g, c.b));
      float alpha = brightness * 0.6;        /* low alpha = light overlay */
      gl_FragColor = vec4(c, alpha);
    }`;

  /* ── Compile programs ────────────────────── */
  const pCopy      = program(V_QUAD, F_COPY);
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
  const isWebGL2 = !!gl.texImage3D;          // crude test
  const RGBA16F  = isWebGL2 ? 0x881A : gl.RGBA;   // GL_RGBA16F
  const RG16F    = isWebGL2 ? 0x822F : gl.RGBA;   // GL_RG16F
  const R16F     = isWebGL2 ? 0x822D : gl.RGBA;   // GL_R16F
  const RGBA     = gl.RGBA;
  const RG       = isWebGL2 ? 0x8227 : gl.RGBA;   // GL_RG
  const RED      = isWebGL2 ? 0x1903 : gl.RGBA;   // GL_RED
  const FLOAT    = gl.FLOAT;
  const fType    = halfFloat || FLOAT;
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

    // velocity splat
    pSplat.use();
    gl.uniform1i(pSplat.uni('uTex'),    velocity.read.attach(0));
    gl.uniform1f(pSplat.uni('uAspect'), aspect);
    gl.uniform2f(pSplat.uni('uPoint'),  x, y);
    gl.uniform3f(pSplat.uni('uColor'),  dx * C.SPLAT_FORCE, dy * C.SPLAT_FORCE, 0);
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
  let hue = 0;
  // Pastel rainbow — light, airy colors that match the #e9e8f2 bg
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
  const pointer = { x:0.5, y:0.5, dx:0, dy:0, down:false, moved:false };

  function norm(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) / r.width,
      y: 1 - (e.clientY - r.top)  / r.height,
    };
  }

  window.addEventListener('mousemove', e => {
    const p = norm(e);
    pointer.dx = (p.x - pointer.x) * 8;
    pointer.dy = (p.y - pointer.y) * 8;
    pointer.x  = p.x;
    pointer.y  = p.y;
    pointer.moved = true;
  });

  window.addEventListener('mousedown', e => {
    pointer.down = true;
  });
  window.addEventListener('mouseup', () => {
    pointer.down = false;
  });

  window.addEventListener('touchmove', e => {
    e.preventDefault();
    const t = e.touches[0];
    const p = norm(t);
    pointer.dx = (p.x - pointer.x) * 8;
    pointer.dy = (p.y - pointer.y) * 8;
    pointer.x  = p.x;
    pointer.y  = p.y;
    pointer.moved = true;
  }, { passive: false });

  /* ── Main simulation step ────────────────── */
  let lastT = 0;

  function step(dt) {
    gl.disable(gl.BLEND);

    const simTS = texelSize(velocity.read);
    const dyeTS = texelSize(dye.read);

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

    // 7. Advect dye
    gl.uniform2fv(pAdvect.uni('texelSize'), dyeTS);
    gl.uniform1i(pAdvect.uni('uVelocity'), velocity.read.attach(0));
    gl.uniform1i(pAdvect.uni('uSource'),   dye.read.attach(1));
    gl.uniform1f(pAdvect.uni('dissipation'), 1 - C.DENSITY_DISSIPATION * dt);
    blit(dye.write);
    dye.swap();
  }

  /* ── Render loop ─────────────────────────── */
  function render(ts) {
    requestAnimationFrame(render);

    const dt = Math.min((ts - lastT) / 1000, 0.016);
    lastT = ts;

    // Inject splat when pointer moved
    if (pointer.moved) {
      splat(pointer.x, pointer.y, pointer.dx, pointer.dy, nextColor());
      pointer.moved = false;
    }

    step(dt);

    // Draw to screen — transparent over page background
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);   // fully transparent clear
    gl.clear(gl.COLOR_BUFFER_BIT);

    pDisplay.use();
    bindQuad(pDisplay);
    gl.uniform2fv(pDisplay.uni('texelSize'), texelSize(dye.read));
    gl.uniform1i(pDisplay.uni('uDye'), dye.read.attach(0));
    gl.uniform1f(pDisplay.uni('shading'), C.SHADING ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Warm up with a few splats so fluid is visible from start
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    splat(
      0.5 + Math.cos(angle) * 0.15,
      0.5 + Math.sin(angle) * 0.15,
      Math.cos(angle) * 0.4,
      Math.sin(angle) * 0.4,
      nextColor()
    );
  }

  requestAnimationFrame(render);

})({
  DENSITY_DISSIPATION : 0.5,
  VELOCITY_DISSIPATION: 2.5,
  PRESSURE            : 0.2,
  CURL                : 3,
  SPLAT_RADIUS        : 0.11,
  SPLAT_FORCE         : 7000,
  COLOR_UPDATE_SPEED  : 8,
  SHADING             : true,
  RAINBOW_MODE        : true,
  BASE_COLOR          : [0.66, 0.33, 0.97],
});
