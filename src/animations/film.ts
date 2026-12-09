import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { frameMotion } from './frames';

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

// Foco de luz que sigue al cursor sobre una fotografía. Solo lee la posición local del puntero y no mueve la imagen.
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
  const eyebrow = section.querySelector<HTMLElement>('.eyebrow');
  const body = [
    section.querySelector<HTMLElement>('.chapter-context'),
    section.querySelector<HTMLElement>('.chapter-text'),
  ].filter((node): node is HTMLElement => node !== null);
  const lines = [eyebrow, ...body].filter((node): node is HTMLElement => node !== null);

  const bars = [decor('film-letterbox film-letterbox--top'), decor('film-letterbox film-letterbox--bottom')];
  const fade = decor('film-fade');
  const leak = media ? decor('film-leak') : null;
  let played = false;
  let title: gsap.core.Timeline | undefined;

  section.classList.add('film-chapter');
  section.append(...bars, fade);
  if (media && leak) media.append(leak);

  // Entrada: las barras se abren, un velo tenue se disuelve, el panel sube, la etiqueta asienta su tracking
  // y el texto pasa de borroso a nítido en escalera. Los estados iniciales se fijan al crear la línea de tiempo;
  // con reduced motion no existe nada de esto y el contenido queda visible.
  const intro = gsap.timeline({ paused: true })
    .fromTo(bars, { height: '16%' }, { height: '0%', duration: 1.2, ease: 'power3.inOut' }, 0)
    .fromTo(fade, { opacity: 0.55 }, { opacity: 0, duration: 0.9, ease: 'power2.out' }, 0);
  if (copy) {
    intro.fromTo(copy, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 1, ease: 'power3.out' }, 0.18);
  }
  if (eyebrow) {
    intro.fromTo(eyebrow,
      { opacity: 0, letterSpacing: '0.7em' },
      { opacity: 1, letterSpacing: '0.24em', duration: 1.2, ease: 'power3.out' }, 0.34);
  }
  if (body.length) {
    intro.fromTo(body,
      { opacity: 0, y: 26, filter: 'blur(10px)' },
      { opacity: 1, y: 0, filter: 'blur(0px)', duration: 1.25, stagger: 0.14, ease: 'power2.out' }, 0.5);
  }
  teardown.push(() => intro.kill());

  // Título: el h2 se revela línea por línea dentro de una máscara, con el tracking que asienta y un barrido de luz.
  // onSplit recrea la línea de tiempo si el ancho cambia; el barrido se vuelve a colocar porque el split lo reinicia.
  if (heading) {
    const sweep = decor('film-sweep');
    const split = SplitText.create(heading, {
      type: 'lines',
      aria: 'auto',
      autoSplit: true,
      onSplit(self) {
        title?.kill();
        heading.append(sweep);
        title = gsap.timeline({ paused: true, delay: 0.3 })
          .fromTo(self.lines,
            { yPercent: 60, opacity: 0, skewY: 4, letterSpacing: '0.09em' },
            { yPercent: 0, opacity: 1, skewY: 0, letterSpacing: '-0.035em', duration: 1.25, stagger: 0.14, ease: 'power4.out' })
          .fromTo(sweep,
            { xPercent: -120, opacity: 0 },
            { xPercent: 120, opacity: 1, duration: 1.5, ease: 'power2.inOut' }, 0.55)
          .to(sweep, { opacity: 0, duration: 0.35, ease: 'power1.out' }, 1.95);
        if (played) title.progress(1);
        return title;
      },
    });
    teardown.push(() => {
      title?.kill();
      split.revert();
      sweep.remove();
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

  if (media) teardown.push(spotlight(media));

  // Cada marco del capítulo: velo, asentamiento y parallax (src/animations/frames.ts).
  section.querySelectorAll<HTMLElement>('.chapter-frame').forEach(figure => {
    teardown.push(frameMotion(figure, section));
  });

  teardown.push(() => {
    section.classList.remove('film-chapter');
    for (const node of [...bars, fade, leak]) node?.remove();
    gsap.set([...lines, ...(copy ? [copy] : [])], { clearProps: 'opacity,transform,filter,letterSpacing' });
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
    // La clase se añade antes de ocultar nada: el CSS de respaldo solo actúa cuando JS ya está activo.
    document.documentElement.classList.add('motion-ready');
    const undo = sections.map(section => setupChapter(section));
    root.dataset.film = 'on';
    return () => {
      for (const revert of undo) revert();
      delete root.dataset.film;
      document.documentElement.classList.remove('motion-ready');
    };
  });

  return {
    dispose() {
      mq.revert();
    },
  };
}
