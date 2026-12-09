const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export type SkyEvent =
  | { type: 'time'; value: number }
  | { type: 'forest'; on: boolean }
  | { type: 'pointer'; media: HTMLElement; x: number; y: number }
  | { type: 'scroll'; media: HTMLElement; value: number };

export interface Sky {
  controls: HTMLElement;
  subscribe: (listener: (event: SkyEvent) => void) => () => void;
  dispose: () => void;
}

const LAYERS = `
  <span class="sky-tint"></span>
  <span class="sky-stars"></span>
  <span class="sky-moon"></span>
  <span class="cloud cloud--far"></span>
  <span class="cloud cloud--mid"></span>
  <span class="cloud cloud--near"></span>
  <span class="sky-grove"></span>
  <span class="sky-forest sky-forest--far"></span>
  <span class="sky-forest sky-forest--near"></span>`;

// Silhouettes are generated from a fixed seed, so every build draws the same forest.
function forestImage(fill: string, seed: number, peak: number): string {
  let d = '';
  for (let x = -4, i = 0; x < 404; i += 1) {
    const width = 16 + 7 * Math.abs(Math.sin(seed + i * 2.3));
    const height = peak * (0.55 + 0.45 * Math.abs(Math.sin(seed * 1.7 + i * 1.1)));
    d += `M${x.toFixed(1)} 120L${(x + width / 2).toFixed(1)} ${(120 - height).toFixed(1)}L${(x + width).toFixed(1)} 120Z`;
    x += width * 0.72;
  }
  d += 'M0 118H400V120H0Z';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 120" preserveAspectRatio="none"><path fill="${fill}" d="${d}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function timeLabel(value: number): string {
  if (value < 34) return 'Noche';
  if (value < 67) return 'Atardecer';
  return 'Día';
}

function button(text: string): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = text;
  return node;
}

export function mountSky(root: HTMLElement, sections: HTMLElement[]): Sky {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const medias = sections
    .map(section => section.querySelector<HTMLElement>('.chapter-media'))
    .filter((media): media is HTMLElement => Boolean(media));

  root.dataset.skyRoot = '';
  root.dataset.forest = 'off';
  root.style.setProperty('--forest-far', forestImage('#4f7f70', 1.3, 34));
  root.style.setProperty('--forest-near', forestImage('#143a31', 4.1, 46));

  for (const media of medias) {
    const sky = document.createElement('div');
    sky.className = 'sky';
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = LAYERS;
    media.append(sky);
  }

  const controls = document.createElement('div');
  controls.className = 'sky-controls';

  const label = document.createElement('label');
  label.htmlFor = 'sky-time';
  label.textContent = 'Cielo';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.id = 'sky-time';
  slider.min = '0';
  slider.max = '100';
  slider.step = '1';
  slider.value = '100';
  slider.setAttribute('aria-valuetext', timeLabel(100));

  const output = document.createElement('output');
  output.setAttribute('for', 'sky-time');

  const nightButton = button('Noche');
  const dayButton = button('Día');
  const forestButton = button('Bosque');
  forestButton.setAttribute('aria-pressed', 'false');
  controls.append(label, slider, output, nightButton, dayButton, forestButton);

  let timer = 0;
  const listeners = new Set<(event: SkyEvent) => void>();
  const emit = (event: SkyEvent) => {
    for (const listener of listeners) listener(event);
  };

  function setTime(value: number) {
    const clamped = clamp(value, 0, 100);
    slider.value = String(Math.round(clamped));
    root.style.setProperty('--sky', (clamped / 100).toFixed(3));
    output.textContent = timeLabel(clamped);
    slider.setAttribute('aria-valuetext', timeLabel(clamped));
    emit({ type: 'time', value: clamped / 100 });
  }

  function glideTo(target: number, duration = 1600) {
    cancelAnimationFrame(timer);
    const from = Number(slider.value);
    if (motion.matches) {
      setTime(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const progress = clamp((now - start) / duration, 0, 1);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - ((-2 * progress + 2) ** 2) / 2;
      setTime(from + (target - from) * eased);
      if (progress < 1) timer = requestAnimationFrame(step);
    };
    timer = requestAnimationFrame(step);
  }

  const onSlide = () => {
    cancelAnimationFrame(timer);
    setTime(Number(slider.value));
  };
  const onNight = () => glideTo(0);
  const onDay = () => glideTo(100);
  const onForest = () => {
    const on = root.dataset.forest !== 'on';
    root.dataset.forest = on ? 'on' : 'off';
    forestButton.setAttribute('aria-pressed', String(on));
    emit({ type: 'forest', on });
  };
  slider.addEventListener('input', onSlide);
  nightButton.addEventListener('click', onNight);
  dayButton.addEventListener('click', onDay);
  forestButton.addEventListener('click', onForest);

  // Pointer parallax: one frame per update, reset when the pointer leaves the scene.
  let pointerFrame = 0;
  let pending: { media: HTMLElement; x: number; y: number } | undefined;

  function applyPointer() {
    pointerFrame = 0;
    if (!pending) return;
    const { media, x, y } = pending;
    media.style.setProperty('--mx', x.toFixed(3));
    media.style.setProperty('--my', y.toFixed(3));
    emit({ type: 'pointer', media, x, y });
    pending = undefined;
  }

  function onPointerMove(event: PointerEvent) {
    if (motion.matches) return;
    const media = event.currentTarget as HTMLElement;
    const rect = media.getBoundingClientRect();
    pending = {
      media,
      x: clamp(((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1, -1, 1),
      y: clamp(((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1, -1, 1),
    };
    if (!pointerFrame) pointerFrame = requestAnimationFrame(applyPointer);
  }

  function onPointerLeave(event: PointerEvent) {
    const media = event.currentTarget as HTMLElement;
    if (pending?.media === media) pending = undefined;
    media.style.setProperty('--mx', '0');
    media.style.setProperty('--my', '0');
    emit({ type: 'pointer', media, x: 0, y: 0 });
  }

  // Scroll parallax: each scene shifts according to its distance from the viewport center.
  let scrollFrame = 0;

  function updateScroll() {
    scrollFrame = 0;
    if (motion.matches) return;
    const viewport = window.innerHeight;
    for (const media of medias) {
      const rect = media.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > viewport) continue;
      const offset = (rect.top + rect.height / 2 - viewport / 2) / (viewport / 2 + rect.height / 2);
      const value = clamp(offset, -1, 1);
      media.style.setProperty('--sy', value.toFixed(3));
      emit({ type: 'scroll', media, value });
    }
  }

  function onScroll() {
    if (motion.matches || scrollFrame) return;
    scrollFrame = requestAnimationFrame(updateScroll);
  }

  function resetMotion() {
    for (const media of medias) {
      media.style.setProperty('--mx', '0');
      media.style.setProperty('--my', '0');
      media.style.setProperty('--sy', '0');
      emit({ type: 'scroll', media, value: 0 });
    }
  }

  function onMotionChange() {
    if (motion.matches) {
      cancelAnimationFrame(timer);
      resetMotion();
    } else {
      updateScroll();
    }
  }

  const bindings = medias.map(media => ({
    media,
    move: onPointerMove,
    leave: onPointerLeave,
  }));
  for (const { media, move, leave } of bindings) {
    media.addEventListener('pointermove', move);
    media.addEventListener('pointerleave', leave);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  motion.addEventListener('change', onMotionChange);

  setTime(100);
  updateScroll();

  return {
    controls,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      listeners.clear();
      cancelAnimationFrame(timer);
      cancelAnimationFrame(pointerFrame);
      cancelAnimationFrame(scrollFrame);
      slider.removeEventListener('input', onSlide);
      nightButton.removeEventListener('click', onNight);
      dayButton.removeEventListener('click', onDay);
      forestButton.removeEventListener('click', onForest);
      for (const { media, move, leave } of bindings) {
        media.removeEventListener('pointermove', move);
        media.removeEventListener('pointerleave', leave);
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      motion.removeEventListener('change', onMotionChange);
    },
  };
}
