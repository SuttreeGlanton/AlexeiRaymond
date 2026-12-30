const title = document.querySelector<HTMLElement>('[data-title-shimmer]');

if (
  title &&
  'IntersectionObserver' in window &&
  (CSS.supports('background-clip', 'text') || CSS.supports('-webkit-background-clip', 'text'))
) {
  const displayEffects = window.matchMedia(
    'screen and (prefers-reduced-motion: no-preference) and (forced-colors: none)'
  );
  let visible = false;
  let timer = 0;
  let deadline = 0;
  let remaining: number | undefined;

  // This script runs on every route. The heading has just one deadline,
  // so holding it on About needs no import from the sprite simulation.
  const arm = (delay: number) => {
    deadline = performance.now() + delay;
    timer = window.setTimeout(sweep, delay);
  };

  const sweep = () => {
    title.setAttribute('data-cherry-sweeping', '');
    arm(30_000);
  };

  const stopSweep = () => title.removeAttribute('data-cherry-sweeping');

  const canSweep = () => visible && !document.hidden && displayEffects.matches;

  const schedule = () => {
    if (remaining !== undefined) return;
    window.clearTimeout(timer);
    timer = 0;
    stopSweep();
    if (canSweep()) {
      arm(5_000);
    }
  };

  title.addEventListener('animationend', () => {
    if (remaining === undefined) stopSweep();
  });

  // The stopwatch only controls the About page, not headings on other pages.
  if (title.id === 'about-title') {
    document.addEventListener('about-time-stop', event => {
      const hold = (event as CustomEvent<boolean>).detail;
      if (hold) {
        if (remaining !== undefined) return;
        remaining = timer ? Math.max(0, deadline - performance.now()) : 5_000;
        window.clearTimeout(timer);
        timer = 0;
        return;
      }
      if (remaining === undefined) return;
      const delay = remaining;
      remaining = undefined;
      if (!canSweep()) return schedule();
      if (title.hasAttribute('data-cherry-sweeping') &&
        !title.getAnimations().some(animation => (animation.playState !== 'finished' && animation.playState !== 'idle') || animation.pending)) stopSweep();
      arm(delay);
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
