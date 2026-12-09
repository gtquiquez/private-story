import manifest from '../../config/assets.json';
import type { Chapter } from './chapters';
import { mountSky } from '../animations/sky';
import { mountFilm } from '../animations/film';
import type { FilmGrade } from '../scenes/film';

const references = new Set(manifest.assets.filter(asset => asset.role === 'reference').map(asset => `${asset.id}.webp`));

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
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
      mountGrade(image);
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
      const frames = element('div', chapter.images.length > 1 ? 'chapter-media gallery' : 'chapter-media');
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
        frames.append(frame);
        imageObserver.observe(image);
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

  // Atmósfera WebGL solo para fotografías únicas; las galerías conservan el marco CSS.
  const grades = new Map<HTMLElement, FilmGrade>();
  let skyValue = 1;
  let forestOn = false;
  function mountGrade(image: HTMLImageElement) {
    const media = image.closest<HTMLElement>('.chapter-media');
    if (!media || grades.has(media) || media.querySelectorAll('img').length !== 1 || media.querySelector('.cinema-art')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void import('../scenes/film').then(({ mountFilmGrade }) => {
      if (stopped || grades.has(media)) return;
      const grade = mountFilmGrade(media, image);
      if (!grade) return;
      grade.setSky(skyValue);
      grade.setForest(forestOn);
      grades.set(media, grade);
      media.dataset.filmGrade = 'on';
    }).catch(() => {});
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
    frame = requestAnimationFrame(updateActive);
  }

  function stopMotion() {
    if (motion.matches) activeAnimation?.();
  }
  motion.addEventListener('change', stopMotion);
  const sky = mountSky(container, sections);
  const unsubscribe = sky.subscribe(event => {
    if (event.type === 'time') {
      skyValue = event.value;
      for (const grade of grades.values()) grade.setSky(event.value);
    } else if (event.type === 'forest') {
      forestOn = event.on;
      for (const grade of grades.values()) grade.setForest(event.on);
    } else {
      const grade = grades.get(event.media);
      if (!grade) return;
      if (event.type === 'pointer') grade.setPointer(event.x, event.y);
      else grade.setScroll(event.value);
    }
  });
  container.replaceChildren(sky.controls, nav, ...sections);
  const film = mountFilm(container, sections);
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
      unsubscribe();
      for (const grade of grades.values()) grade.dispose();
      grades.clear();
      film.dispose();
      sky.dispose();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      pending.clear();
      container.replaceChildren();
    },
  };
}
