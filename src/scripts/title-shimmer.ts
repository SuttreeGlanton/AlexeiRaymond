import { createPortraitClock } from '../lib/portrait-clock.mjs';

const title = document.querySelector<HTMLElement>('[data-title-shimmer]');

if (
  title &&
  'IntersectionObserver' in window &&
  (CSS.supports('background-clip', 'text') || CSS.supports('-webkit-background-clip', 'text'))
) {
  const displayEffects = window.matchMedia(
    'screen and (prefers-reduced-motion: no-preference) and (forced-colors: none)'
  );
  const clock = createPortraitClock();
  let visible = false;
  let timer = 0;

  const sweep = () => {
    title.setAttribute('data-cherry-sweeping', '');
    timer = clock.setTimeout(sweep, 30_000);
  };

  const stopSweep = () => title.removeAttribute('data-cherry-sweeping');

  const canSweep = () => visible && !document.hidden && displayEffects.matches;

  const schedule = () => {
    if (clock.frozen) return;
    clock.clearTimeout(timer);
    timer = 0;
    stopSweep();
    if (canSweep()) {
      timer = clock.setTimeout(sweep, 5_000);
    }
  };

  title.addEventListener('animationend', () => {
    if (!clock.frozen) stopSweep();
  });

  // The stopwatch only controls the About page, not headings on other pages.
  if (title.id === 'about-title') {
    document.addEventListener('about-time-stop', event => {
      if ((event as CustomEvent<boolean>).detail) {
        clock.pause();
      } else {
        clock.resume();
        // Reconcile visibility/reduced motion only after thawing.
        if (!canSweep() || !timer) schedule();
        else if (title.hasAttribute('data-cherry-sweeping') &&
          !title.getAnimations().some(animation => (animation.playState !== 'finished' && animation.playState !== 'idle') || animation.pending)) stopSweep();
      }
    });
  }
  displayEffects.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);

  const observer = new IntersectionObserver(([entry]) => {
    const inView = entry.intersectionRatio >= 0.25;
    if (inView === visible) return;
    visible = inView;
    schedule();
  }, { rootMargin: '-64px 0px 0px', threshold: 0.25 });

  observer.observe(title);
}
