export {};

type Portrait = Awaited<ReturnType<typeof import('./portrait-critters').mount>>;

function enhance(credit: HTMLElement, layer: HTMLElement, photo: HTMLElement) {
  const groups = new Set(credit.dataset.animals?.split(' '));
  const words = [...credit.querySelectorAll<HTMLElement>('[data-heartbeat-love]')];
  let pending: Promise<Portrait> | undefined;
  let portrait: Portrait | undefined;

  // Expose the actual sentence and its controls instead of announcing both
  // the fallback list and the changing words. Keep the height reserves hidden.
  credit.querySelector('.sr-only')?.setAttribute('aria-hidden', 'true');
  credit.querySelector(':scope > [aria-hidden]:not(.sr-only)')?.removeAttribute('aria-hidden');
  credit.querySelector('.love-line:not(.love-reserve)')?.removeAttribute('aria-hidden');

  function update(word: HTMLElement) {
    const group = word.textContent ?? '';
    if (groups.has(group)) {
      word.setAttribute('role', 'button');
      word.tabIndex = 0;
      portrait?.follow(word, group);
    } else {
      word.removeAttribute('role');
      word.removeAttribute('tabindex');
    }
  }

  async function activate(word: HTMLElement) {
    const group = word.textContent ?? '';
    if (!groups.has(group)) return;
    try {
      pending ??= import('./portrait-critters').then(({ mount }) => mount(layer, photo));
      portrait = await pending;
    } catch {
      pending = undefined;
      return;
    }
    portrait.add(word, group);
    // The heartbeats continue while the first import is in flight.
    update(word);
  }

  for (const word of words) {
    update(word);
    word.addEventListener('click', () => void activate(word));
    word.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!event.repeat) void activate(word);
    });
  }

  // At the midpoint of the existing fade the heartbeat writes textContent.
  // Changes to the place or names can also move the edges of the text.
  new MutationObserver((changes) => {
    portrait?.layout();
    for (const word of words) {
      if (changes.some(({ target }) => word.contains(target))) update(word);
    }
  }).observe(photo.parentElement!, { childList: true, characterData: true, subtree: true });
}

const credit = document.querySelector<HTMLElement>('[data-love-heartbeat]');
const layer = document.querySelector<HTMLElement>('.portrait-critters');
const photo = document.querySelector<HTMLElement>('.about-visual');
if (credit && layer && photo) enhance(credit, layer, photo);
