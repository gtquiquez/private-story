import { filmFragmentShader, filmVertexShader } from './film-shaders';

export interface FilmGrade {
  setSky(value: number): void;
  setForest(on: boolean): void;
  setPointer(x: number, y: number): void;
  setScroll(value: number): void;
  dispose(): void;
}

const DESKTOP_PIXEL_BUDGET = 760_000;
const MOBILE_PIXEL_BUDGET = 360_000;
const NEAR_TREES = 64;
const FAR_TREES = 96;
const MAX_FRAME_SECONDS = 0.066;
const SKY_RATE = 1.4;
const FOREST_RATE = 1.8;
const POINTER_RATE = 3.5;
const SCROLL_RATE = 3;

export function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

export function clampAxis(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(-1, value)) : 0;
}

// Night-to-day mix: smoothstep easing so the sky settles gently at both ends.
export function skyCurve(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

// Frame-rate independent exponential smoothing toward a target.
export function approach(current: number, target: number, rate: number, seconds: number): number {
  if (!(seconds > 0)) return current;
  return current + (target - current) * (1 - Math.exp(-rate * seconds));
}

// Visible fraction of the image (0..1 per axis) for a centred cover fit.
export function coverFit(
  canvasWidth: number,
  canvasHeight: number,
  imageWidth: number,
  imageHeight: number,
): { x: number; y: number } {
  if (!(canvasWidth > 0 && canvasHeight > 0 && imageWidth > 0 && imageHeight > 0)) {
    return { x: 1, y: 1 };
  }
  const scale = Math.max(canvasWidth / imageWidth, canvasHeight / imageHeight);
  return {
    x: canvasWidth / (imageWidth * scale),
    y: canvasHeight / (imageHeight * scale),
  };
}

// Backing-store size: DPR capped (1.25 desktop, 1 mobile) and bounded by a pixel budget.
export function renderSize(
  clientWidth: number,
  clientHeight: number,
  devicePixelRatio: number,
  mobile: boolean,
): { width: number; height: number } | undefined {
  if (!clientWidth || !clientHeight) return undefined;
  const budget = mobile ? MOBILE_PIXEL_BUDGET : DESKTOP_PIXEL_BUDGET;
  const cap = mobile ? 1 : 1.25;
  const ratio = Math.min(
    devicePixelRatio || 1,
    cap,
    Math.sqrt(budget / (clientWidth * clientHeight)),
  );
  return {
    width: Math.max(1, Math.floor(clientWidth * ratio)),
    height: Math.max(1, Math.floor(clientHeight * ratio)),
  };
}

function fract(value: number): number {
  return value - Math.floor(value);
}

// One-dimensional hash, the same construction used by the shader's hash.
function hash1(value: number): number {
  let p = fract(value * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

// Pine heights as a fraction of the row height, between 0.55 and 1. Deterministic per seed.
export function pineHeights(count: number, seed: number): Float32Array {
  const heights = new Float32Array(Math.max(0, Math.floor(count)));
  for (let i = 0; i < heights.length; i++) {
    heights[i] = 0.55 + 0.45 * hash1(i * 1.618 + seed);
  }
  return heights;
}

export function frameInterval(mobile: boolean): number {
  return 1000 / (mobile ? 24 : 30);
}

interface Uniforms {
  image: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  cover: WebGLUniformLocation | null;
  pointer: WebGLUniformLocation | null;
  scroll: WebGLUniformLocation | null;
  sky: WebGLUniformLocation | null;
  forest: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  near: WebGLUniformLocation | null;
  far: WebGLUniformLocation | null;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | undefined {
  const shader = gl.createShader(type);
  if (!shader) return undefined;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return undefined;
}

function buildProgram(gl: WebGL2RenderingContext): WebGLProgram | undefined {
  const vertex = compile(gl, gl.VERTEX_SHADER, filmVertexShader);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, filmFragmentShader);
  const program = vertex && fragment ? gl.createProgram() : null;
  if (program && vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!program) return undefined;
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return undefined;
  }
  return program;
}

interface ProgramSetup {
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  uniforms: Uniforms;
}

function setupProgram(gl: WebGL2RenderingContext): ProgramSetup | undefined {
  const program = buildProgram(gl);
  const vao = program ? gl.createVertexArray() : null;
  if (!program || !vao) {
    if (program) gl.deleteProgram(program);
    return undefined;
  }
  gl.useProgram(program);
  gl.bindVertexArray(vao);
  const uniforms: Uniforms = {
    image: gl.getUniformLocation(program, 'uImage'),
    resolution: gl.getUniformLocation(program, 'uResolution'),
    cover: gl.getUniformLocation(program, 'uCover'),
    pointer: gl.getUniformLocation(program, 'uPointer'),
    scroll: gl.getUniformLocation(program, 'uScroll'),
    sky: gl.getUniformLocation(program, 'uSky'),
    forest: gl.getUniformLocation(program, 'uForest'),
    time: gl.getUniformLocation(program, 'uTime'),
    near: gl.getUniformLocation(program, 'uNear'),
    far: gl.getUniformLocation(program, 'uFar'),
  };
  gl.uniform1i(uniforms.image, 0);
  gl.uniform1fv(uniforms.near, pineHeights(NEAR_TREES, 1));
  gl.uniform1fv(uniforms.far, pineHeights(FAR_TREES, 7));
  return { program, vao, uniforms };
}

function loseContext(gl: WebGL2RenderingContext) {
  gl.getExtension('WEBGL_lose_context')?.loseContext();
}

/**
 * Film grade over a chapter photo. Mounts a WebGL2 canvas over the image only
 * after the first frame is ready. Returns undefined, leaving nothing mounted,
 * when reduced motion is requested, WebGL2 is unavailable or a shader fails.
 */
export function mountFilmGrade(media: HTMLElement, image: HTMLImageElement): FilmGrade | undefined {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches) return undefined;
  if (image.complete && image.naturalWidth === 0) return undefined;

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return undefined;

  const ctx: WebGL2RenderingContext = gl;
  const setup = setupProgram(ctx);
  if (!setup) {
    loseContext(ctx);
    return undefined;
  }
  const { program: shader, vao: vertexArray, uniforms } = setup;

  const mobile = window.matchMedia('(max-width: 720px), (pointer: coarse)');
  let disposed = false;
  let attached = false;
  let started = false;
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = 0;
  let width = 0;
  let height = 0;
  let cover = { x: 1, y: 1 };
  let texture: WebGLTexture | null = null;
  let skyTarget = 0;
  let skyValue = 0;
  let forestTarget = 0;
  let forestValue = 0;
  let pointerTarget = { x: 0, y: 0 };
  let pointerValue = { x: 0, y: 0 };
  let scrollTarget = 0;
  let scrollValue = 0;

  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    pointerEvents: 'none',
  });

  function canRender() {
    return started && attached && visible && !document.hidden && !disposed;
  }

  function draw() {
    ctx.uniform1f(uniforms.sky, skyCurve(skyValue));
    ctx.uniform1f(uniforms.forest, forestValue);
    ctx.uniform2f(uniforms.pointer, pointerValue.x, pointerValue.y);
    ctx.uniform1f(uniforms.scroll, scrollValue);
    ctx.uniform1f(uniforms.time, time);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
  }

  function tick(now: number) {
    frame = 0;
    if (!canRender()) return;
    const interval = frameInterval(mobile.matches);
    const elapsed = last ? now - last : interval;
    if (elapsed < interval - 1) {
      frame = window.requestAnimationFrame(tick);
      return;
    }
    const seconds = Math.min(elapsed, MAX_FRAME_SECONDS * 1000) / 1000;
    last = now;
    time = (time + seconds) % 3600;
    skyValue = approach(skyValue, skyTarget, SKY_RATE, seconds);
    forestValue = approach(forestValue, forestTarget, FOREST_RATE, seconds);
    pointerValue = {
      x: approach(pointerValue.x, pointerTarget.x, POINTER_RATE, seconds),
      y: approach(pointerValue.y, pointerTarget.y, POINTER_RATE, seconds),
    };
    scrollValue = approach(scrollValue, scrollTarget, SCROLL_RATE, seconds);
    draw();
    frame = window.requestAnimationFrame(tick);
  }

  function sync() {
    if (canRender()) {
      if (!frame) {
        last = 0;
        frame = window.requestAnimationFrame(tick);
      }
    } else if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function resize() {
    if (disposed) return;
    const size = renderSize(media.clientWidth, media.clientHeight, window.devicePixelRatio, mobile.matches);
    if (!size) return;
    cover = coverFit(media.clientWidth, media.clientHeight, image.naturalWidth, image.naturalHeight);
    ctx.uniform2f(uniforms.cover, cover.x, cover.y);
    if (size.width === width && size.height === height) return;
    width = size.width;
    height = size.height;
    canvas.width = width;
    canvas.height = height;
    ctx.viewport(0, 0, width, height);
    ctx.uniform2f(uniforms.resolution, width, height);
    if (canRender()) draw();
  }

  function onContextLost() {
    dispose();
  }

  function onMotionChange() {
    if (motion.matches) dispose();
  }

  function start() {
    if (disposed || started) return;
    try {
      const maxSize = ctx.getParameter(ctx.MAX_TEXTURE_SIZE) as number;
      if (image.naturalWidth > maxSize || image.naturalHeight > maxSize) {
        throw new Error('texture too large');
      }
      texture = ctx.createTexture();
      ctx.bindTexture(ctx.TEXTURE_2D, texture);
      ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, true);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR_MIPMAP_LINEAR);
      ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
      ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, ctx.RGBA, ctx.UNSIGNED_BYTE, image);
      ctx.generateMipmap(ctx.TEXTURE_2D);
      if (ctx.getError() !== ctx.NO_ERROR) throw new Error('texture upload');
    } catch {
      dispose();
      return;
    }
    started = true;
    resize();
    draw();
    if (ctx.isContextLost()) {
      dispose();
      return;
    }
    canvas.addEventListener('webglcontextlost', onContextLost, { once: true });
    media.append(canvas);
    attached = true;
    sync();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    sync();
  });
  const resizeObserver = new ResizeObserver(() => resize());

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    intersection.disconnect();
    resizeObserver.disconnect();
    document.removeEventListener('visibilitychange', sync);
    mobile.removeEventListener('change', resize);
    motion.removeEventListener('change', onMotionChange);
    image.removeEventListener('load', start);
    image.removeEventListener('error', dispose);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    canvas.remove();
    if (texture) ctx.deleteTexture(texture);
    ctx.deleteVertexArray(vertexArray);
    ctx.deleteProgram(shader);
    loseContext(ctx);
  }

  intersection.observe(media);
  resizeObserver.observe(media);
  document.addEventListener('visibilitychange', sync);
  mobile.addEventListener('change', resize);
  motion.addEventListener('change', onMotionChange);
  image.addEventListener('error', dispose, { once: true });
  if (image.complete) {
    start();
  } else {
    image.addEventListener('load', start, { once: true });
  }

  return {
    setSky(value) {
      skyTarget = clamp01(value);
    },
    setForest(on) {
      forestTarget = on ? 1 : 0;
    },
    setPointer(x, y) {
      pointerTarget = { x: clampAxis(x), y: clampAxis(y) };
    },
    setScroll(value) {
      scrollTarget = clampAxis(value);
    },
    dispose,
  };
}
