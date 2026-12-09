import { gsap } from 'gsap';

const sceneMotion: Record<string, gsap.TweenVars> = {
  '01': { xPercent: -5, scale: 1.07 },
  '02': { scale: 1.17, transformOrigin: '50% 46%' },
  '03': { rotation: -3, scale: 1.13 },
  '04': { yPercent: 8, scale: 1.09 },
  '05': { xPercent: 8, scale: 1.12 },
  '06': { yPercent: -10, scale: 1.16 },
  '07': { rotation: 3, scale: 1.13 },
};

export function animateChapter(element: HTMLElement): () => void {
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const swipe = document.createElement('span');
    swipe.className = 'scene-swipe';
    swipe.setAttribute('aria-hidden', 'true');
    element.append(swipe);
    const start = sceneMotion[element.dataset.scene ?? ''] ?? {};
    const layers = Array.from(element.querySelectorAll('.cinema-art, .chapter-frame'));
    gsap.timeline({ onComplete: () => { swipe.remove(); } })
      .fromTo(swipe, { xPercent: 0 }, { xPercent: 104, duration: .58, ease: 'power2.inOut' }, 0)
      .from(layers, { ...start, duration: .75, stagger: .04, ease: 'power3.out' }, .04);
    return () => swipe.remove();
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
      duration: state === 'open' ? 0.7 : 0.6,
      ease: 'power2.inOut',
      overwrite: 'auto',
      clearProps: 'transform',
      onComplete: cleanup,
      onInterrupt: cleanup,
    });
    motion.addEventListener('change', onMotionChange);
  });
}
