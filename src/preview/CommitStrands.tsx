import { useEffect, useRef } from 'react';

const SEG = 64;
const CAMZ = 6;
const FOV = (30 * Math.PI) / 180;
const HH = CAMZ * Math.tan(FOV / 2);

const VS_STRAND = `#version 300 es
precision highp float;
in vec2 aB;
in vec4 aS1;
in vec4 aS2;
uniform mat4 uVP, uM;
uniform vec4 uP0, uP1, uP2;
uniform vec2 uRes;
uniform float uRev, uTime, uDpr, uFill, uAlpha, uWidth;
uniform vec3 uHi, uMid, uDeep;
out vec3 vCol;
out float vA;
out float vX;

vec3 branchCurve(float u, vec4 s1, vec4 s2) {
  float L = uP0.x, spr = uP0.y, droop = uP0.z, zs = uP0.w;
  float stem = uP1.z;
  float kb = uP2.x > 0. ? uP2.x : 1.;
  float lf = stem + (1. - stem) * mix(0.55, 1.0, s2.x);
  float S = min(u * lf, uRev);
  float th0 = s1.x * spr;
  float s0 = uP1.x * kb * mix(0.72, 1.32, fract(s2.y * 3.1));
  float wav = uP1.y * (0.4 + abs(s1.x));
  vec2 p = vec2(0.);
  float ds = S / 20.;
  for (int i = 0; i < 20; i++) {
    float s = (float(i) + 0.5) * ds;
    float sb = max(s - stem, 0.);
    float sn = sb / kb;
    float fr = mix(1.5, 3.2, fract(s2.w * 1.71)) * (1. + uP2.y);
    float sp = 0.28 + 0.45 * fract(s2.x * 9.13);
    float th = th0 * (1. - exp(-pow(sb / s0, 2.)))
      + th0 * 0.48 * fract(s1.w * 5.3 + 0.2) * sn * (1. - uP2.z)
      + (wav + mix(0.04, 0.14, fract(s2.y * 7.1))) * sin(sn * fr + s2.w - uTime * sp * 1.15) * smoothstep(0., 0.35, sn)
      - droop / kb * sb * (0.55 + 0.75 * s2.y) * smoothstep(0., 0.12 * kb, sb);
    p += vec2(cos(th), sin(th)) * ds;
  }
  p *= L;
  float az = (s2.z - 0.5) * 1.25;
  return vec3(p.x, p.y * cos(az), p.y * sin(az) * zs);
}

vec2 scr(vec4 c) {
  return c.xy / c.w * 0.5 * uRes;
}

void main() {
  float u = aB.x;
  float e = 0.006;
  vec4 c0 = uVP * uM * vec4(branchCurve(u, aS1, aS2), 1.);
  vec4 ca = uVP * uM * vec4(branchCurve(max(u - e, 0.), aS1, aS2), 1.);
  vec4 cb = uVP * uM * vec4(branchCurve(min(u + e, 1.), aS1, aS2), 1.);
  if (c0.w < 0.08) {
    gl_Position = vec4(2., 2., 2., 1.);
    vA = 0.;
    return;
  }
  vec2 s0 = scr(c0), sa = scr(ca), sb = scr(cb);
  vec2 dir = sb - sa;
  dir = length(dir) > 1e-4 ? normalize(dir) : vec2(1., 0.);
  vec2 n = vec2(-dir.y, dir.x);
  float persp = ${CAMZ.toFixed(1)} / c0.w;
  float wpx = uWidth * uDpr * persp * (0.65 + 0.85 * aS1.y);
  vec2 sp = s0 + n * aB.y * (wpx * 0.5 + uDpr * 0.8);
  gl_Position = vec4(sp / (0.5 * uRes) * c0.w, c0.z, c0.w);

  float kb = uP2.x > 0. ? uP2.x : 1.;
  float lfv = uP1.z + (1. - uP1.z) * mix(0.55, 1.0, aS2.x);
  float S = u * lfv;
  float vis = uAlpha * step(aS1.w, uFill);
  vis *= 1. - smoothstep(uRev - 0.07 * kb, uRev + 0.0001, S);
  float ub = clamp((S - uP1.z) / max(1. - uP1.z, 0.001), 0., 1.);
  vis *= 1. - smoothstep(0.58, 1.0, ub) * 0.85;
  vis *= mix(0.18, 1.0, smoothstep(0., 0.14, S));
  vis *= 0.42 + 0.72 * aS1.z;

  float m = abs(aS1.x) * 0.85 + u * 0.5;
  vec3 col = mix(uDeep, uMid, smoothstep(0.08, 0.55, m));
  col = mix(col, uHi, smoothstep(0.55, 1.15, m));
  vCol = col;
  vA = vis;
  vX = aB.y;
}`;

const FS_STRAND = `#version 300 es
precision highp float;
in vec3 vCol;
in float vA;
in float vX;
out vec4 o;
void main() {
  float prof = exp(-vX * vX * 2.8);
  float a = prof * vA;
  o = vec4(vCol * a, a);
}`;

const VS_BEAD = `#version 300 es
precision highp float;
in vec4 aS1;
in vec4 aS2;
in vec2 aBd;
uniform mat4 uVP, uM;
uniform vec4 uP0, uP1, uP2;
uniform float uRev, uTime, uDpr, uAlpha;
out float vA;

vec3 branchCurve(float u, vec4 s1, vec4 s2) {
  float L = uP0.x, spr = uP0.y, droop = uP0.z, zs = uP0.w;
  float stem = uP1.z;
  float kb = uP2.x > 0. ? uP2.x : 1.;
  float lf = stem + (1. - stem) * mix(0.55, 1.0, s2.x);
  float S = min(u * lf, uRev);
  float th0 = s1.x * spr;
  float s0 = uP1.x * kb * mix(0.72, 1.32, fract(s2.y * 3.1));
  float wav = uP1.y * (0.4 + abs(s1.x));
  vec2 p = vec2(0.);
  float ds = S / 20.;
  for (int i = 0; i < 20; i++) {
    float s = (float(i) + 0.5) * ds;
    float sb = max(s - stem, 0.);
    float sn = sb / kb;
    float fr = mix(1.5, 3.2, fract(s2.w * 1.71)) * (1. + uP2.y);
    float sp = 0.28 + 0.45 * fract(s2.x * 9.13);
    float th = th0 * (1. - exp(-pow(sb / s0, 2.)))
      + th0 * 0.48 * fract(s1.w * 5.3 + 0.2) * sn * (1. - uP2.z)
      + (wav + mix(0.04, 0.14, fract(s2.y * 7.1))) * sin(sn * fr + s2.w - uTime * sp * 1.15) * smoothstep(0., 0.35, sn)
      - droop / kb * sb * (0.55 + 0.75 * s2.y) * smoothstep(0., 0.12 * kb, sb);
    p += vec2(cos(th), sin(th)) * ds;
  }
  p *= L;
  float az = (s2.z - 0.5) * 1.25;
  return vec3(p.x, p.y * cos(az), p.y * sin(az) * zs);
}

void main() {
  float u = aBd.x;
  vec4 c = uVP * uM * vec4(branchCurve(u, aS1, aS2), 1.);
  if (c.w < 0.08) {
    gl_Position = vec4(2., 2., 2., 1.);
    vA = 0.;
    return;
  }
  float lfv = uP1.z + (1. - uP1.z) * mix(0.55, 1.0, aS2.x);
  float S = u * lfv;
  float vis = uAlpha * (1. - smoothstep(uRev - 0.06, uRev + 0.001, S)) * smoothstep(0.08, 0.22, S);
  vis *= 1. - smoothstep(0.75, 1.0, u);
  vA = vis * (0.5 + 0.5 * aBd.y);
  gl_PointSize = (3.2 + aBd.y * 4.4) * uDpr * (${CAMZ.toFixed(1)} / c.w);
  gl_Position = c;
}`;

const FS_BEAD = `#version 300 es
precision highp float;
in float vA;
uniform vec3 uDeep;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.;
  float ring = smoothstep(1.0, 0.62, d) * smoothstep(0.28, 0.55, d);
  float core = smoothstep(0.55, 0.0, d) * 0.65;
  float a = (ring + core) * vA;
  o = vec4(uDeep * a, a);
}`;

function persp(f: number, a: number, n: number, fa: number): number[] {
  const t = 1 / Math.tan(f / 2);
  return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
}
function mul(a: number[], b: number[]): number[] {
  const o = new Array<number>(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  }
  return o;
}
function tr(x: number, y: number, z: number): number[] {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
}
function ry(a: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}
function rz(a: number): number[] {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
function clamp(x: number, a = 0, b = 1): number {
  return Math.min(b, Math.max(a, x));
}
function rndF(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Props = {
  /** Flip branch direction horizontally ('right' leaves from left stem, 'left' from right stem) */
  direction?: 'left' | 'right';
  className?: string;
};

/**
 * WebGL2 branching commit-strand canvas inspired by the user's strand shader,
 * adapted to Keptwork's light canvas (#ffffff) and slate-teal palette (#0f5f7a).
 * Honors prefers-reduced-motion, pauses off-screen, and cleans up GPU resources.
 */
export function CommitStrands({ direction = 'right', className = '' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const buffers: WebGLBuffer[] = [];
    const vaos: WebGLVertexArrayObject[] = [];
    const programs: WebGLProgram[] = [];
    const shaders: WebGLShader[] = [];

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) throw new Error('Shader creation failed');
      shaders.push(sh);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile error');
      }
      return sh;
    };

    const makeProg = (vs: string, fs: string) => {
      const p = gl.createProgram();
      if (!p) throw new Error('Program creation failed');
      programs.push(p);
      gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(p) || 'Program link error');
      }
      const uniforms: Record<string, WebGLUniformLocation | null> = {};
      const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let i = 0; i < count; i++) {
        const info = gl.getActiveUniform(p, i);
        if (info) uniforms[info.name] = gl.getUniformLocation(p, info.name);
      }
      return { p, u: uniforms };
    };

    const bindBuf = (data: Float32Array, loc: number, size: number, div: number) => {
      const b = gl.createBuffer();
      if (!b) return;
      buffers.push(b);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      if (loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      if (div) gl.vertexAttribDivisor(loc, div);
    };

    let pStrand: { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
    let pBead: { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

    try {
      pStrand = makeProg(VS_STRAND, FS_STRAND);
      pBead = makeProg(VS_BEAD, FS_BEAD);
    } catch {
      return;
    }

    const STRAND_COUNT = 130;
    const BEAD_COUNT = 96;
    const rnd = rndF(2026);
    const randn = () => {
      let u = 0;
      let v = 0;
      while (!u) u = rnd();
      while (!v) v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(Math.PI * 2 * v);
    };

    const s1 = new Float32Array(STRAND_COUNT * 4);
    const s2 = new Float32Array(STRAND_COUNT * 4);
    for (let i = 0; i < STRAND_COUNT; i++) {
      const sign = rnd() < 0.5 ? -1 : 1;
      const lane =
        rnd() < 0.62
          ? Math.round(randn() * 2.5) / 2.5 * 0.42 + randn() * 0.03
          : sign * (0.06 + 0.68 * Math.pow(rnd(), 0.7));
      s1.set([clamp(lane, -0.85, 0.85), rnd(), rnd(), rnd()], i * 4);
      s2.set([rnd(), 0.8 + rnd() * 0.4, rnd(), rnd() * Math.PI * 2], i * 4);
    }

    const base = new Float32Array((SEG + 1) * 4);
    for (let i = 0; i <= SEG; i++) {
      base.set([i / SEG, -1, i / SEG, 1], i * 4);
    }

    const vaoS = gl.createVertexArray();
    if (!vaoS) return;
    vaos.push(vaoS);
    gl.bindVertexArray(vaoS);
    bindBuf(base, gl.getAttribLocation(pStrand.p, 'aB'), 2, 0);
    bindBuf(s1, gl.getAttribLocation(pStrand.p, 'aS1'), 4, 1);
    bindBuf(s2, gl.getAttribLocation(pStrand.p, 'aS2'), 4, 1);

    const b1 = new Float32Array(BEAD_COUNT * 4);
    const b2 = new Float32Array(BEAD_COUNT * 4);
    const bd = new Float32Array(BEAD_COUNT * 2);
    for (let i = 0; i < BEAD_COUNT; i++) {
      const idx = Math.floor(rnd() * STRAND_COUNT);
      b1.set(s1.subarray(idx * 4, idx * 4 + 4), i * 4);
      b2.set(s2.subarray(idx * 4, idx * 4 + 4), i * 4);
      bd.set([0.2 + 0.72 * Math.pow(rnd(), 0.7), rnd()], i * 2);
    }

    const vaoB = gl.createVertexArray();
    if (!vaoB) return;
    vaos.push(vaoB);
    gl.bindVertexArray(vaoB);
    bindBuf(b1, gl.getAttribLocation(pBead.p, 'aS1'), 4, 1);
    bindBuf(b2, gl.getAttribLocation(pBead.p, 'aS2'), 4, 1);
    bindBuf(bd, gl.getAttribLocation(pBead.p, 'aBd'), 2, 1);
    gl.bindVertexArray(null);

    let dpr = 1;
    let width = 1;
    let height = 1;
    let hw = HH;
    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;
    let visible = true;
    let rafId = 0;
    let startTime: number | null = null;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      width = Math.round(rect.width * dpr);
      height = Math.round(rect.height * dpr);
      canvas.width = width;
      canvas.height = height;
      hw = HH * (rect.width / rect.height);
    };

    const deep: [number, number, number] = [0.06, 0.37, 0.48]; // #0f5f7a
    const mid: [number, number, number] = [0.16, 0.56, 0.69]; // #298fb0
    const hi: [number, number, number] = [0.48, 0.78, 0.88]; // soft sky teal

    const draw = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = (now - startTime) / 1000;
      const rev = reducedMotion ? 1 : 1 - Math.pow(1 - clamp(elapsed / 1.55), 3);
      const fill = reducedMotion ? 1 : 0.35 + 0.65 * (1 - Math.pow(1 - clamp((elapsed - 0.1) / 1.3), 3));

      smoothX += (pointerX - smoothX) * 0.06;
      smoothY += (pointerY - smoothY) * 0.06;

      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      // Normal alpha blending for crisp translucent teal lines on a pure white canvas
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      const vp = mul(persp(FOV, width / Math.max(height, 1), 0.05, 60), tr(0, 0, -CAMZ));
      const flip: number[] =
        direction === 'left'
          ? [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
          : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      const originX = direction === 'left' ? hw * 1.04 : -hw * 1.04;
      const originY = -0.05 + smoothY * 0.12;
      const model = mul(
        mul(mul(tr(originX, originY, 0), flip), rz(smoothY * 0.05)),
        ry(0.14 + smoothX * 0.12),
      );

      const p0: [number, number, number, number] = [2.15 * hw, 1.45, 0.06, 0.5];
      const p1: [number, number, number, number] = [0.28, 0.08, 0.09, 1];
      const p2: [number, number, number, number] = [0.9, 0.1, 0.15, 0];

      gl.useProgram(pStrand.p);
      gl.uniformMatrix4fv(pStrand.u.uVP, false, vp);
      gl.uniformMatrix4fv(pStrand.u.uM, false, model);
      gl.uniform4fv(pStrand.u.uP0, p0);
      gl.uniform4fv(pStrand.u.uP1, p1);
      gl.uniform4fv(pStrand.u.uP2, p2);
      gl.uniform2f(pStrand.u.uRes, width, height);
      gl.uniform1f(pStrand.u.uRev, rev);
      gl.uniform1f(pStrand.u.uTime, reducedMotion ? 0 : elapsed);
      gl.uniform1f(pStrand.u.uDpr, dpr);
      gl.uniform1f(pStrand.u.uFill, fill);
      gl.uniform1f(pStrand.u.uAlpha, 0.42);
      gl.uniform1f(pStrand.u.uWidth, 2.0);
      gl.uniform3fv(pStrand.u.uHi, hi);
      gl.uniform3fv(pStrand.u.uMid, mid);
      gl.uniform3fv(pStrand.u.uDeep, deep);
      gl.bindVertexArray(vaoS);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, STRAND_COUNT);

      gl.useProgram(pBead.p);
      gl.uniformMatrix4fv(pBead.u.uVP, false, vp);
      gl.uniformMatrix4fv(pBead.u.uM, false, model);
      gl.uniform4fv(pBead.u.uP0, p0);
      gl.uniform4fv(pBead.u.uP1, p1);
      gl.uniform4fv(pBead.u.uP2, p2);
      gl.uniform1f(pBead.u.uRev, rev);
      gl.uniform1f(pBead.u.uTime, reducedMotion ? 0 : elapsed);
      gl.uniform1f(pBead.u.uDpr, dpr);
      gl.uniform1f(pBead.u.uAlpha, 0.6);
      gl.uniform3fv(pBead.u.uDeep, deep);
      gl.bindVertexArray(vaoB);
      gl.drawArraysInstanced(gl.POINTS, 0, 1, BEAD_COUNT);
      gl.bindVertexArray(null);
    };

    const tick = (now: number) => {
      if (!visible || reducedMotion) return;
      draw(now);
      rafId = window.requestAnimationFrame(tick);
    };

    const handleMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) draw(performance.now());
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !reducedMotion) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(tick);
        }
      },
      { threshold: 0.05 },
    );
    io.observe(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      window.cancelAnimationFrame(rafId);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);

    resize();
    draw(performance.now());
    if (!reducedMotion) {
      window.addEventListener('pointermove', handleMove, { passive: true });
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      ro.disconnect();
      io.disconnect();
      vaos.forEach((v) => gl.deleteVertexArray(v));
      buffers.forEach((b) => gl.deleteBuffer(b));
      programs.forEach((p) => gl.deleteProgram(p));
      shaders.forEach((s) => gl.deleteShader(s));
    };
  }, [direction]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block h-full w-full ${className}`}
    />
  );
}
