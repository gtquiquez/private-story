import { gsap } from 'gsap';
import { animateReveal } from './reveal';

const sceneMotion: Partial<Record<string, gsap.TweenVars>> = {
  '02': { scale: 0.95, opacity: 0.82, transformOrigin: '50% 46%' },
  '05': { x: 10, opacity: 0.88 },
  '06': { y: -12, opacity: 0.85 },
};

export function animateChapter(element: HTMLElement): () => void {
  const scene = element.dataset.scene ?? element.querySelector<HTMLElement>('.cinema-art')?.dataset.scene;
  const start = scene ? sceneMotion[scene] : undefined;
  if (!start) return animateReveal(element);

  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.from(element, { ...start, duration: 0.58, ease: 'power2.out' });
  });
  return () => media.revert();
}

export function openMemoryBox(box: HTMLElement): Promise<void> {
  return animateBox(box, 'open');
}

export function closeMemoryBox(box: HTMLElement): Promise<void> {
  return animateBox(box, 'closed');
}

function animateBox(box: HTMLElement, state: 'open' | 'closed'): Promise<void> {
  if (box.dataset.box === state) return Promise.resolve();

  const lid = box.querySelector<HTMLElement>('.cinema-box__lid');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const opened = -108;
  const from = state === 'open' ? 0 : opened;
  const to = state === 'open' ? opened : 0;
  box.dataset.box = state;

  if (!lid || motion.matches) return Promise.resolve();

  return new Promise((resolve) => {
    const cleanup = () => {
      motion.removeEventListener('change', onMotionChange);
      resolve();
    };
    const onMotionChange = () => {
      if (motion.matches) tween.progress(1);
    };
    const tween = gsap.fromTo(lid, {
      rotateX: from,
    }, {
      rotateX: to,
      duration: state === 'open' ? 0.42 : 0.6,
      ease: 'power2.inOut',
      overwrite: 'auto',
      clearProps: 'transform',
      onComplete: cleanup,
      onInterrupt: cleanup,
    });
    motion.addEventListener('change', onMotionChange);
  });
}
