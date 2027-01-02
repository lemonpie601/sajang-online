// 벽 TV 앞에 선 2D 캐릭터를 WebGL2로 정확히 투영해 합성한다.
// actor.js 의 10×16 격자·정점 변형(숨쉬기·걷기·앉기·기울기)·원근 투영을 그대로 써서
// TV 테두리에서 얼굴이 옆으로 밀리거나 가로띠로 찌그러지지 않게 한다.
const COLS = 10, ROWS = 16;

const VS = `#version 300 es
in vec2 aPos;
in vec2 aUv;
uniform mat4 uMV;
uniform mat4 uProj;
uniform vec2 uSubScale;
uniform vec2 uSubOff;
uniform float uT, uWalk, uPh, uLean, uSquash, uSway, uDroop, uShake, uHop, uLeg, uSit;
out vec2 vUv;
out float vY;
void main() {
  vUv = aUv;
  vec3 p = vec3(aPos, 0.0);
  float y = p.y;
  vY = y;
  float br = sin(uT * 2.1) * 0.5 + 0.5;
  p.y *= 1.0 + 0.012 * br * (1.0 - uWalk) + uSquash;
  p.x *= 1.0 - 0.008 * br * (1.0 - uWalk) - uSquash * 0.6;
  float up = y * y;
  p.x += up * (uSway + sin(uT * 1.3) * 0.006) + y * uLean;
  p.y -= uDroop * up * 0.06;
  p.x += uDroop * sin(uT * 1.1) * 0.012 * up;
  float s = sign(p.x + 0.0001);
  float low = 1.0 - smoothstep(0.02, 0.34, y);
  p.y += low * uLeg * max(0.0, sin(uPh + (s > 0.0 ? 3.1416 : 0.0))) * 0.075;
  p.x += low * uLeg * sin(uPh) * s * 0.05;
  p.x += sin(uT * 46.0) * uShake * 0.012;
  p.y += uHop;
  p.z += uSit * (1.0 - smoothstep(0.19, 0.37, y)) * 0.4;
  vec4 clip = uProj * (uMV * vec4(p, 1.0));
  clip.xy = clip.xy * uSubScale + uSubOff * clip.w;
  gl_Position = clip;
}`;

const FS = `#version 300 es
precision mediump float;
uniform sampler2D uMap;
uniform vec3 uTint;
uniform float uFade;
in vec2 vUv;
in float vY;
out vec4 fragColor;
vec3 lin(vec3 c) { return c * (c * (c * 0.305306 + 0.682171) + 0.012523); }
vec3 srgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = pow(max(c, vec3(0.0)), vec3(0.4166667)) * 1.055 - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}
void main() {
  vec4 c = texture(uMap, vUv);
  vec2 dx = dFdx(vUv), dy = dFdy(vUv);
  if (c.a < 0.996) {
    vec2 t = 0.7 / vec2(textureSize(uMap, 0));
    vec2 s = vec2(t.x, -t.y);
    c = c * 0.2 + 0.2 * (
      textureGrad(uMap, vUv + t, dx, dy) +
      textureGrad(uMap, vUv - t, dx, dy) +
      textureGrad(uMap, vUv + s, dx, dy) +
      textureGrad(uMap, vUv - s, dx, dy)
    );
  }
  float a = clamp((c.a - 0.44) / max(fwidth(c.a), 0.36) + 0.5, 0.0, 1.0) * uFade;
  if (a < 0.01) discard;
  vec3 col = lin(clamp(c.rgb / max(c.a, 0.004), 0.0, 1.0));
  vec3 outLin = clamp(col * uTint * mix(0.86, 1.0, smoothstep(0.0, 0.35, vY)), 0.0, 1.0);
  vec3 outSrgb = clamp(srgb(outLin), 0.0, 1.0);
  fragColor = vec4(outSrgb * a, a);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function createFrontGL(canvas, onLost) {
  if (document.documentElement.classList.contains('soft')) return null;
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'default',
    });
  } catch {
    return null;
  }
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VS);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  // actor.js 의 PlaneGeometry(1, 1, 10, 16) + translate(0, 0.5, 0) 와 동일한 정점 격자
  const verts = new Float32Array((COLS + 1) * (ROWS + 1) * 4);
  let vi = 0;
  for (let r = 0; r <= ROWS; r++) {
    const v = r / ROWS;
    for (let c = 0; c <= COLS; c++) {
      const u = c / COLS;
      verts[vi++] = u - 0.5;
      verts[vi++] = v;
      verts[vi++] = u;
      verts[vi++] = v;
    }
  }
  const idx = new Uint16Array(COLS * ROWS * 6);
  let ii = 0;
  const stride = COLS + 1;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = r * stride + c, b = a + 1, d = a + stride, e = d + 1;
      idx[ii++] = a; idx[ii++] = b; idx[ii++] = d;
      idx[ii++] = b; idx[ii++] = e; idx[ii++] = d;
    }
  }

  const vao = gl.createVertexArray();
  const vbo = gl.createBuffer();
  const ebo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  const aUv = gl.getAttribLocation(prog, 'aUv');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(aUv);
  gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 16, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const loc = Object.fromEntries(
    ['uMV', 'uProj', 'uSubScale', 'uSubOff', 'uMap', 'uTint', 'uFade',
      'uT', 'uWalk', 'uPh', 'uLean', 'uSquash', 'uSway', 'uDroop', 'uShake', 'uHop', 'uLeg', 'uSit']
      .map((k) => [k, gl.getUniformLocation(prog, k)])
  );

  const texCache = new Map();
  let lost = false, lastSweep = 0;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    texCache.clear();
    onLost?.();
  });

  function getTex(img, iw, ih, now) {
    let e = texCache.get(img);
    if (e && e.w === iw && e.h === ih) {
      e.at = now;
      texCache.delete(img);
      texCache.set(img, e);
      return e.tex;
    }
    const tex = e ? e.tex : gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
    } catch {
      if (!e) gl.deleteTexture(tex);
      return null;
    }
    e = { tex, w: iw, h: ih, at: now };
    texCache.delete(img);
    texCache.set(img, e);
    while (texCache.size > 24) {
      const [oldK, oldV] = texCache.entries().next().value;
      gl.deleteTexture(oldV.tex);
      texCache.delete(oldK);
    }
    return tex;
  }

  function sweep(now) {
    if (now - lastSweep < 5000) return;
    lastSweep = now;
    for (const [k, v] of texCache) {
      if (now - v.at > 15000) {
        gl.deleteTexture(v.tex);
        texCache.delete(k);
      }
    }
  }

  function render(items, camera, bx, by, bw, bh, vw, vh, pw, ph) {
    if (lost || gl.isContextLost()) return false;
    const now = performance.now();
    sweep(now);

    gl.viewport(0, 0, pw, ph);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(loc.uProj, false, camera.projectionMatrix.elements);
    gl.uniform2f(loc.uSubScale, vw / bw, vh / bh);
    gl.uniform2f(loc.uSubOff, (vw - 2 * bx - bw) / bw, (2 * by + bh - vh) / bh);
    gl.uniform1i(loc.uMap, 0);
    gl.activeTexture(gl.TEXTURE0);

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const tex = getTex(it.img, it.iw, it.ih, now);
      if (!tex) continue;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniformMatrix4fv(loc.uMV, false, it.mv);
      const t = it.tint;
      gl.uniform3f(loc.uTint, t ? t.r : 1, t ? t.g : 1, t ? t.b : 1);
      gl.uniform1f(loc.uFade, it.fade);
      const u = it.b.u;
      gl.uniform1f(loc.uT, u?.uT?.value || 0);
      gl.uniform1f(loc.uWalk, u?.uWalk?.value || 0);
      gl.uniform1f(loc.uPh, u?.uPh?.value || 0);
      gl.uniform1f(loc.uLean, u?.uLean?.value || 0);
      gl.uniform1f(loc.uSquash, u?.uSquash?.value || 0);
      gl.uniform1f(loc.uSway, u?.uSway?.value || 0);
      gl.uniform1f(loc.uDroop, u?.uDroop?.value || 0);
      gl.uniform1f(loc.uShake, u?.uShake?.value || 0);
      gl.uniform1f(loc.uHop, u?.uHop?.value || 0);
      gl.uniform1f(loc.uLeg, u?.uLeg?.value || 0);
      gl.uniform1f(loc.uSit, u?.uSit?.value || 0);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
    return true;
  }

  function clearTextures() {
    if (lost || gl.isContextLost()) { texCache.clear(); return; }
    for (const v of texCache.values()) gl.deleteTexture(v.tex);
    texCache.clear();
  }

  return { render, clearTextures, get lost() { return lost; } };
}
