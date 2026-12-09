import {
  Camera, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three';
import { fragmentShader, vertexShader } from './shaders';

const MOBILE_PIXEL_BUDGET = 360_000;
const DESKTOP_PIXEL_BUDGET = 760_000;

export function mountNightscape(container: HTMLElement): (() => void) | undefined {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) return;

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, context });
  } catch {
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return;
  }

  const scene = new Scene();
  const camera = new Camera();
  const uniforms = {
    uResolution: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
  };
  const geometry = new PlaneGeometry(2, 2);
  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);

  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    pointerEvents: 'none',
  });

  const mobile = window.matchMedia('(max-width: 720px), (pointer: coarse)');
  let visible = false;
  let disposed = false;
  let frame = 0;
  let elapsed = 0;
  let previous = 0;
  let width = 0;
  let height = 0;

  function render() {
    renderer.render(scene, camera);
  }

  function sizeBuffer() {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    const pixelBudget = mobile.matches ? MOBILE_PIXEL_BUDGET : DESKTOP_PIXEL_BUDGET;
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      mobile.matches ? 1 : 1.4,
      Math.sqrt(pixelBudget / (clientWidth * clientHeight)),
    );
    const nextWidth = Math.max(1, Math.floor(clientWidth * ratio));
    const nextHeight = Math.max(1, Math.floor(clientHeight * ratio));
    if (nextWidth === width && nextHeight === height) return;

    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    uniforms.uResolution.value.set(width, height);
    if (canRender()) render();
  }

  function canRender() {
    return visible && !document.hidden && !disposed;
  }

  function tick(now: number) {
    frame = 0;
    if (!canRender()) return;
    const interval = mobile.matches ? 1000 / 24 : 1000 / 30;
    const delta = previous ? now - previous : interval;
    if (delta >= interval - 1) {
      elapsed += Math.min(delta, 66) / 1000;
      uniforms.uTime.value = elapsed;
      render();
      previous = now;
    }
    frame = window.requestAnimationFrame(tick);
  }

  function sync() {
    if (canRender() && !frame) {
      previous = 0;
      frame = window.requestAnimationFrame(tick);
    } else if (!canRender() && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    sync();
  });
  const resize = new ResizeObserver(sizeBuffer);

  function dispose() {
    if (disposed) return;
    disposed = true;
    sync();
    intersection.disconnect();
    resize.disconnect();
    mobile.removeEventListener('change', sizeBuffer);
    document.removeEventListener('visibilitychange', sync);
    canvas.removeEventListener('webglcontextlost', dispose);
    scene.remove(mesh);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
    container.dataset.webgl = 'fallback';
  }

  // Draw one frame before revealing the canvas over the fallback.
  let shaderFailed = false;
  renderer.debug.onShaderError = () => {
    shaderFailed = true;
  };
  try {
    sizeBuffer();
    render();
  } catch {
    dispose();
    return;
  }
  if (shaderFailed || context.isContextLost()) {
    dispose();
    return;
  }

  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  mobile.addEventListener('change', sizeBuffer);
  document.addEventListener('visibilitychange', sync);
  intersection.observe(container);
  resize.observe(container);
  container.append(canvas);
  container.dataset.webgl = 'active';

  return dispose;
}
