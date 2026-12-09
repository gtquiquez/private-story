import manifest from '../../config/assets.json';
import type { Chapter } from './chapters';
import { mountFilm } from '../animations/film';
import { LOOKS, type Look } from '../scenes/looks';
import { mountStage, type Stage } from '../scenes/stage';

const references = new Set(manifest.assets.filter(asset => asset.role === 'reference').map(asset => `${asset.id}.webp`));

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Carrusel de fotos de un capítulo: deslizamiento con ajuste por foto, flechas y puntos.
function carouselControls(track: HTMLElement, title: string) {
  const controls = element('div', 'carousel-controls');
  const previous = element('button', 'carousel-step', '←');
  const next = element('button', 'carousel-step', '→');
  previous.type = 'button';
  next.type = 'button';
  previous.setAttribute('aria-label', `Foto anterior de ${title}`);
  next.setAttribute('aria-label', `Foto siguiente de ${title}`);
  const dots = element('div', 'carousel-dots');
  dots.setAttribute('role', 'group');
  dots.setAttribute('aria-label', `Fotos de ${title}`);
  const frames = [...track.children] as HTMLElement[];
  const marks = frames.map((_, index) => {
    const dot = element('button', 'carousel-dot');
    dot.type = 'button';
    dot.setAttribute('aria-label', `Ir a la foto ${index + 1}`);
    dot.addEventListener('click', () => track.scrollTo({ left: (frames[index]?.offsetLeft ?? 0), behavior: 'smooth' }));
    dots.append(dot);
    return dot;
  });
  const step = (direction: number) => track.scrollBy({ left: direction * track.clientWidth, behavior: 'smooth' });
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  track.addEventListener('scroll', () => {
    const width = track.clientWidth || 1;
    const index = Math.round(track.scrollLeft / width);
    marks.forEach((mark, position) => mark.toggleAttribute('aria-current', position === index));
  }, { passive: true });
  track.setAttribute('tabindex', '0');
  track.setAttribute('aria-label', `Fotos de ${title}. Usa las flechas del teclado para avanzar.`);
  track.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
  });
  controls.append(previous, dots, next);
  return controls;
}

export function renderJourney(container: HTMLElement, chapters: Chapter[], period?: string) {
  const nav = element('nav', 'chapter-nav');
  nav.setAttribute('aria-label', 'Capítulos');
  const list = element('ol');
  nav.append(list);

  const sections: HTMLElement[] = [];
  const links: HTMLAnchorElement[] = [];
  const urls = new Set<string>();
  const pending = new Map<HTMLImageElement, Chapter['images'][number]>();
  const imageObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const image = entry.target as HTMLImageElement;
      const media = pending.get(image);
      if (!entry.isIntersecting || !media) continue;
      const url = URL.createObjectURL(new Blob([media.asset.bytes], { type: media.asset.mime }));
      urls.add(url);
      image.src = url;
      pending.delete(image);
      imageObserver.unobserve(image);
    }
  }, { rootMargin: '280px' });

  function focusChapter(index: number) {
    const section = sections[index];
    if (!section) return;
    section.scrollIntoView({ block: 'start', behavior: 'instant' });
    section.querySelector('h2')?.focus({ preventScroll: true });
  }

  for (const [index, chapter] of chapters.entries()) {
    const section = element('section', 'chapter');
    const number = String(index + 1).padStart(2, '0');
    section.id = `capitulo-${number}`;
    section.dataset.chapter = chapter.id;
    section.dataset.testid = 'chapter';
    section.setAttribute('aria-labelledby', `titulo-${number}`);
    if (chapter.id === 'epilogue') section.classList.add('letter');

    const copy = element('div', 'chapter-copy');
    const heading = element('h2', undefined, chapter.title);
    heading.id = `titulo-${number}`;
    heading.tabIndex = -1;
    const label = chapter.id === 'epilogue' ? 'EPÍLOGO' : `CAPÍTULO ${number}`;
    copy.append(element('p', 'eyebrow', label), heading);
    if (chapter.context) copy.append(element('p', 'chapter-context', chapter.context));
    copy.append(element('p', 'chapter-text', chapter.text));
    section.append(copy);

    if (chapter.id !== 'epilogue') {
      const frames = element('div', chapter.images.length > 1 ? 'chapter-media carousel' : 'chapter-media');
      const track = chapter.images.length > 1 ? element('div', 'carousel-track') : undefined;
      const images = [...chapter.images].sort((left, right) =>
        Number(references.has(left.asset.name)) - Number(references.has(right.asset.name)));
      frames.dataset.scene = number;
      const art = element('div', 'cinema-art');
      art.dataset.scene = number;
      art.setAttribute('aria-hidden', 'true');
      art.append(element('span'), element('span'), element('span'));
      if (!chapter.images.length || chapter.images.every(({ asset }) => references.has(asset.name))) frames.append(art);
      for (const [imageIndex, media] of images.entries()) {
        const frame = element('figure', 'chapter-frame');
        const image = element('img');
        const reference = references.has(media.asset.name);
        image.alt = media.asset.mime !== 'image/webp'
          ? media.asset.name : `${chapter.title} · ${reference ? 'referencia del escenario' : 'fotografía'} ${imageIndex + 1}`;
        image.width = media.width;
        image.height = media.height;
        image.decoding = 'async';
        pending.set(image, media);
        frame.append(image);
        if (reference) frame.append(element('figcaption', 'reference', 'Referencia del escenario'));
        if (chapter.id === 'glamping' && !reference) frame.classList.add('projection');
        (track ?? frames).append(frame);
        imageObserver.observe(image);
      }
      if (track) {
        frames.append(track, carouselControls(track, chapter.title));
      }
      section.append(frames);
    }

    for (const asset of chapter.attachments) {
      const url = URL.createObjectURL(new Blob([asset.bytes], { type: 'application/octet-stream' }));
      urls.add(url);
      const link = element('a', 'attachment', asset.name);
      link.href = url;
      link.download = asset.name;
      section.append(link);
    }

    const item = element('li');
    const link = element('a', undefined, chapter.id === 'epilogue' ? 'Carta' : number);
    link.href = `#${section.id}`;
    link.setAttribute('aria-label', [link.textContent, chapter.title].join(' · '));
    link.addEventListener('click', event => {
      event.preventDefault();
      focusChapter(index);
    });
    item.append(link);
    list.append(item);
    links.push(link);
    sections.push(section);
  }

  // Escenario global: cada capítulo aporta su ambiente y el scroll interpola entre ellos.
  const looks = chapters
    .map(chapter => LOOKS[chapter.id])
    .filter((look): look is Look => Boolean(look));
  let stage: Stage | undefined;
  function progressAt() {
    const line = window.innerHeight * 0.5;
    let index = 0;
    for (const [position, section] of sections.entries()) {
      if (section.getBoundingClientRect().top <= line) index = position;
    }
    const current = sections[index];
    const next = sections[index + 1];
    if (!current || !next) return index;
    const top = current.getBoundingClientRect().top;
    const span = next.getBoundingClientRect().top - top;
    const t = span > 0 ? Math.min(1, Math.max(0, (line - top) / span)) : 0;
    return index + t;
  }
  function updateStage() {
    if (!stage) return;
    stage.setProgress(progressAt());
    const range = document.documentElement.scrollHeight - window.innerHeight;
    stage.setScroll(range > 0 ? (window.scrollY / range) * 2 - 1 : 0);
  }
  function onPointer(event: PointerEvent) {
    stage?.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
  }

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stopped = false;
  let activeAnimation: (() => void) | undefined;
  let current = -1;
  let frame = 0;
  function updateActive() {
    const line = window.innerHeight * 0.48;
    let index = 0;
    for (const [position, section] of sections.entries()) {
      if (section.getBoundingClientRect().top <= line) index = position;
    }
    if (current === index) return;
    sections[current]?.removeAttribute('data-active');
    links[current]?.removeAttribute('aria-current');
    sections[index]?.setAttribute('data-active', 'true');
    links[index]?.setAttribute('aria-current', 'location');
    current = index;
    activeAnimation?.();
    activeAnimation = undefined;
    const media = sections[index]?.querySelector<HTMLElement>('.chapter-media');
    if (media && !motion.matches) {
      void import('../animations/cinema').then(({ animateChapter }) => {
        if (!stopped && current === index && !motion.matches) activeAnimation = animateChapter(media);
      }).catch(() => {});
    }
  }

  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      updateActive();
      updateStage();
    });
  }

  function stopMotion() {
    if (motion.matches) activeAnimation?.();
  }
  motion.addEventListener('change', stopMotion);
  container.replaceChildren(nav, ...sections);
  const film = mountFilm(container, sections);
  stage = mountStage(container, looks);
  window.addEventListener('pointermove', onPointer, { passive: true });
  updateStage();
  if (period && sections[0]) {
    sections[0].querySelector('.chapter-copy')?.prepend(element('p', 'chapter-context', period));
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  schedule();

  return {
    focusStart: () => sections[0]?.querySelector('h2')?.focus(),
    dispose() {
      stopped = true;
      activeAnimation?.();
      motion.removeEventListener('change', stopMotion);
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      imageObserver.disconnect();
      window.removeEventListener('pointermove', onPointer);
      stage?.dispose();
      stage = undefined;
      film.dispose();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      pending.clear();
      container.replaceChildren();
    },
  };
}
