/**
 * INK CONTRACT. mountStage writes three CSS custom properties on the `root`
 * element it receives. They follow the scene's daylight (0 night .. 1 day),
 * including the sky daylight offset, and are updated at most once per frame,
 * only when the value changed.
 *
 *   --ink         text colour, hex. Night #f6e9d6 (cream) .. day #2a1a22 (plum ink).
 *   --ink-soft    same hue at 72% alpha, for body text: rgba(r, g, b, 0.72).
 *   --ink-shadow  text-shadow. Night 0 1px 18px rgba(0, 0, 0, 0.55) ..
 *                 day 0 1px 14px rgba(255, 255, 255, 0.5), interpolated between.
 *
 * They are only set when WebGL mounts. dispose() removes them, so UI CSS
 * should give them fallbacks: var(--ink, #f6e9d6).
 */
import { hexToRgb, lookAt, type Look } from './looks';
import { stageFragmentShader, stageVertexShader } from './stage-shaders';

export interface Stage {
  setProgress(value: number): void;
  setDaylight(offset: number): void;
  setForest(on: boolean): void;
  setPointer(x: number, y: number): void;
  setScroll(value: number): void;
  dispose(): void;
}

type Rgb = readonly [number, number, number];
type ColorKey = 'top' | 'bottom' | 'glow' | 'accent';
type ValueKey = 'daylight' | 'stars' | 'clouds' | 'rain' | 'mountains' | 'trees' | 'city' | 'bokeh' | 'lake' | 'neon' | 'mist';

interface Sample {
  colors: Record<ColorKey, Rgb>;
  values: Record<ValueKey, number>;
}

const UNIFORMS = [
  'uResolution', 'uTime', 'uScroll', 'uPointer',
  'uTop', 'uBottom', 'uGlow', 'uAccent',
  'uDaylight', 'uStars', 'uClouds', 'uRain', 'uMountains', 'uTrees',
  'uCity', 'uBokeh', 'uLake', 'uNeon', 'uMist', 'uHead', 'uChapters', 'uMotion',
] as const;
type UniformName = (typeof UNIFORMS)[number];

const COLOR_KEYS: readonly ColorKey[] = ['top', 'bottom', 'glow', 'accent'];
const VALUE_KEYS: readonly ValueKey[] = [
  'daylight', 'stars', 'clouds', 'rain', 'mountains', 'trees', 'city', 'bokeh', 'lake', 'neon', 'mist',
];

const MOBILE_PIXEL_BUDGET = 360_000;
const DESKTOP_PIXEL_BUDGET = 760_000;
const DESKTOP_MAX_RATIO = 1.5;
const DESKTOP_FPS = 60;
const MOBILE_FPS = 30;
// Exponential ease rates, per second. Values and colours follow the target smoothly.
const VALUE_EASE = 3.5;
const PARALLAX_EASE = 2.5;
// The thread head glides towards the reader's chapter position.
const HEAD_EASE = 4;
// Ink endpoints for the text colour, night and day.
const INK_NIGHT: Rgb = [0xf6, 0xe9, 0xd6];
const INK_DAY: Rgb = [0x2a, 0x1a, 0x22];
const INK_SOFT_ALPHA = 0.72;
const INK_VARS = ['--ink', '--ink-soft', '--ink-shadow'] as const;

interface Pipeline {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  uniforms: Record<UniformName, WebGLUniformLocation | null>;
}

function clampUnit(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, -1), 1) : 0;
}

function clamp01(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

function mixRgb(a: Rgb, b: Rgb, k: number): Rgb {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function sampleOf(look: Look, daylightOffset: number, forest: boolean): Sample {
  return {
    colors: {
      top: hexToRgb(look.top),
      bottom: hexToRgb(look.bottom),
      glow: hexToRgb(look.glow),
      accent: hexToRgb(look.accent),
    },
    values: {
      daylight: clamp01(look.daylight + daylightOffset),
      stars: look.stars,
      clouds: look.clouds,
      rain: look.rain,
      mountains: look.mountains,
      trees: forest ? 1 : look.trees,
      city: look.city,
      bokeh: look.bokeh,
      lake: look.lake,
      neon: look.neon,
      mist: look.mist,
    },
  };
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('No se pudo crear el shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'Error de compilacion');
  }
  return shader;
}

function createPipeline(gl: WebGL2RenderingContext): Pipeline {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, stageVertexShader);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, stageFragmentShader);
  const program = gl.createProgram();
  if (!program) throw new Error('No se pudo crear el programa');
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.bindAttribLocation(program, 0, 'aPosition');
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'Error de enlace');
  }
  gl.useProgram(program);

  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  if (!vao || !buffer) throw new Error('No se pudo crear los buffers');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  // One oversized triangle covers the viewport: a single draw call.
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {} as Record<UniformName, WebGLUniformLocation | null>;
  for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name);
  return { program, vao, buffer, uniforms };
}

function buildOrNull(
  gl: WebGL2RenderingContext,
  looks: readonly Look[],
): { pipeline: Pipeline; current: Sample } | undefined {
  try {
    // Validate every look up front so a bad colour cannot throw inside the frame loop.
    for (const look of looks) sampleOf(look, 0, false);
    const pipeline = createPipeline(gl);
    const current = sampleOf(lookAt(0, looks), 0, false);
    return { pipeline, current };
  } catch {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return undefined;
  }
}

/**
 * Mounts the full-screen parallax sky behind the story. Returns undefined when
 * WebGL2 or the shaders are unavailable; nothing is left in the DOM in that case.
 */
export function mountStage(root: HTMLElement, looks: readonly Look[]): Stage | undefined {
  if (looks.length === 0) return undefined;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) return undefined;
  const gl: WebGL2RenderingContext = context;

  const built = buildOrNull(gl, looks);
  if (!built) return undefined;
  const { pipeline, current } = built;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 720px), (pointer: coarse)');

  // Targets, set by the public API.
  let progress = 0;
  let daylightOffset = 0;
  // The thread head, eased from progress. Under reduced motion it rests at progress.
  let head = 0;
  const chapterCount = looks.length;
  let forest = false;
  const target = { x: 0, y: 0, scroll: 0 };
  // Smoothed parallax offsets actually sent to the shader.
  const offset = { x: 0, y: 0, scroll: 0 };

  let elapsed = 0;
  let lastDraw = 0;
  let rafId = 0;
  let staticRaf = 0;
  let inkRaf = 0;
  let lastInk = '';
  let disposed = false;

  // Writes the ink variables once, when their value changed. Runs at most once per frame.
  function writeInk() {
    inkRaf = 0;
    if (disposed) return;
    const d = clamp01(lookAt(progress, looks).daylight + daylightOffset);
    const [r, g, b] = mixRgb(INK_NIGHT, INK_DAY, d).map((c) => Math.round(c));
    const ink = `#${[r, g, b].map((c) => (c ?? 0).toString(16).padStart(2, '0')).join('')}`;
    const soft = `rgba(${r}, ${g}, ${b}, ${INK_SOFT_ALPHA})`;
    const shade = mixRgb([0, 0, 0], [255, 255, 255], d).map((c) => Math.round(c));
    const alpha = (0.55 + (0.5 - 0.55) * d).toFixed(2);
    const blur = (18 + (14 - 18) * d).toFixed(1);
    const shadow = `0 1px ${blur}px rgba(${shade.join(', ')}, ${alpha})`;
    const key = `${ink}|${soft}|${shadow}`;
    if (key === lastInk) return;
    lastInk = key;
    const style = root.style;
    style.setProperty('--ink', ink);
    style.setProperty('--ink-soft', soft);
    style.setProperty('--ink-shadow', shadow);
  }

  function scheduleInk() {
    if (disposed || inkRaf !== 0) return;
    inkRaf = requestAnimationFrame(writeInk);
  }

  function animating(): boolean {
    return !disposed && !reduced.matches && !document.hidden;
  }

  function frameInterval(): number {
    return 1000 / (mobile.matches ? MOBILE_FPS : DESKTOP_FPS);
  }

  function resize() {
    if (disposed) return;
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    if (cssWidth <= 0 || cssHeight <= 0) return;
    const budget = mobile.matches ? MOBILE_PIXEL_BUDGET : DESKTOP_PIXEL_BUDGET;
    const cap = mobile.matches ? 1 : DESKTOP_MAX_RATIO;
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      cap,
      Math.sqrt(budget / (cssWidth * cssHeight)),
    );
    const width = Math.max(1, Math.floor(cssWidth * ratio));
    const height = Math.max(1, Math.floor(cssHeight * ratio));
    if (width === canvas.width && height === canvas.height) return;
    canvas.width = width;
    canvas.height = height;
    requestStatic();
  }

  // Advances the smoothed state. Reduced motion snaps to the target and zeroes parallax.
  function step(dt: number) {
    const next = sampleOf(lookAt(progress, looks), daylightOffset, forest);
    const still = reduced.matches;
    const k = still ? 1 : 1 - Math.exp(-dt * VALUE_EASE);
    for (const key of COLOR_KEYS) current.colors[key] = mixRgb(current.colors[key], next.colors[key], k);
    for (const key of VALUE_KEYS) current.values[key] += (next.values[key] - current.values[key]) * k;
    head = still ? progress : head + (progress - head) * (1 - Math.exp(-dt * HEAD_EASE));
    const kp = still ? 1 : 1 - Math.exp(-dt * PARALLAX_EASE);
    offset.x = still ? 0 : offset.x + (target.x - offset.x) * kp;
    offset.y = still ? 0 : offset.y + (target.y - offset.y) * kp;
    offset.scroll = still ? 0 : offset.scroll + (target.scroll - offset.scroll) * kp;
  }

  function draw() {
    const u = pipeline.uniforms;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform1f(u.uTime, elapsed);
    gl.uniform1f(u.uScroll, offset.scroll);
    gl.uniform2f(u.uPointer, offset.x, offset.y);
    const { top, bottom, glow, accent } = current.colors;
    gl.uniform3f(u.uTop, top[0], top[1], top[2]);
    gl.uniform3f(u.uBottom, bottom[0], bottom[1], bottom[2]);
    gl.uniform3f(u.uGlow, glow[0], glow[1], glow[2]);
    gl.uniform3f(u.uAccent, accent[0], accent[1], accent[2]);
    const v = current.values;
    gl.uniform1f(u.uDaylight, v.daylight);
    gl.uniform1f(u.uStars, v.stars);
    gl.uniform1f(u.uClouds, v.clouds);
    gl.uniform1f(u.uRain, v.rain);
    gl.uniform1f(u.uMountains, v.mountains);
    gl.uniform1f(u.uTrees, v.trees);
    gl.uniform1f(u.uCity, v.city);
    gl.uniform1f(u.uBokeh, v.bokeh);
    gl.uniform1f(u.uLake, v.lake);
    gl.uniform1f(u.uNeon, v.neon);
    gl.uniform1f(u.uMist, v.mist);
    gl.uniform1f(u.uHead, head);
    gl.uniform1f(u.uChapters, chapterCount);
    gl.uniform1f(u.uMotion, reduced.matches ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now: number) {
    rafId = 0;
    if (!animating()) return;
    const interval = frameInterval();
    if (lastDraw !== 0 && now - lastDraw < interval - 1) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    const dt = lastDraw !== 0 ? Math.min((now - lastDraw) / 1000, 0.1) : interval / 1000;
    lastDraw = now;
    elapsed += dt;
    step(dt);
    draw();
    rafId = requestAnimationFrame(frame);
  }

  // Reduced motion draws a single still frame, on demand.
  function requestStatic() {
    if (disposed || staticRaf !== 0 || !reduced.matches || document.hidden) return;
    staticRaf = requestAnimationFrame(() => {
      staticRaf = 0;
      if (disposed) return;
      step(0);
      draw();
    });
  }

  function sync() {
    if (disposed) return;
    if (animating()) {
      if (rafId === 0) {
        lastDraw = 0;
        rafId = requestAnimationFrame(frame);
      }
      return;
    }
    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    requestStatic();
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (rafId !== 0) cancelAnimationFrame(rafId);
    if (staticRaf !== 0) cancelAnimationFrame(staticRaf);
    if (inkRaf !== 0) cancelAnimationFrame(inkRaf);
    rafId = 0;
    staticRaf = 0;
    inkRaf = 0;
    for (const name of INK_VARS) root.style.removeProperty(name);
    window.removeEventListener('resize', resize);
    document.removeEventListener('visibilitychange', sync);
    reduced.removeEventListener('change', sync);
    mobile.removeEventListener('change', resize);
    canvas.removeEventListener('webglcontextlost', dispose);
    gl.deleteBuffer(pipeline.buffer);
    gl.deleteVertexArray(pipeline.vao);
    gl.deleteProgram(pipeline.program);
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  // First frame before the canvas is visible, so there is no empty flash.
  resize();
  draw();
  writeInk();

  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    zIndex: '0',
    pointerEvents: 'none',
    display: 'block',
  });
  root.prepend(canvas);

  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  mobile.addEventListener('change', resize);
  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  sync();

  return {
    setProgress(value) {
      progress = value;
      requestStatic();
      scheduleInk();
    },
    setDaylight(offsetValue) {
      daylightOffset = clampUnit(offsetValue);
      requestStatic();
      scheduleInk();
    },
    setForest(on) {
      forest = on;
      requestStatic();
    },
    setPointer(x, y) {
      target.x = clampUnit(x);
      target.y = clampUnit(y);
    },
    setScroll(value) {
      target.scroll = clampUnit(value);
    },
    dispose,
  };
}
