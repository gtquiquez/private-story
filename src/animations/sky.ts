export type SkyEvent =
  | { type: 'daylight'; value: number }
  | { type: 'forest'; on: boolean };

export interface SkyControls {
  controls: HTMLElement;
  subscribe(listener: (event: SkyEvent) => void): () => void;
  dispose(): void;
}

const GLIDE_MS = 1600;
const SETTLED = 0.001;
let instances = 0;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function phaseLabel(value: number): string {
  if (value <= -0.6) return 'Noche';
  if (value >= 0.6) return 'Día';
  return 'Crepúsculo';
}

function button(text: string): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  node.setAttribute('aria-pressed', 'false');
  return node;
}

// Controles del cielo. No dibuja nada: el escenario WebGL lee los eventos y cambia de ambiente.
// root recibe --daylight y data-forest para que las capas CSS puedan reaccionar sin JavaScript.
export function mountSkyControls(root: HTMLElement): SkyControls {
  instances += 1;
  const id = `sky-daylight-${instances}`;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const controls = document.createElement('div');
  controls.className = 'sky-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Controles del cielo');

  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = 'Cielo';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = id;
  slider.min = '-1';
  slider.max = '1';
  slider.step = '0.01';

  const output = document.createElement('output');
  output.setAttribute('for', id);
  output.setAttribute('aria-live', 'polite');

  const nightButton = button('Noche');
  const dayButton = button('Día');
  const forestButton = button('Bosque');
  controls.append(label, slider, output, nightButton, dayButton, forestButton);

  let daylight = 1;
  let forest = false;
  let frame = 0;
  let glideTarget: number | undefined;
  const listeners = new Set<(event: SkyEvent) => void>();

  const emit = (event: SkyEvent) => {
    for (const listener of listeners) listener(event);
  };

  // El texto del output solo cambia al cruzar una fase, para no saturar el lector de pantalla durante el desplazamiento.
  function render(value: number) {
    const text = phaseLabel(value);
    slider.value = value.toFixed(2);
    slider.setAttribute('aria-valuetext', text);
    if (output.textContent !== text) output.textContent = text;
    nightButton.setAttribute('aria-pressed', String(value <= -1 + SETTLED));
    dayButton.setAttribute('aria-pressed', String(value >= 1 - SETTLED));
    root.style.setProperty('--daylight', value.toFixed(3));
  }

  function setDaylight(value: number) {
    daylight = clamp(Number.isFinite(value) ? value : 0, -1, 1);
    render(daylight);
    emit({ type: 'daylight', value: daylight });
  }

  function stopGlide() {
    cancelAnimationFrame(frame);
    frame = 0;
    glideTarget = undefined;
  }

  function glideTo(target: -1 | 1) {
    stopGlide();
    const from = daylight;
    if (motion.matches || from === target) {
      setDaylight(target);
      return;
    }
    glideTarget = target;
    const start = performance.now();
    const step = (now: number) => {
      const progress = clamp((now - start) / GLIDE_MS, 0, 1);
      if (progress >= 1) {
        stopGlide();
        setDaylight(target);
        return;
      }
      const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - ((-2 * progress + 2) ** 3) / 2;
      setDaylight(from + (target - from) * eased);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  const onSlide = () => {
    stopGlide();
    setDaylight(Number(slider.value));
  };
  const onNight = () => glideTo(-1);
  const onDay = () => glideTo(1);
  const onForest = () => {
    forest = !forest;
    root.dataset.forest = forest ? 'on' : 'off';
    forestButton.setAttribute('aria-pressed', String(forest));
    emit({ type: 'forest', on: forest });
  };
  // Si el usuario activa reducción de movimiento a mitad de un desplazamiento, se llega al destino de inmediato.
  const onMotionChange = () => {
    if (motion.matches && glideTarget !== undefined) setDaylight(glideTarget);
    if (motion.matches) stopGlide();
  };

  slider.addEventListener('input', onSlide);
  nightButton.addEventListener('click', onNight);
  dayButton.addEventListener('click', onDay);
  forestButton.addEventListener('click', onForest);
  motion.addEventListener('change', onMotionChange);

  root.dataset.forest = 'off';
  render(daylight);

  return {
    controls,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      stopGlide();
      listeners.clear();
      slider.removeEventListener('input', onSlide);
      nightButton.removeEventListener('click', onNight);
      dayButton.removeEventListener('click', onDay);
      forestButton.removeEventListener('click', onForest);
      motion.removeEventListener('change', onMotionChange);
      controls.remove();
      delete root.dataset.forest;
      root.style.removeProperty('--daylight');
    },
  };
}
