import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createPortraitClock } from '../src/lib/portrait-clock.mjs';

// Exercise the real rotation controller with a clock and cancellable animations.
const source = ts.transpileModule(readFileSync(new URL('../src/scripts/inspiration-heartbeat.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const kinds = ['location', 'love', 'inspiration'];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function setup({ reduced = false, unsupported = [], loves, locations, random = Math.random } = {}) {
  let now = 0, id = 0;
  const timers = new Map(), writes = [], starts = [], active = new Set();
  let maxActive = 0, observer;
  const later = (callback, delay) => { const key = ++id; timers.set(key, { time: now + delay, callback }); return key; };
  const document = new EventTarget(), window = new EventTarget();
  document.hidden = false;
  const button = new EventTarget();
  document.querySelector = selector => selector === '[data-bio-remix]' ? button : null;
  const remix = () => button.dispatchEvent(new Event('click'));
  const media = new Map(['(prefers-reduced-motion: reduce)', 'print'].map(query => [query, Object.assign(new EventTarget(), { matches: false })]));
  media.get('(prefers-reduced-motion: reduce)').matches = reduced;
  const roots = kinds.map(kind => {
    const names = ({ love: loves, location: locations })[kind] ??
      Array.from({ length: 7 }, (_, index) => `${kind}-${index}`);
    const slots = names.slice(0, kind === 'location' ? 1 : 3).map((initial, index) => {
      let value = initial;
      return {
        dataset: {},
        get textContent() { return value; },
        set textContent(next) { value = next; writes.push({ kind, index, value, time: now }); },
        animate: unsupported.includes(kind) ? undefined : (_, options) => {
          starts.push({ kind, index, time: now });
          let resolve, reject, pending = true;
          const animation = { finished: new Promise((yes, no) => { resolve = yes; reject = no; }) };
          active.add(animation); maxActive = Math.max(maxActive, active.size);
          let key, remaining = options.duration, startedAt = now;
          const arm = () => {
            startedAt = now;
            animation.playState = 'running';
            key = later(() => { pending = false; animation.playState = 'finished'; active.delete(animation); resolve(); }, remaining);
          };
          arm();
          animation.pause = () => {
            if (animation.playState !== 'running') return;
            timers.delete(key); remaining -= now - startedAt; animation.playState = 'paused';
          };
          animation.play = () => { if (animation.playState === 'paused') arm(); };
          animation.cancel = () => { timers.delete(key); active.delete(animation); if (pending) { pending = false; reject(new Error('Cancelled')); } };
          return animation;
        },
      };
    });
    return { kind, slots, dataset: { names: JSON.stringify(names) }, querySelectorAll: () => slots,
      hasAttribute: attribute => attribute === `data-${kind}-heartbeat` };
  });
  // Deliberately return DOM elements by selector, independently of array order.
  document.querySelectorAll = selector => roots.filter(root => selector === `[data-${root.kind}-heartbeat]`);
  window.matchMedia = query => media.get(query);
  window.setTimeout = later; window.clearTimeout = key => timers.delete(key);
  class IntersectionObserver {
    constructor(callback) { observer = callback; }
    observe() {}
  }
  const require = name => {
    assert.equal(name, '../lib/portrait-clock.mjs');
    return { createPortraitClock: () => createPortraitClock(() => now, window) };
  };
  vm.runInNewContext(source, { exports: {}, require, document, window, IntersectionObserver, Math: Object.assign(Object.create(Math), { random }) });
  writes.length = 0;
  const visible = (values = Object.fromEntries(kinds.map(kind => [kind, true]))) => {
    observer(Object.entries(values).map(([kind, isIntersecting]) => ({ target: roots.find(root => root.kind === kind), isIntersecting })));
  };
  const advance = async milliseconds => {
    const end = now + milliseconds;
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].time - b[1].time)[0];
      if (!next || next[1].time > end) break;
      now = next[1].time; timers.delete(next[0]); next[1].callback(); await flush();
    }
    now = end; await flush();
  };
  const preference = (query, value) => { const signal = media.get(query); signal.matches = value; signal.dispatchEvent(new Event('change')); };
  const hold = detail => document.dispatchEvent(Object.assign(new Event('about-time-stop'), { detail }));
  return { remix, roots, writes, starts, timers, active, button, hold, document, window, visible, advance, preference, maxActive: () => maxActive };
}

test('locale, one love and one inspiration alternate without overlapping, with a pause after each fade', async () => {
  const state = setup(); state.visible();
  await state.advance(2600 * 19);
  assert.deepEqual(state.writes.map(item => item.kind), Array.from({ length: 18 }, (_, i) => kinds[i % 3]));
  assert.deepEqual(state.starts.filter((_, i) => i % 2 === 0).slice(0, 18).map(item => item.time), Array.from({ length: 18 }, (_, i) => 2600 * (i + 1)));
  for (const kind of ['love', 'inspiration']) {
    assert.deepEqual(state.writes.filter(item => item.kind === kind).map(item => item.index), [0, 1, 2, 0, 1, 2]);
  }
  assert.equal(state.maxActive(), 1);
  assert.equal(state.timers.size, 1);
  for (const root of state.roots) assert.equal(new Set(root.slots.map(slot => slot.textContent)).size, root.slots.length);
});

test('hiding the tab mid-fade cancels cleanly and resumes the same uncompleted turn', async () => {
  const state = setup(); state.visible(); await state.advance(2650);
  state.document.hidden = true; state.document.dispatchEvent(new Event('visibilitychange')); await state.advance(20000);
  assert.equal(state.active.size, 0); assert.equal(state.timers.size, 0); assert.equal(state.writes.length, 0);
  state.document.hidden = false; state.document.dispatchEvent(new Event('visibilitychange'));
  await state.advance(2780);
  assert.deepEqual(state.writes.map(item => item.kind), ['location']);
});

test('hidden sections are skipped and scrolling another section into view does not interrupt an active turn', async () => {
  const state = setup(); state.visible({ location: true, love: false, inspiration: false });
  await state.advance(2650); state.visible({ love: true }); await state.advance(8000);
  assert.deepEqual(state.writes.map(item => item.kind), ['location', 'love', 'location', 'love']);
  assert.equal(state.maxActive(), 1);
  state.visible({ location: false, love: false }); await state.advance(20000);
  assert.equal(state.timers.size, 0); assert.equal(state.active.size, 0);
  state.visible({ inspiration: true }); await state.advance(2780);
  assert.equal(state.writes.at(-1).kind, 'inspiration');
});

test('reduced motion, printing and page exit suspend the shared clock without duplicate restarts', async () => {
  const state = setup({ reduced: true }); state.visible(); await state.advance(20000);
  assert.equal(state.starts.length, 0);
  state.preference('(prefers-reduced-motion: reduce)', false); await state.advance(2900);
  assert.deepEqual(state.writes.map(item => item.kind), ['location']);
  state.preference('print', true); await state.advance(20000);
  assert.equal(state.active.size, 0); assert.equal(state.timers.size, 0);
  state.preference('print', false); await state.advance(2780);
  assert.deepEqual(state.writes.map(item => item.kind), ['location', 'love']);
  state.window.dispatchEvent(new Event('pagehide')); state.visible(); await state.advance(20000);
  assert.equal(state.timers.size, 0); assert.equal(state.active.size, 0);
  state.window.dispatchEvent(new Event('pageshow')); state.window.dispatchEvent(new Event('pageshow'));
  await state.advance(2780);
  assert.deepEqual(state.writes.map(item => item.kind), ['location', 'love', 'inspiration']);
  assert.equal(state.maxActive(), 1);
});

test('scrolling away mid-fade restores the slot and the remaining visible section continues', async () => {
  const state = setup(); state.visible(); await state.advance(2650);
  state.visible({ location: false }); await state.advance(2780);
  assert.deepEqual(state.writes.map(item => item.kind), ['love']);
  assert.equal(state.maxActive(), 1);
});

test('sections without animation support stay static while supported sections keep rotating', async () => {
  const state = setup({ unsupported: ['location', 'love'] }); state.visible(); await state.advance(8000);
  assert.deepEqual(state.writes.map(item => item.kind), ['inspiration', 'inspiration', 'inspiration']);
  assert.equal(state.maxActive(), 1);
});

test('both country pairs stay together in either order without starving the other locations', async () => {
  const locations = ['the Middle East.', 'Serbia.', 'Russia.', 'the U.S.', 'Bosnia.', 'Uzbekistan.', 'Italy.'];
  for (const roll of [0, 0.999]) {
    const state = setup({ locations, random: () => roll });
    state.visible({ location: true });
    await state.advance(2600 * locations.length * 5);
    const words = [locations[0], ...state.writes.map(w => w.value)];
    assert.equal(words.length, locations.length * 5);
    for (let i = 0; i < words.length; i += locations.length) {
      const cycle = words.slice(i, i + locations.length);
      assert.deepEqual(new Set(cycle), new Set(locations));
      assert.notEqual(cycle[0], words[i - 1]);
      for (const [a, b] of [['Serbia.', 'Bosnia.'], ['Russia.', 'Uzbekistan.']]) {
        assert.equal(cycle.indexOf(b) - cycle.indexOf(a), roll ? 1 : -1);
      }
    }
  }
});

test('the three love words rotate independently of sprite loading', async () => {
  const state = setup();
  state.visible();
  await state.advance(2600 * 9);
  assert.deepEqual(state.writes.filter(item => item.kind === 'love').map(item => item.index), [0, 1, 2]);
  assert.equal(state.timers.size, 1);
});

test('sake and soju never share a trio, including across refills in either order', async () => {
  const opening = ['cuberdons', 'rabbits', 'giandujotti'];
  for (const drinks of [['sake', 'soju'], ['soju', 'sake']]) {
    // Keep the shuffle in input order so the two drinks always end the first queue.
    const loves = [...opening, 'cats', 'dogs', ...drinks];
    const state = setup({ loves, random: () => 0.999 });
    state.visible({ love: true });
    await state.advance(2600 * 81);
    const trio = [...opening];
    assert.equal(state.writes.length, 80);
    for (const { index, value } of state.writes) {
      assert.ok(!trio.includes(value));
      trio[index] = value;
      assert.ok(trio.filter(word => drinks.includes(word)).length <= 1);
    }
    // The deferred drink takes the outgoing drink's slot on its first valid turn.
    assert.equal(state.writes[2].value, drinks[0]);
    assert.equal(state.writes[5].value, drinks[1]);
    assert.deepEqual(new Set(state.writes.map(change => change.value)), new Set(loves));
  }
});

test('remixing during a fade replaces all seven slots and restarts one clock in reading order', async () => {
  const state = setup();
  state.visible();
  await state.advance(2650);
  state.remix();
  await state.advance(1000);
  state.remix();
  await state.advance(2599);
  assert.equal(state.writes.length, 14);
  assert.equal(state.active.size, 0);
  assert.equal(state.timers.size, 1);
  await state.advance(2600 * 3);
  assert.deepEqual(state.writes.slice(14).map(({ kind, index }) => [kind, index]),
    [['location', 0], ['love', 0], ['inspiration', 0]]);
  assert.equal(state.maxActive(), 1);
});

test('manual remixes work offscreen and with reduced motion, without recycling a visible word', () => {
  const loves = ['cats', 'dogs', 'rabbits', 'monkeys', 'apes', 'sake', 'soju'];
  for (const roll of [0, 0.999]) {
    const state = setup({ reduced: true, loves, random: () => roll });
    const read = () => state.roots.map(root => root.slots.map(slot => slot.textContent));
    for (let i = 0; i < 50; i++) {
      const before = read();
      state.remix();
      const after = read();
      for (const [index, values] of after.entries()) {
        assert.equal(new Set(values).size, values.length);
        assert.ok(values.every(word => !before[index].includes(word)));
      }
      assert.ok(!after[1].includes('sake') || !after[1].includes('soju'));
    }
    assert.equal(state.timers.size, 0);
    assert.equal(state.starts.length, 0);
  }
});


test('the watch freezes pending rotation, in-progress fades, and manual remix until released', async () => {
  const state = setup(); state.visible();
  await state.advance(1000);
  state.hold(true); state.remix();
  await state.advance(20000);
  assert.equal(state.button.disabled, true);
  assert.equal(state.starts.length, 0);
  assert.equal(state.writes.length, 0);
  state.hold(false);
  assert.equal(state.button.disabled, false);
  await state.advance(1599);
  assert.equal(state.starts.length, 0);
  await state.advance(51);
  assert.equal(state.starts.length, 1);
  state.hold(true);
  assert.equal([...state.active][0].playState, 'paused');
  await state.advance(20000);
  assert.equal(state.writes.length, 0);
  state.hold(false);
  await state.advance(129);
  assert.equal(state.writes.length, 0);
  await state.advance(1);
  assert.deepEqual(state.writes.map(item => item.kind), ['location']);
  await state.advance(100);
  state.hold(true);
  await state.advance(20000);
  assert.equal(state.writes.length, 1);
  state.hold(false);
  await state.advance(2420);
  assert.equal(state.starts.at(-1).kind, 'love');
  assert.equal(state.maxActive(), 1);
});
