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

  async function activate(word: HTMLElement) {
    // Capture the word before the lazy import. A beat can change it in flight.
    const value = word.textContent;
    if (!value) return;
    try {
      pending ??= import('./portrait-critters').then(({ mount }) => mount(layer, photo));
      portrait = await pending;
    } catch {
      pending = undefined;
      return;
    }
    portrait.add(value);
  }

  for (const word of copy.querySelectorAll<HTMLElement>('[data-heartbeat-location], [data-heartbeat-love], [data-inspiration-name]')) {
    word.classList.add('bio-sprite-word');
    word.setAttribute('role', 'button');
    word.tabIndex = 0;
    word.addEventListener('click', () => void activate(word));
    word.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) void activate(word);
    });
  }

  // Only the collision boundaries follow the changing line breaks.
  new MutationObserver(() => portrait?.layout()).observe(copy, { childList: true, characterData: true, subtree: true });
}

const copy = document.querySelector<HTMLElement>('.about-copy');
const layer = document.querySelector<HTMLElement>('.portrait-critters');
const photo = document.querySelector<HTMLElement>('.about-visual');
if (copy && layer && photo) enhance(copy, layer, photo);
