export {};

type Portrait = Awaited<ReturnType<typeof import('./portrait-critters').mount>>;

const introKey = 'alexei.about.rabbit.seen';

function hasSeenRabbit() {
  try {
    return localStorage.getItem(introKey) === '1';
  } catch {
    return false;
  }
}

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

  // Share the first load with early taps. Returning visitors keep lazy loading.
  function prepare() {
    pending ??= import('./portrait-critters').then(({ mount }) => mount(layer, photo));
    return pending;
  }

  const rabbit = words.find((word) => word.textContent === 'rabbits');
  let cancelIntro: (() => void) | undefined;
  let rabbitRequested = false;

  async function activate(word: HTMLElement) {
    const group = word.textContent ?? '';
    if (!groups.has(group)) return;
    if (word === rabbit) rabbitRequested = true;
    try {
      portrait = await prepare();
    } catch {
      pending = undefined;
      return;
    }
    portrait.add(word, group);
    if (group === 'rabbits' && cancelIntro) finishIntro(true);
    // The heartbeats continue while the first import is in flight.
    update(word);
  }

  function finishIntro(shown: boolean) {
    cancelIntro?.();
    cancelIntro = undefined;
    if (rabbit) delete rabbit.dataset.rabbitPending;
    if (shown) {
      try { localStorage.setItem(introKey, '1'); } catch { /* Storage is optional. */ }
    }
  }

  if (rabbit && groups.has('rabbits') && !hasSeenRabbit()) {
    const introWord = rabbit;
    introWord.dataset.rabbitPending = 'true';
    let remaining = 2000;
    let started = 0;
    let timer = 0;
    let inView = false;
    const print = matchMedia('print');
    const events = new AbortController();
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry!.isIntersecting;
      syncIntro();
    });

    // Count only time the reader can see the portrait. The word stays
    // pinned until both the delay and the image decode have finished.
    function syncIntro() {
      if (!cancelIntro || rabbitRequested) return;
      if (timer) {
        remaining = Math.max(0, remaining - (performance.now() - started));
        window.clearTimeout(timer);
        timer = 0;
      }
      if (!inView || document.hidden || print.matches) return;
      if (hasSeenRabbit()) return finishIntro(false);
      if (remaining > 0) {
        started = performance.now();
        timer = window.setTimeout(() => {
          remaining = 0;
          timer = 0;
          syncIntro();
        }, remaining);
      } else if (portrait) {
        portrait.add(introWord, 'rabbits');
        finishIntro(true);
      }
    }

    cancelIntro = () => {
      window.clearTimeout(timer);
      observer.disconnect();
      events.abort();
    };
    const options = { signal: events.signal };
    observer.observe(photo);
    document.addEventListener('visibilitychange', syncIntro, options);
    print.addEventListener('change', syncIntro, options);
    window.addEventListener('pageshow', syncIntro, options);
    prepare().then((ready) => {
      portrait = ready;
      syncIntro();
    }, () => {
      pending = undefined;
      finishIntro(false);
    });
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
