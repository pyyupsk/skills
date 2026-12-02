// Grainy gradient background: a near-black ground, 2 or 3 soft fields of colour, edges dithered into sand,
// white grain over everything, drifting so slowly it looks almost still. Plain WebGL 1, no dependencies.
//
//   import { mountGrain } from './grain.js';
//   const draw = mountGrain(canvas, { colors: ['#3c8fd3', '#e0b07a', '#1d5f8a'], seed: 'cover-1' });
//   draw(0.3);                                   // a still: any phase 0..1
//   draw(frame / loopFrames, frame);             // a loop: phase 0..1 meets itself, frame steps the grain
//   const stop = animate(canvas, draw);          // live page: 6 s loop, still under reduced motion, paused off screen
//   draw.destroy();                              // free the WebGL context on unmount
//
// Options:
//   colors  2 or 3 hex colours. The first field is the largest and brightest.
//   seed    a string or number. It places the fields, so each image gets its own layout. Same seed, same image.
//   quiet   up to 4 boxes [x0, y0, x1, y1] in 0..1 of the frame (y down) where text sits. The light keeps out of them.
//   dpr     device pixel ratio of the canvas. Grain stays the same size at any render scale. Default window.devicePixelRatio.
//   drift   how far each field moves over one loop, in fractions of the frame. Default 0.004: almost still.
//   grain   strength of the white grain. Default 1. The grain also dithers away 8-bit banding, so keep it at 0.5 or more.
//
// Resize: set canvas.width / height, then draw. The shader picks up the new size on the next draw.

const FRAG = `
precision highp float;
uniform vec2 res; uniform float dpr; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform float n;
uniform float t; uniform float tick; uniform float seed; uniform float drift; uniform float grain;
uniform vec4 quiet[4];
const float TAU = 6.2831853;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float h1(float k){ return fract(sin(k * 91.3458 + seed * 17.13) * 47453.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// one soft field: a seeded centre that can sit past an edge, a seeded size, and a small circle walked once per loop
float field(vec2 uv, vec2 a, float k){
  vec2 c = vec2(h1(k), h1(k + 3.1)) * vec2(1.2, 1.0) - vec2(0.1, 0.0);
  c += drift * vec2(cos(TAU * (t + h1(k + 7.0))), sin(TAU * (t + h1(k + 7.0))));
  float r = 0.24 + 0.16 * h1(k + 5.0);
  return exp(-pow(distance(uv * a, c * a) / r, 2.0));
}
void main(){
  vec2 uv = gl_FragCoord.xy / res; uv.y = 1.0 - uv.y;
  vec2 px = floor(gl_FragCoord.xy / dpr);
  vec2 a = vec2(res.x / res.y, 1.0);
  // a low warp so the fields are not perfect circles
  vec2 w = uv + 0.06 * vec2(vnoise(uv * 2.5 + seed + vec2(cos(TAU * t), sin(TAU * t)) * 0.03) - 0.5, vnoise(uv * 2.5 - seed + 4.0) - 0.5);
  float f0 = field(w, a, 1.0), f1 = field(w, a, 2.0) * 0.9, f2 = n > 2.5 ? field(w, a, 3.0) * 0.7 : 0.0;
  float v = f0 + f1 + f2;
  vec3 col = (c0 * f0 + c1 * f1 + c2 * f2) / max(v, 1e-3);
  // dithered edge: each pixel's threshold is jittered, so the falloff turns into sand instead of a blur
  float g = hash(px * 0.73 + tick * 13.1);
  float m = smoothstep(0.12, 0.95, v + (g - 0.5) * 0.55);
  // quiet boxes: a wide soft shade, so it reads as light falling off, not a box
  float q = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 d = max(quiet[i].xy - uv, uv - quiet[i].zw) * a;
    q = max(q, 1.0 - smoothstep(0.0, 0.35, length(max(d, 0.0))));
  }
  m *= 1.0 - 0.85 * q;
  col = mix(vec3(0.02), col, m);
  // white grain over everything, brighter in the colour than in the dark, like dust catching the light
  float s = hash(px + tick * 7.7);
  col += vec3(0.92, 0.94, 0.96) * pow(s, 3.0) * mix(0.1, 0.22, m) * grain;
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (h) => {
  if (!/^#?[0-9a-f]{6}$/i.test(h)) {
    throw new Error(`grainy-gradient: colour ${h} is not 6-digit hex`);
  }

  return [0, 2, 4].map((i) => parseInt(h.replace('#', '').slice(i, i + 2), 16) / 255);
};
const seedOf = (s) =>
  typeof s === 'number'
    ? s
    : Array.from(String(s)).reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 997, 7) / 97;

export function mountGrain(
  canvas,
  { colors, seed = 0, quiet = [], dpr, drift = 0.004, grain = 1 },
) {
  if (colors.length < 2 || colors.length > 3) {
    throw new Error('grainy-gradient: give 2 or 3 colours');
  }

  const ratio = dpr ?? (typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });

  if (!gl) {
    throw new Error(
      'grainy-gradient: WebGL is not available (headless Chrome needs a GL backend such as SwiftShader or swangle). Use the CSS fallback',
    );
  }

  const sh = (kind, src) => {
    const o = gl.createShader(kind);
    gl.shaderSource(o, src);
    gl.compileShader(o);

    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(o));
    }

    return o;
  };
  const p = gl.createProgram();
  gl.attachShader(
    p,
    sh(gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'),
  );
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = (name) => gl.getUniformLocation(p, name);
  const c = colors.map(rgb);
  gl.uniform1f(u('dpr'), ratio);
  gl.uniform3fv(u('c0'), c[0]);
  gl.uniform3fv(u('c1'), c[1]);
  gl.uniform3fv(u('c2'), c[2] ?? c[1]);
  gl.uniform1f(u('n'), c.length);
  gl.uniform1f(u('seed'), seedOf(seed));
  gl.uniform1f(u('drift'), drift);
  gl.uniform1f(u('grain'), grain);
  // unused quiet slots are an empty box far outside the frame
  gl.uniform4fv(
    u('quiet'),
    [0, 1, 2, 3].flatMap((i) => quiet[i] ?? [9, 9, 9, 9]),
  );
  const ut = u('t');
  const utick = u('tick');
  const ures = u('res');
  let w = 0;
  let h = 0;
  // t: loop phase 0..1. frame: steps the grain; it changes every 3rd frame so it reads as film, not static
  const draw = (t = 0, frame = 0) => {
    if (canvas.width !== w || canvas.height !== h) {
      [w, h] = [canvas.width, canvas.height];
      gl.viewport(0, 0, w, h);
      gl.uniform2f(ures, w, h);
    }

    gl.uniform1f(ut, t);
    // wrap the grain step: a huge value inside sin() loses precision and the grain turns into stripes
    gl.uniform1f(utick, Math.floor(frame / 3) % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  draw.destroy = () => gl.getExtension('WEBGL_lose_context')?.loseContext();

  return draw;
}

// Play a mounted draw as a live loop. Draws one still under prefers-reduced-motion, pauses while the canvas is off
// screen (requestAnimationFrame already pauses in a hidden tab), and keys frames to the clock, not to the refresh rate.
export function animate(canvas, draw, { seconds = 6, fps = 60, still = 0.3 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    draw(still);

    return () => {};
  }

  const loop = seconds * fps;
  let raf = 0;
  const tick = (now) => {
    const f = Math.floor((now / 1000) * fps);
    draw((f % loop) / loop, f);
    raf = requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);

    if (e.isIntersecting) {
      raf = requestAnimationFrame(tick);
    }
  });
  io.observe(canvas);

  return () => {
    cancelAnimationFrame(raf);
    io.disconnect();
  };
}
