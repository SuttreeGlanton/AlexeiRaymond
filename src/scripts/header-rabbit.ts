type RabbitState = { on: boolean; gold: boolean; phase: string };

/** Mirror the desktop lamp. RabbitLampCoda owns the story phases and saved state. */
export function initHeaderRabbit(root: HTMLElement, reducedMotion: boolean) {
  const rabbit = root.querySelector<HTMLButtonElement>('[data-hc-rabbit]');
  const source = document.querySelector<SVGElement>('.rabbitlamp-coda--desktop .rl-svg');
  if (!rabbit || !source) return;

  const clone = source.cloneNode(true) as SVGElement;
  clone.setAttribute('viewBox', '0 0 48 51');
  clone.setAttribute('aria-hidden', 'true');
  clone.setAttribute('focusable', 'false');
  rabbit.append(clone);

  const applyState = (state: RabbitState) => {
    rabbit.dataset.lit = state.on ? 'on' : 'off';
    rabbit.dataset.phase = state.phase;
    rabbit.setAttribute('aria-pressed', state.on ? 'true' : 'false');
    rabbit.classList.toggle('is-waver-gentle', state.phase === 'waver' && state.on && !state.gold && reducedMotion);
    if (state.gold) rabbit.dataset.gold = 'true';
    else delete rabbit.dataset.gold;
  };

  window.addEventListener('truth-lamp-state', (event) => {
    applyState((event as CustomEvent<RabbitState>).detail);
  });

  window.addEventListener('truth-lamp-dim', (event) => {
    const dim = (event as CustomEvent<{ dim: boolean }>).detail.dim;
    rabbit.classList.toggle('is-dim', dim);
  });

  window.addEventListener('truth-lamp-refused', () => {
    if (reducedMotion) return;
    rabbit.classList.remove('is-refuse');
    void rabbit.offsetWidth;
    rabbit.classList.add('is-refuse');
    window.setTimeout(() => rabbit.classList.remove('is-refuse'), 300);
  });

  rabbit.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('truth-lamp-toggle'));
  });

  // Request an existing state or receive the first broadcast if the lamp starts later.
  window.dispatchEvent(new CustomEvent('truth-lamp-request-state'));
}
