import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

export interface Film {
  dispose(): void;
}

const MOTION = '(prefers-reduced-motion: no-preference)';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function decor(className: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Foco de luz que sigue al cursor sobre una fotografía. Solo lee la posición local del puntero.
function spotlight(media: HTMLElement): () => void {
  const spot = decor('film-spot');
  media.append(spot);

  let frame = 0;
  let x = 50;
  let y = 50;

  const apply = () => {
    frame = 0;
    media.style.setProperty('--film-x', `${x.toFixed(2)}%`);
    media.style.setProperty('--film-y', `${y.toFixed(2)}%`);
  };
  const onEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') spot.classList.add('film-spot--on');
  };
  const onLeave = () => spot.classList.remove('film-spot--on');
  const onMove = (event: PointerEvent) => {
    const rect = media.getBoundingClientRect();
    x = clamp(((event.clientX - rect.left) / Math.max(rect.width, 1)) * 100, 0, 100);
    y = clamp(((event.clientY - rect.top) / Math.max(rect.height, 1)) * 100, 0, 100);
    if (!frame) frame = requestAnimationFrame(apply);
  };

  media.addEventListener('pointerenter', onEnter);
  media.addEventListener('pointermove', onMove);
  media.addEventListener('pointerleave', onLeave);

  return () => {
    cancelAnimationFrame(frame);
    media.removeEventListener('pointerenter', onEnter);
    media.removeEventListener('pointermove', onMove);
    media.removeEventListener('pointerleave', onLeave);
    spot.remove();
    media.style.removeProperty('--film-x');
    media.style.removeProperty('--film-y');
  };
}

// Devuelve una función que deshace todo lo creado para este capítulo.
function setupChapter(section: HTMLElement): () => void {
  const teardown: Array<() => void> = [];
  const heading = section.querySelector<HTMLElement>('h2');
  const media = section.querySelector<HTMLElement>('.chapter-media');
  const copy = section.querySelector<HTMLElement>('.chapter-copy');
  const reveal = [
    section.querySelector<HTMLElement>('.eyebrow'),
    section.querySelector<HTMLElement>('.chapter-context'),
    section.querySelector<HTMLElement>('.chapter-text'),
  ].filter((node): node is HTMLElement => node !== null);

  const bars = [decor('film-letterbox film-letterbox--top'), decor('film-letterbox film-letterbox--bottom')];
  const fade = decor('film-fade');
  const leak = media ? decor('film-leak') : null;
  let played = false;
  let title: gsap.core.Timeline | undefined;

  section.classList.add('film-chapter');
  section.append(...bars, fade);
  if (media && leak) media.append(leak);

  // Entrada: las barras se abren, el fundido de tinta se disuelve y el texto aparece en escalera.
  const intro = gsap.timeline({ paused: true })
    .fromTo(bars, { height: '16%' }, { height: '0%', duration: 1.2, ease: 'power3.inOut' }, 0)
    .fromTo(fade, { opacity: 1 }, { opacity: 0, duration: 0.9, ease: 'power2.out' }, 0)
    .from(reveal, { opacity: 0, y: 18, duration: 0.9, stagger: 0.1, ease: 'power3.out' }, 0.25);
  teardown.push(() => intro.kill());

  // Tarjeta de título: el h2 se revela línea por línea. onSplit recrea la línea de tiempo si el ancho cambia.
  if (heading) {
    const split = SplitText.create(heading, {
      type: 'lines',
      aria: 'auto',
      autoSplit: true,
      onSplit(self) {
        title = gsap.timeline({ paused: true, delay: 0.32 })
          .from(self.lines, { yPercent: 55, opacity: 0, duration: 0.95, stagger: 0.12, ease: 'power3.out' });
        if (played) title.progress(1);
        return title;
      },
    });
    teardown.push(() => {
      title?.kill();
      split.revert();
    });
  }

  const enter = () => {
    if (played) return;
    played = true;
    intro.play(0);
    title?.play(0);
    if (leak) leak.classList.add('film-leak--on');
  };
  const trigger = ScrollTrigger.create({ trigger: section, start: 'top 82%', once: true, onEnter: enter });
  // Si el capítulo ya quedó atrás al montar, se muestra en su estado final sin esperar al scroll.
  if (trigger.progress > 0) enter();
  teardown.push(() => trigger.kill());

  // Empuje de cámara ligado al scroll. Se aplica al contenedor, nunca a la imagen ni a las capas de cinema.
  if (media) {
    const push = gsap.fromTo(media, { scale: 1 }, {
      scale: 1.08,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
    teardown.push(() => {
      push.scrollTrigger?.kill();
      push.kill();
      gsap.set(media, { clearProps: 'transform' });
    });
    teardown.push(spotlight(media));
  }

  // Créditos de la carta: el texto asciende despacio mientras se recorre el cierre.
  if (section.classList.contains('letter') && copy) {
    const roll = gsap.fromTo(copy, { yPercent: 9 }, {
      yPercent: -9,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
    teardown.push(() => {
      roll.scrollTrigger?.kill();
      roll.kill();
      gsap.set(copy, { clearProps: 'transform' });
    });
  }

  teardown.push(() => {
    section.classList.remove('film-chapter');
    for (const node of [...bars, fade, leak]) node?.remove();
    gsap.set(reveal, { clearProps: 'opacity,transform' });
  });

  return () => {
    for (const undo of teardown) undo();
  };
}

export function mountFilm(root: HTMLElement, sections: HTMLElement[]): Film {
  // Todo el movimiento vive dentro de matchMedia: con prefers-reduced-motion no se crea nada
  // y el contenido queda en su estado final, visible y legible.
  const mq = gsap.matchMedia();
  mq.add(MOTION, () => {
    const undo = sections.map(section => setupChapter(section));
    root.dataset.film = 'on';
    return () => {
      for (const revert of undo) revert();
      delete root.dataset.film;
    };
  });

  return {
    dispose() {
      mq.revert();
    },
  };
}
