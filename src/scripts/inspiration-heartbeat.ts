import { createPortraitClock } from '../lib/portrait-clock.mjs';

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

function shuffled<T>(names: T[]): T[] {
  const result = [...names];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other]!, result[index]!];
  }
  return result;
}

// Shuffle whole pairs so neither country is stranded at a queue boundary.
// The second country completes its pair and the next block gets a turn.
function locations(names: string[], current: string | null, opening = false) {
  const remaining = new Set(names);
  const blocks: string[][] = [];
  for (const pair of [['Serbia.', 'Bosnia.'], ['Russia.', 'Uzbekistan.']]) {
    if (!pair.every(name => remaining.has(name))) continue;
    for (const name of pair) remaining.delete(name);
    blocks.push(shuffled(pair));
  }
  for (const name of remaining) blocks.push([name]);
  const queue = shuffled(blocks);
  if (current) {
    const index = queue.findIndex(block => block.includes(current));
    if (opening && index >= 0) {
      const [first] = queue.splice(index, 1);
      return [...first!.filter(name => name !== current), ...queue.flat()];
    }
    if (index === 0 && queue.length > 1) queue.push(queue.shift()!);
  }
  return queue.flat();
}

const isDrink = (name: string | null) => name === 'sake' || name === 'soju';

function rotateWord(ticker: Ticker, outgoing?: Set<string | null>) {
  const { credit, slots, nextSlot, queue, venues } = ticker;
  if (credit.hasAttribute('data-location-heartbeat')) {
    const slot = slots[nextSlot]!;
    if (!queue.length) queue.push(...locations(venues, slot.textContent));
    slot.textContent = queue.shift()!;
    return;
  }
  // For a full remix, only slots already filled with new words stay on screen.
  const keepDrink = credit.hasAttribute('data-love-heartbeat') &&
    slots.some((slot, i) => (outgoing ? i < nextSlot : i !== nextSlot) && isDrink(slot.textContent));
  const fits = (name: string) => !keepDrink || !isDrink(name);

  // If only a blocked drink remains, keep it first in line across the refill.
  if (!queue.some(fits)) {
    const excluded = new Set([...slots.map(slot => slot.textContent), ...queue, ...(outgoing ?? [])]);
    queue.push(...shuffled(venues.filter(name => !excluded.has(name))));
  }
  const pick = queue.findIndex(fits);
  if (pick >= 0) slots[nextSlot]!.textContent = queue.splice(pick, 1)[0]!;
}

// Rotation follows the biography's reading order on one shared clock.
for (const credit of selectors.flatMap((selector) => [...document.querySelectorAll<HTMLElement>(selector)])) {
  const slots = [...credit.querySelectorAll<HTMLElement>('[data-inspiration-name], [data-heartbeat-location], [data-heartbeat-love]')];
  const venues: string[] = JSON.parse(credit.dataset.names ?? '[]');

  // Keep the authored opening biography; inspiration names start shuffled.
  let queue: string[];
  if (credit.hasAttribute('data-location-heartbeat')) {
    queue = locations(venues, slots[0]?.textContent ?? null, true);
  } else if (!credit.hasAttribute('data-inspiration-heartbeat')) {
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

const clock = createPortraitClock();
let nextTicker = 0;
let timer = 0;
let activeTicker: Ticker | undefined;
let activeAnimation: Animation | undefined;
let generation = 0;
let pageActive = true;

const running = () => !clock.frozen && pageActive && !document.hidden && !reducedMotion.matches && !print.matches
  && tickers.some((ticker) => ticker.visible);

function stop() {
  clock.clearTimeout(timer);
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
  const currentGeneration = generation;
  activeTicker = ticker;
  try {
    activeAnimation = slot.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 180, easing: 'ease-in', fill: 'forwards',
    });
    await activeAnimation.finished;
    if (generation !== currentGeneration || !running() || !ticker.visible) return;

    rotateWord(ticker);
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
  if (running()) timer = clock.setTimeout(beat, pause);
}

function sync() {
  // Scroll and font/visibility changes may happen during the held frame.
  // Do not cancel its animation or spend a turn until the watch releases it.
  if (clock.frozen) return;
  if (!running() || (activeTicker && !activeTicker.visible)) stop();
  if (running() && !timer && !activeTicker) timer = clock.setTimeout(beat, openingDelay);
}

function remix() {
  if (clock.frozen) return;
  stop();
  nextTicker = 0;
  for (const ticker of tickers) {
    // Keep the existing queues, including paired places and deferred drinks.
    // A refill partway through a trio must exclude all three outgoing words.
    const outgoing = new Set(ticker.slots.map(slot => slot.textContent));
    for (const index of ticker.slots.keys()) {
      ticker.nextSlot = index;
      rotateWord(ticker, outgoing);
    }
    ticker.nextSlot = 0;
  }
  sync();
}

if (tickers.length) {
  const button = document.querySelector<HTMLButtonElement>('[data-bio-remix]');
  if (button) {
    button.addEventListener('click', remix);
    button.disabled = false;
  }
  document.addEventListener('about-time-stop', event => {
    const held = (event as CustomEvent<boolean>).detail;
    if (held === clock.frozen) return;
    if (held) {
      clock.pause();
      activeAnimation?.pause();
    } else {
      clock.resume();
      if (activeAnimation && (activeAnimation.playState === 'paused' || activeAnimation.pending)) activeAnimation.play();
      sync();
    }
    if (button) button.disabled = held;
  });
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
