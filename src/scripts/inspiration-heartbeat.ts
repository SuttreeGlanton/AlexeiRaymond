export {};

type Ticker = {
  credit: HTMLElement;
  slots: HTMLElement[];
  venues: string[];
  queue: string[];
  nextSlot: number;
  visible: boolean;
};

const tickers: Ticker[] = [];
const selectors = ['[data-location-heartbeat]', '[data-love-heartbeat]', '[data-inspiration-heartbeat]'];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const print = window.matchMedia('print');
const pause = 1700;
const openingDelay = 2600;

function shuffled(names: string[]): string[] {
  const result = [...names];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

// Rotation follows the biography's reading order on one shared clock.
for (const credit of selectors.flatMap((selector) => [...document.querySelectorAll<HTMLElement>(selector)])) {
  const slots = [...credit.querySelectorAll<HTMLElement>('[data-inspiration-name], [data-heartbeat-location], [data-heartbeat-love]')];
  const venues: string[] = JSON.parse(credit.dataset.names ?? '[]');

  // Keep the authored opening biography; inspiration names start shuffled.
  // Refill only after the queue is exhausted, excluding visible values.
  let queue: string[];
  if (!credit.hasAttribute('data-inspiration-heartbeat')) {
    queue = shuffled(venues.filter((name) => !slots.some((slot) => slot.textContent === name)));
  } else {
    queue = shuffled(venues);
    for (const slot of slots) {
      const name = queue.shift();
      if (name) slot.textContent = name;
    }
  }
  if (slots.length > 0 && queue.length > 0 && typeof slots[0]!.animate === 'function') {
    tickers.push({ credit, slots, venues, queue, nextSlot: 0, visible: false });
  }
}

let nextTicker = 0;
let timer = 0;
let activeTicker: Ticker | undefined;
let activeAnimation: Animation | undefined;
let generation = 0;
let pageActive = true;

const running = () => pageActive && !document.hidden && !reducedMotion.matches && !print.matches
  && tickers.some((ticker) => ticker.visible);

function stop() {
  window.clearTimeout(timer);
  timer = 0;
  generation++;
  activeAnimation?.cancel();
  activeAnimation = undefined;
  activeTicker = undefined;
}

async function beat() {
  timer = 0;
  if (!running()) return;
  // Offscreen sections do not consume a turn or run an animation.
  let index = nextTicker;
  while (!tickers[index]!.visible) index = (index + 1) % tickers.length;
  const ticker = tickers[index]!;
  const slot = ticker.slots[ticker.nextSlot]!;
  // The first rabbit can still be loading on a slow connection. Skip its
  // turn without fading the word or consuming the next queued value.
  if (slot.dataset?.rabbitPending) {
    ticker.nextSlot = (ticker.nextSlot + 1) % ticker.slots.length;
    nextTicker = (index + 1) % tickers.length;
    timer = window.setTimeout(beat, openingDelay);
    return;
  }
  const currentGeneration = generation;
  activeTicker = ticker;
  try {
    activeAnimation = slot.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 180, easing: 'ease-in', fill: 'forwards',
    });
    await activeAnimation.finished;
    if (generation !== currentGeneration || !running() || !ticker.visible) return;

    if (!ticker.queue.length) {
      const visibleNames = ticker.slots.map((item) => item.textContent);
      ticker.queue = shuffled(ticker.venues.filter((name) => !visibleNames.includes(name)));
    }
    slot.textContent = ticker.queue.shift()!;
    ticker.nextSlot = (ticker.nextSlot + 1) % ticker.slots.length;
    nextTicker = (index + 1) % tickers.length;
    activeAnimation.cancel();
    activeAnimation = slot.animate([
      { opacity: 0, textShadow: '0 0 0 transparent', offset: 0 },
      { opacity: 1, textShadow: '0 0 5px rgba(190, 160, 110, 0.24)', offset: 0.3 },
      { opacity: 0.92, textShadow: '0 0 1px rgba(190, 160, 110, 0.06)', offset: 0.5 },
      { opacity: 1, textShadow: '0 0 4px rgba(190, 160, 110, 0.18)', offset: 0.7 },
      { opacity: 1, textShadow: '0 0 0 transparent', offset: 1 },
    ], { duration: 720, easing: 'ease-in-out' });
    await activeAnimation.finished;
  } catch {
    // Cancellation on scroll, tab change or reduced motion is intentional.
  }
  if (generation !== currentGeneration) return;
  activeAnimation?.cancel();
  activeAnimation = undefined;
  activeTicker = undefined;
  if (running()) timer = window.setTimeout(beat, pause);
}

function sync() {
  if (!running() || (activeTicker && !activeTicker.visible)) stop();
  if (running() && !timer && !activeTicker) timer = window.setTimeout(beat, openingDelay);
}

if (tickers.length) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const ticker = tickers.find((item) => item.credit === entry.target);
      if (ticker) ticker.visible = entry.isIntersecting;
    }
    sync();
  });
  for (const ticker of tickers) observer.observe(ticker.credit);
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
  print.addEventListener('change', sync);
  window.addEventListener('pagehide', () => { pageActive = false; stop(); });
  window.addEventListener('pageshow', () => { pageActive = true; sync(); });
}
