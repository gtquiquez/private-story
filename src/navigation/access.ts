import { decryptStory } from '../security/crypto';
import { mountScene } from '../scenes/mount';
import { readChapters } from './chapters';
import { renderJourney } from './journey';

export function setupAccess(panel: HTMLElement) {
  const form = panel.querySelector<HTMLFormElement>('form')!;
  const password = panel.querySelector<HTMLInputElement>('#password')!;
  const unlock = form.querySelector<HTMLButtonElement>('button')!;
  const error = panel.querySelector<HTMLElement>('#unlock-error')!;
  const gate = panel.querySelector<HTMLElement>('[data-gate]')!;
  const box = gate.querySelector<HTMLElement>('[data-box]')!;
  const atmosphere = gate.querySelector<HTMLElement>('[data-atmosphere]')!;
  const visual = gate.querySelector<HTMLElement>('[data-testid="scene"]')!;
  const story = panel.querySelector<HTMLElement>('[data-testid="story"]')!;
  const ending = story.querySelector<HTMLElement>('[data-box]')!;
  const content = panel.querySelector<HTMLElement>('[data-journey]')!;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const expires = panel.dataset.expires ? Date.parse(panel.dataset.expires) : Infinity;
  let attempt: AbortController | undefined;
  let journey: ReturnType<typeof renderJourney> | undefined;
  let stopClosing: (() => void) | undefined;
  let stopScene: (() => void) | undefined;

  function startScene() {
    if (stopScene) return;
    visual.dataset.webgl = 'fallback';
    const observer = new MutationObserver(() => {
      visual.dataset.webgl = atmosphere.dataset.webgl ?? 'fallback';
    });
    observer.observe(atmosphere, { attributes: true, attributeFilter: ['data-webgl'] });
    const dispose = mountScene(atmosphere);
    stopScene = () => {
      dispose();
      observer.disconnect();
      visual.dataset.webgl = 'fallback';
      stopScene = undefined;
    };
  }

  function clear() {
    attempt?.abort();
    stopClosing?.();
    stopClosing = undefined;
    journey?.dispose();
    journey = undefined;
    box.dataset.box = 'closed';
    story.hidden = true;
    gate.hidden = false;
  }

  function showExpired() {
    clear();
    stopScene?.();
    form.hidden = true;
    const intro = gate.querySelector<HTMLElement>('.intro');
    if (intro) intro.textContent = 'Este archivo ya no está disponible.';
  }

  function prepareClosing() {
    ending.dataset.box = 'open';
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      if (motion.matches) {
        ending.dataset.box = 'closed';
      } else {
        void import('../animations/cinema').then(({ closeMemoryBox }) => {
          if (!story.hidden) void closeMemoryBox(ending);
        }).catch(() => { ending.dataset.box = 'closed'; });
      }
    }, { threshold: 0.6 });
    observer.observe(ending);
    stopClosing = () => observer.disconnect();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (Date.now() >= expires) return showExpired();
    if (unlock.disabled || !form.dataset.payload) return;
    const request = new AbortController();
    attempt = request;
    unlock.disabled = true;
    form.setAttribute('aria-busy', 'true');
    error.textContent = '';
    password.removeAttribute('aria-invalid');
    const phrase = password.value;
    password.value = '';

    try {
      const response = await fetch(form.dataset.payload, { signal: request.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Payload unavailable');
      const { chapters, period } = readChapters(await decryptStory(await response.json(), phrase));
      if (request.signal.aborted) return;
      if (Date.now() >= expires) return showExpired();

      if (!motion.matches) {
        try {
          const { openMemoryBox } = await import('../animations/cinema');
          if (!request.signal.aborted) await openMemoryBox(box);
        } catch {
          box.dataset.box = 'open';
        }
      }
      if (request.signal.aborted) return;
      if (Date.now() >= expires) return showExpired();
      stopScene?.();
      journey = renderJourney(content, chapters, period);
      gate.hidden = true;
      story.hidden = false;
      journey.focusStart();
      prepareClosing();
    } catch {
      if (request.signal.aborted) return;
      // Si renderJourney falla a medio montaje, el texto descifrado no debe quedar en el DOM oculto.
      content.replaceChildren();
      clear();
      startScene();
      password.setAttribute('aria-invalid', 'true');
      error.textContent = 'No se pudo desbloquear el archivo. Verifica tu clave e inténtalo de nuevo.';
      password.focus();
    } finally {
      attempt = undefined;
      unlock.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });

  unlock.disabled = false;
  panel.querySelector('[data-lock]')?.addEventListener('click', () => {
    clear();
    startScene();
    password.focus();
  });
  window.addEventListener('pagehide', () => {
    password.value = '';
    clear();
    stopScene?.();
  });
  window.addEventListener('pageshow', () => {
    if (Date.now() < expires && story.hidden) startScene();
  });
  if (Date.now() < expires) startScene();
  if (Number.isFinite(expires)) {
    const check = () => {
      if (Date.now() >= expires) showExpired();
    };
    function schedule() {
      const remaining = expires - Date.now();
      if (remaining <= 0) return check();
      window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    document.addEventListener('visibilitychange', check);
  }
}
