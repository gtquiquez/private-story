import { decryptStory } from '../security/crypto';

export function setupAccess(panel: HTMLElement) {
  const form = panel.querySelector<HTMLFormElement>('form')!;
  const password = panel.querySelector<HTMLInputElement>('#password')!;
  const unlock = form.querySelector<HTMLButtonElement>('button')!;
  const error = panel.querySelector<HTMLElement>('#unlock-error')!;
  const gate = panel.querySelector<HTMLElement>('[data-gate]')!;
  const story = panel.querySelector<HTMLElement>('[data-testid="story"]')!;
  const title = panel.querySelector<HTMLElement>('[data-story-title]')!;
  const body = panel.querySelector<HTMLElement>('[data-story-text]')!;
  const assets = panel.querySelector<HTMLElement>('[data-story-assets]')!;
  const urls: string[] = [];
  const expires = panel.dataset.expires ? Date.parse(panel.dataset.expires) : Infinity;
  let attempt: AbortController | undefined;
  let cancelAnimation: (() => void) | undefined;

  function clear() {
    attempt?.abort();
    cancelAnimation?.();
    story.hidden = true;
    gate.hidden = false;
    title.textContent = '';
    body.textContent = '';
    assets.replaceChildren();
    for (const url of urls.splice(0)) URL.revokeObjectURL(url);
  }

  function showExpired() {
    clear();
    form.hidden = true;
    const intro = gate.querySelector<HTMLElement>('.intro');
    if (intro) intro.textContent = 'Este archivo ya no está disponible.';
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
      const response = await fetch(form.dataset.payload, { signal: request.signal });
      if (!response.ok) throw new Error('Payload unavailable');
      const { title: heading, text, assets: attachments } = await decryptStory(await response.json(), phrase);
      if (request.signal.aborted) return;
      if (Date.now() >= expires) return showExpired();
      title.textContent = heading;
      body.textContent = text;
      for (const asset of attachments) {
        const raster = /^image\/(png|jpeg|webp|gif|avif)$/.test(asset.mime);
        const type = raster ? asset.mime : 'application/octet-stream';
        const url = URL.createObjectURL(new Blob([asset.bytes], { type }));
        urls.push(url);
        if (raster) {
          const image = document.createElement('img');
          image.src = url;
          image.alt = asset.name;
          image.decoding = 'async';
          assets.append(image);
        } else {
          const link = document.createElement('a');
          link.href = url;
          link.download = asset.name;
          link.textContent = asset.name;
          assets.append(link);
        }
      }
      gate.hidden = true;
      story.hidden = false;
      title.focus();
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        void import('../animations/reveal').then(({ animateReveal }) => {
          if (!story.hidden) cancelAnimation = animateReveal(story);
        }).catch(() => {});
      }
    } catch {
      if (request.signal.aborted) return;
      clear();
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
    password.focus();
  });
  window.addEventListener('pagehide', () => {
    password.value = '';
    clear();
  });
  if (Number.isFinite(expires)) {
    const check = () => {
      if (Date.now() >= expires) showExpired();
    };
    check();
    function schedule() {
      const remaining = expires - Date.now();
      if (remaining <= 0) return check();
      window.setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    }
    schedule();
    document.addEventListener('visibilitychange', check);
  }
}
