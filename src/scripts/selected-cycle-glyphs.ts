const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const hover = window.matchMedia('(hover: hover)');

for (const glyph of document.querySelectorAll<HTMLElement>('.selected-piece-grid .card-cycle-glyph[data-alternating]')) {
  const parentCard = glyph.closest<HTMLElement>('[data-piece-card]');
  const poses = Array.from(glyph.querySelectorAll<HTMLElement>('.card-cycle-pose'));
  if (!parentCard || poses.length < 2) continue;
  const card = parentCard;

  let current = 0;
  let timer: number | undefined;

  function show(index: number) {
    if (index === current) return;
    poses[current].classList.remove('is-current');
    current = index;
    poses[current].classList.add('is-current');
  }

  function update() {
    const active = !document.hidden && !reducedMotion.matches && (
      card.classList.contains('is-mobile-focus') ||
      card.matches(':has(:focus-visible)') ||
      (hover.matches && card.matches(':hover'))
    );

    if (!active) {
      window.clearInterval(timer);
      timer = undefined;
      show(0);
    } else if (timer === undefined) {
      timer = window.setInterval(() => show((current + 1) % poses.length), 2800);
    }
  }

  card.addEventListener('pointerenter', update);
  card.addEventListener('pointerleave', update);
  card.addEventListener('focusin', update);
  card.addEventListener('focusout', () => requestAnimationFrame(update));
  new MutationObserver(update).observe(card, { attributes: true, attributeFilter: ['class'] });
  reducedMotion.addEventListener('change', update);
  hover.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  update();
}
