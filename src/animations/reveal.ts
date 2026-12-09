import { gsap } from 'gsap';

export function animateReveal(element: HTMLElement): () => void {
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(
      element,
      { opacity: 0.65, y: 8 },
      { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'opacity,transform' },
    );
  });
  return () => media.revert();
}
