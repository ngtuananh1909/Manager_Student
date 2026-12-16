import React, { useEffect, useRef } from 'react';

export type WebGLVfxMode = 'eclipse_sever' | 'celestial_summon' | 'prism_aurora';

export interface WebGLVfxCanvasProps {
  mode: WebGLVfxMode;
  primaryHex?: string;
  secondaryHex?: string;
  accentHex?: string;
  /** 0..1 normalized climax intensity (e.g. bursts at impact/reveal). */
  intensity?: number;
  /** Optional shared pointer ref (-1..1) for live parallax/refraction. */
  pointerRef?: React.RefObject<{ x?: number; y?: number; currentX?: number; currentY?: number; targetX?: number; targetY?: number } | null>;
  /** CSS blend mode (default 'screen' so it layers cleanly over backdrops). */
  blendMode?: React.CSSProperties['mixBlendMode'];
  opacity?: number;
  className?: string;
  style?: React.CSSProperties;
}

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Shared noise + 3 bespoke AAA anime/JRPG GPU fragment modes:
//   u_mode = 0 -> eclipse_sever (volumetric eclipse corona + diagonal meridian katana slash + shockwave)
//   u_mode = 1 -> celestial_summon (sacred vortex starfall + prismatic supernova ring + god-rays)
//   u_mode = 2 -> prism_aurora (luminous crystal prism dispersion + volumetric ribbons + embers)
const FRAG_SRC = `
precision highp float;

varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_intensity;
uniform vec2 u_pointer;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform float u_mode;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p * 2.03;
    a *= 0.5;
  }
  return v;
}

vec3 renderEclipseSever(vec2 p, float t, float k) {
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Volumetric solar eclipse corona with fBM plasma flares
  float flare = fbm(vec2(ang * 3.0 + t * 0.45, r * 3.6 - t * 0.85));
  float ringDist = abs(r - (0.34 + 0.025 * sin(t * 2.2)));
  float corona = exp(-ringDist * 14.0) * (0.75 + 0.9 * flare);
  float outerHalo = exp(-r * 2.4) * (0.45 + 0.65 * flare);

  // Radial god-rays rotating subtly
  float rays = pow(max(0.0, sin(ang * 10.0 - t * 0.7) * 0.5 + 0.5), 4.0) * exp(-r * 1.9);

  // Diagonal katana meridian slash with RGB chromatic split
  float slashAngle = -0.38;
  vec2 sp = vec2(
    p.x * cos(slashAngle) - p.y * sin(slashAngle),
    p.x * sin(slashAngle) + p.y * cos(slashAngle)
  );
  float slashPulse = smoothstep(0.35, 1.0, sin(t * 2.4) * 0.5 + 0.5) * 0.65 + k * 0.75;
  float slashCore = exp(-abs(sp.y) * 58.0) * exp(-abs(sp.x) * 0.85) * slashPulse;
  float slashR = exp(-abs(sp.y + 0.012) * 28.0) * exp(-abs(sp.x) * 0.9) * slashPulse;
  float slashB = exp(-abs(sp.y - 0.012) * 28.0) * exp(-abs(sp.x) * 0.9) * slashPulse;

  // Expanding shockwave ring
  float waveR = fract(t * 0.42) * 1.35;
  float wave = exp(-abs(r - waveR) * 26.0) * (1.0 - waveR / 1.35) * (0.45 + 0.65 * k);

  // Floating embers
  vec2 ep = p * 8.0 + vec2(0.0, -t * 1.4);
  float ember = smoothstep(0.86, 0.99, noise(ep)) * exp(-r * 1.1);

  vec3 col = u_c1 * (corona * 1.35 + outerHalo * 0.55)
           + u_c2 * (rays * 0.7 + wave * 0.9 + ember * 0.95)
           + u_c3 * (slashCore * 1.6 + corona * 0.35);
  col.r += slashR * 0.75;
  col.b += slashB * 0.55;
  return col;
}

vec3 renderCelestialSummon(vec2 p, float t, float k) {
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Rotating sacred vortex spiral
  float swirl = fbm(vec2(ang * 2.5 + r * 4.5 - t * 1.3, r * 3.0 - t * 0.9));
  float vortex = exp(-r * 1.75) * (0.65 + 1.1 * swirl);

  // Sacred 6-point starlight rays
  float starRays = pow(abs(cos(ang * 3.0 + t * 0.55)), 10.0) * exp(-r * 1.65);
  float fineRays = pow(abs(sin(ang * 6.0 - t * 0.35)), 14.0) * exp(-r * 2.1);

  // Prismatic supernova shockwave ring with RGB dispersion
  float ringR = 0.28 + 0.58 * fract(t * 0.52);
  float fade = 1.0 - fract(t * 0.52);
  float ringRed = exp(-abs(r - (ringR + 0.015)) * 30.0) * fade;
  float ringGrn = exp(-abs(r - ringR) * 32.0) * fade;
  float ringBlu = exp(-abs(r - (ringR - 0.015)) * 30.0) * fade;

  // Vertical starfall beam
  float beam = exp(-abs(p.x) * 26.0) * exp(-abs(p.y) * 0.7) * (0.4 + 0.85 * k);

  // Twinkling starfield
  float stars = pow(noise(p * 26.0 + vec2(t * 0.25, -t * 0.45)), 8.0) * 2.2;

  vec3 col = u_c1 * (vortex * 0.95 + fineRays * 0.8)
           + u_c2 * (starRays * 1.2 + beam * 0.9)
           + u_c3 * (stars * 0.85 + exp(-r * 6.5) * (0.7 + 0.8 * k));
  col += vec3(ringRed, ringGrn, ringBlu) * (0.75 + 0.65 * k);
  return col;
}

vec3 renderPrismAurora(vec2 p, float t, float k) {
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Flowing prismatic aurora ribbons
  float w1 = sin(p.x * 3.2 + t * 1.1 + fbm(p * 2.4 + t * 0.35) * 2.8);
  float ribbon1 = exp(-abs(p.y - w1 * 0.24) * 9.0);
  float w2 = cos(p.x * 2.6 - t * 0.9 + fbm(p * 3.0 - t * 0.3) * 2.4);
  float ribbon2 = exp(-abs(p.y - w2 * 0.28) * 10.0);

  // Crystalline lens bloom at center
  float core = exp(-r * 3.2) * (0.65 + 0.6 * k);
  float prism = pow(max(0.0, cos(ang * 4.0 + t * 0.6)), 8.0) * exp(-r * 2.0);
  float sparkle = smoothstep(0.84, 0.99, noise(p * 16.0 + vec2(t * 0.5, -t * 0.7)));

  vec3 col = u_c1 * (ribbon1 * 0.85 + core * 0.9)
           + u_c2 * (ribbon2 * 0.8 + prism * 1.0)
           + u_c3 * (sparkle * 0.95 + core * 0.45);
  return col;
}

void main() {
  vec2 aspect = vec2(u_res.x / max(1.0, u_res.y), 1.0);
  vec2 p = (v_uv - 0.5) * 2.0 * aspect;
  p -= u_pointer * vec2(0.14, -0.10);

  vec3 col;
  if (u_mode < 0.5) {
    col = renderEclipseSever(p, u_time, u_intensity);
  } else if (u_mode < 1.5) {
    col = renderCelestialSummon(p, u_time, u_intensity);
  } else {
    col = renderPrismAurora(p, u_time, u_intensity);
  }

  // Soft edge vignette so shader never clips harshly at viewport edges
  float vig = smoothstep(1.9, 0.15, length(p / aspect));
  col *= vig * (0.68 + 0.45 * u_intensity);

  // Tone-map gently so hot cores stay luminous without muddy banding
  col = col / (1.0 + col * 0.38);
  float alpha = clamp(max(col.r, max(col.g, col.b)) * 1.15, 0.0, 0.95);
  gl_FragColor = vec4(col, alpha);
}
`;

function hexToRgb01(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255,
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
    ];
  }
  return fallback;
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export const WebGLVfxCanvas: React.FC<WebGLVfxCanvasProps> = ({
  mode,
  primaryHex = '#ef4444',
  secondaryHex = '#f59e0b',
  accentHex = '#fef08a',
  intensity = 0.85,
  pointerRef,
  blendMode = 'screen',
  opacity = 0.82,
  className = '',
  style,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ mode, primaryHex, secondaryHex, accentHex, intensity });
  propsRef.current = { mode, primaryHex, secondaryHex, accentHex, intensity };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });
    if (!gl) return; // Graceful no-op fallback if WebGL unavailable

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return;
    }

    const prog = gl.createProgram();
    if (!prog) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uIntensity = gl.getUniformLocation(prog, 'u_intensity');
    const uPointer = gl.getUniformLocation(prog, 'u_pointer');
    const uC1 = gl.getUniformLocation(prog, 'u_c1');
    const uC2 = gl.getUniformLocation(prog, 'u_c2');
    const uC3 = gl.getUniformLocation(prog, 'u_c3');
    const uMode = gl.getUniformLocation(prog, 'u_mode');

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    const t0 = performance.now();
    const render = (now: number) => {
      resize();
      const { mode: m, primaryHex: c1h, secondaryHex: c2h, accentHex: c3h, intensity: inten } = propsRef.current;
      const c1 = hexToRgb01(c1h, [0.94, 0.27, 0.27]);
      const c2 = hexToRgb01(c2h, [0.96, 0.62, 0.04]);
      const c3 = hexToRgb01(c3h, [1.0, 0.94, 0.54]);
      const ptr = pointerRef?.current;
      const px = ptr?.x ?? ptr?.currentX ?? ptr?.targetX ?? 0;
      const py = ptr?.y ?? ptr?.currentY ?? ptr?.targetY ?? 0;
      const modeIdx = m === 'eclipse_sever' ? 0.0 : m === 'celestial_summon' ? 1.0 : 2.0;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - t0) * 0.001);
      gl.uniform1f(uIntensity, Math.max(0.1, Math.min(1.5, inten)));
      gl.uniform2f(uPointer, px, py);
      gl.uniform3f(uC1, c1[0], c1[1], c1[2]);
      gl.uniform3f(uC2, c2[0], c2[1], c2[2]);
      gl.uniform3f(uC3, c3[0], c3[1], c3[2]);
      gl.uniform1f(uMode, modeIdx);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {}
    };
  }, [pointerRef]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        mixBlendMode: blendMode,
        opacity,
        ...style,
      }}
    />
  );
};

export default WebGLVfxCanvas;
