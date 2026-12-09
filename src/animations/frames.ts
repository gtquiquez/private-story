import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const SVG_NS = 'http://www.w3.org/2000/svg';
// Cuatro esquinas en una sola ruta: pathLength=100 permite dibujarlas con stroke-dashoffset.
const CORNERS = 'M2 16V2H16 M84 2H98V16 M98 84V98H84 M16 98H2V84';

// Marco de capítulo: velo que sube desde arriba, asentamiento de escala y corchetes que se dibujan.
// El desplazamiento (parallax) mueve el contenedor <figure>, no los píxeles de la fotografía.
// Devuelve la función que deshace todo lo creado.
export function frameMotion(figure: HTMLElement, section: HTMLElement): () => void {
  const teardown: Array<() => void> = [];

  // Un envoltorio interno recibe el velo y la escala; así el <figure> queda libre para el parallax.
  const inner = document.createElement('div');
  inner.className = 'frame-inner';
  inner.append(...figure.childNodes);
  figure.append(inner);
  figure.classList.add('film-frame');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'frame-brackets');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', CORNERS);
  path.setAttribute('pathLength', '100');
  svg.append(path);
  figure.append(svg);

  const reveal = gsap.timeline({ paused: true })
    .fromTo(inner,
      { clipPath: 'inset(0% 0% 100% 0%)', scale: 1.08 },
      { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: 1.3, ease: 'power3.inOut' }, 0)
    .fromTo(path, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.out' }, 0.55);

  let played = false;
  const enter = () => {
    if (played) return;
    played = true;
    reveal.play(0);
  };
  const trigger = ScrollTrigger.create({ trigger: figure, start: 'top 88%', once: true, onEnter: enter });
  if (trigger.progress > 0) enter();
  teardown.push(() => {
    trigger.kill();
    reveal.kill();
  });

  // Parallax suave ligado al scroll: amplitud pequeña y menor en móvil. gsap.matchMedia revierte los triggers.
  const drift = gsap.matchMedia();
  const parallax = (amount: number) => {
    gsap.fromTo(figure, { y: -amount }, {
      y: amount,
      ease: 'none',
      scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  };
  drift.add('(min-width: 49rem)', () => parallax(22));
  drift.add('(max-width: 48.99rem)', () => parallax(9));
  teardown.push(() => drift.revert());

  return () => {
    for (const undo of teardown) undo();
    gsap.set(figure, { clearProps: 'transform' });
    gsap.set(inner, { clearProps: 'clipPath,transform' });
    figure.classList.remove('film-frame');
    figure.append(...inner.childNodes);
    inner.remove();
    svg.remove();
  };
}
