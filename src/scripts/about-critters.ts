export {};

type Portrait = Awaited<ReturnType<typeof import('./portrait-critters').mount>>;

function enhance(copy: HTMLElement, layer: HTMLElement, photo: HTMLElement) {
  let pending: Promise<Portrait> | undefined;
  let portrait: Portrait | undefined;

  // With scripting, expose the actual sentence and controls once. Leave
  // the copies that reserve layout space hidden from assistive technology.
  for (const ticker of copy.querySelectorAll('[data-location-heartbeat], [data-love-heartbeat], [data-inspiration-heartbeat]')) {
    ticker.querySelector('.sr-only')?.setAttribute('aria-hidden', 'true');
    for (const line of ticker.querySelectorAll(':scope > [aria-hidden]:not(.sr-only), .love-line:not(.love-reserve)')) {
      line.removeAttribute('aria-hidden');
    }
  }

  const loveWords = copy.querySelectorAll<HTMLElement>('[data-rabbit-love]');
  function enable(word: HTMLElement, active: boolean) {
    word.classList.toggle('bio-sprite-word', active);
    if (active) {
      word.setAttribute('role', 'button');
      word.tabIndex = 0;
    } else {
      word.removeAttribute('role');
      word.removeAttribute('tabindex');
    }
  }

  function rabbitChanged(active: boolean) {
    for (const word of loveWords) enable(word, active);
  }

  async function activate(value: string | null, source: 'word' | 'intro') {
    if (!value) return;
    try {
      pending ??= import('./portrait-critters').then(({ mount }) => mount(layer, photo, rabbitChanged));
      portrait = await pending;
    } catch {
      pending = undefined;
      return;
    }
    portrait.add(value, source);
  }

  function bind(word: HTMLElement, action: () => void) {
    word.addEventListener('click', () => {
      if (word.hasAttribute('role')) action();
    });
    word.addEventListener('keydown', (event) => {
      if (!word.hasAttribute('role') || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      if (!event.repeat) action();
    });
  }

  // Each visit gets one introduction. An earlier manual rabbit counts.
  const intro = window.setTimeout(() => void activate('rabbits', 'intro'), 1500);
  for (const word of loveWords) bind(word, () => portrait?.multiplyRabbits());
  for (const word of copy.querySelectorAll<HTMLElement>('[data-heartbeat-location], [data-heartbeat-love], [data-inspiration-name]')) {
    enable(word, true);
    bind(word, () => {
      // Capture before the lazy import. A beat can change the word in flight.
      const value = word.textContent;
      if (value === 'rabbits') window.clearTimeout(intro);
      void activate(value, 'word');
    });
  }

  // Only the collision boundaries follow the changing line breaks.
  new MutationObserver(() => portrait?.layout()).observe(copy, { childList: true, characterData: true, subtree: true });
}

const copy = document.querySelector<HTMLElement>('.about-copy');
const layer = document.querySelector<HTMLElement>('.portrait-critters');
const photo = document.querySelector<HTMLElement>('.about-visual');
if (copy && layer && photo) enhance(copy, layer, photo);
