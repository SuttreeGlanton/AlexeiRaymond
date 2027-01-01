import { createPassageHistory } from '../lib/commonplace-shuffle.mjs';

const previewLines = 6;

// A single sentence (or even the text before [[more]]) can exceed the
// available lines. Fit a temporary prefix at a word boundary. Cloning the
// range preserves inline emphasis and leaves the full passage untouched.
function fitOpening(quote: HTMLQuoteElement, limit: number) {
  const first = quote.querySelector('p')!;
  const preview = first.cloneNode(false) as HTMLParagraphElement;
  preview.dataset.preview = '';
  preview.dataset.continued = '…';
  const words: { node: Node; end: number }[] = [];
  const walker = document.createTreeWalker(first, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('[data-tail]')) continue;
    for (const match of node.textContent!.matchAll(/\S+/gu)) {
      const word = match[0].replace(/[.,;:–—]+$/u, '');
      if (word) words.push({ node, end: match.index + word.length });
    }
  }
  if (!words.length) return;
  quote.prepend(preview);
  const range = document.createRange();
  range.setStart(first, 0);
  function show(index: number) {
    range.setEnd(words[index].node, words[index].end);
    preview.replaceChildren(range.cloneContents());
  }
  let low = 0;
  let high = words.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    show(mid);
    if (preview.getBoundingClientRect().height <= limit) low = mid;
    else high = mid - 1;
  }
  show(low);
}

function initCommonplace(root: HTMLElement) {
  const entries = Array.from(root.querySelectorAll('template'), template => ({
    author: template.dataset.author!,
    continuation: template.hasAttribute('data-continuation'),
    template,
  }));
  const view = root.querySelector<HTMLElement>('.commonplace-view')!;
  const current = view.querySelector<HTMLElement>('.commonplace-current')!;
  const reserve = view.querySelector<HTMLElement>('.commonplace-reserve')!;
  // Reuse the reader's one pixel heart across the passage templates.
  const toggle = current.querySelector<HTMLButtonElement>('.commonplace-expand')!;
  const nav = root.querySelector<HTMLElement>('.commonplace-nav')!;
  const previous = root.querySelector<HTMLButtonElement>('[data-previous]')!;
  const next = root.querySelector<HTMLButtonElement>('[data-next]')!;
  const status = root.querySelector<HTMLElement>('[role="status"]')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const passageAt = createPassageHistory(entries);
  let cursor = 0;
  let expanded = false;
  let sizeAnimation: Animation | undefined;
  let held = false;
  let needsFit = false;
  const paused = new Set<Animation>();

  function fitPassage() {
    if (held) { needsFit = true; return; }
    const figure = current.querySelector('figure')!;
    const quote = figure.querySelector('blockquote')!;
    quote.querySelector('[data-preview]')?.remove();
    figure.removeAttribute('data-folded');
    const lineHeight = parseFloat(getComputedStyle(quote).lineHeight);
    const limit = lineHeight * previewLines + 1;
    // Paragraph spacing is not an extra line of text.
    const lines = Array.from(quote.children).reduce((sum, p) =>
      sum + Math.round(p.getBoundingClientRect().height / lineHeight), 0);
    const canFold = lines > previewLines;
    if (!canFold) expanded = false;
    if (canFold && !expanded) {
      figure.setAttribute('data-folded', '');
      if (quote.getBoundingClientRect().height > limit) fitOpening(quote, limit);
    }
    if (!canFold && document.activeElement === toggle && !nav.hidden) next.focus({ preventScroll: true });
    toggle.hidden = !canFold;
    toggle.setAttribute('aria-expanded', String(!canFold || expanded));
    toggle.setAttribute('aria-label', expanded ? 'Collapse passage' : 'Expand passage');
    toggle.title = toggle.getAttribute('aria-label')!;
  }

  function transition(update: () => void, fade: boolean) {
    const before = view.getBoundingClientRect().height;
    sizeAnimation?.cancel();
    view.style.overflow = '';
    update();
    if (reduced.matches || !view.animate) return;
    const after = view.getBoundingClientRect().height;
    if (Math.abs(before - after) > 1) {
      view.style.overflow = 'clip';
      sizeAnimation = view.animate([{ height: before + 'px' }, { height: after + 'px' }],
        { duration: 220, easing: 'ease' });
      sizeAnimation.onfinish = () => { view.style.overflow = ''; };
    }
    if (fade) current.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: 180, easing: 'ease-out' });
  }

  function showPassage() {
    expanded = false;
    current.replaceChildren(passageAt(cursor).template.content.cloneNode(true));
    if (cursor === 0 && document.activeElement === previous) next.focus({ preventScroll: true });
    previous.disabled = cursor === 0;
    const quote = current.querySelector('blockquote')!;
    quote.id = 'commonplace-passage';
    quote.after(toggle);
    fitPassage();
  }

  nav.hidden = entries.length < 2;
  reserve.style.setProperty('--preview-lines', String(previewLines));
  const credits = new Map<string, HTMLElement>();
  for (const { template } of entries) {
    const credit = template.content.querySelector('figcaption')!;
    credits.set(credit.innerHTML, credit);
  }
  for (const credit of credits.values()) {
    const sample = document.createElement('figure');
    sample.append(credit.cloneNode(true));
    reserve.append(sample);
  }
  root.toggleAttribute('data-browsable', !nav.hidden);
  showPassage();
  function move(step: number, remix = false) {
    if (held || entries.length < 2 || cursor + step < 0) return;
    cursor += step;
    // A bio remix lands on an opening, even when replaying forward history.
    if (remix) while (passageAt(cursor).continuation) cursor++;
    transition(showPassage, true);
    status.textContent = current.querySelector('blockquote p')!.textContent!.trim().split(/\s+/).slice(0, 8).join(' ')
      + '… ' + current.querySelector('figcaption')!.textContent!.trim();
  }
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  document.querySelector('[data-bio-remix]')?.addEventListener('click', () => move(1, true));

  const swipeLayout = matchMedia('(max-width: 1080px) and (any-pointer: coarse)');
  const corner = root.querySelector<SVGSVGElement>('.commonplace-page-corner')!;
  const turn = root.querySelector<HTMLButtonElement>('.commonplace-turn')!;
  // The same drawing is a swipe hint on touch layouts and a button beside the heading elsewhere.
  function placeCorner() {
    turn.hidden = nav.hidden || swipeLayout.matches;
    if (turn.hidden) view.after(corner);
    else turn.append(corner);
  }
  placeCorner();
  swipeLayout.addEventListener('change', () => {
    placeCorner();
    fitPassage();
  });
  turn.addEventListener('click', () => move(1));

  function togglePassage() {
    if (held) return;
    expanded = !expanded;
    transition(fitPassage, false);
  }
  toggle.addEventListener('click', togglePassage);

  const tapSlop = 10;
  let swipe: { id: number; x: number; y: number; heartTap: boolean; time: number } | undefined;
  // Start anywhere in the reader section, including the heading and heart.
  root.addEventListener('touchstart', event => {
    swipe = undefined;
    if (held || !swipeLayout.matches || entries.length < 2 || event.touches.length !== 1 ||
        (event.target instanceof Element && event.target.closest('button:not(.commonplace-expand), a'))) return;
    const touch = event.touches[0];
    swipe = {
      id: touch.identifier, x: touch.clientX, y: touch.clientY, time: event.timeStamp,
      heartTap: event.target instanceof Node && toggle.contains(event.target),
    };
  }, { passive: true });
  root.addEventListener('touchmove', event => {
    if (!swipe) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== swipe.id) {
      swipe = undefined;
      return;
    }
    // Once the gesture is clearly a vertical scroll, do not turn a passage
    // if the thumb happens to drift sideways before lifting.
    const dx = Math.abs(touch.clientX - swipe.x);
    const dy = Math.abs(touch.clientY - swipe.y);
    if (Math.hypot(dx, dy) >= tapSlop) swipe.heartTap = false;
    if (dy >= 16 && dy > dx) swipe = undefined;
  }, { passive: true });
  root.addEventListener('touchcancel', () => { swipe = undefined; }, { passive: true });
  root.addEventListener('touchend', event => {
    const start = swipe;
    swipe = undefined;
    if (!start || held || !swipeLayout.matches || event.touches.length || window.getSelection()?.type === 'Range') return;
    const touch = Array.from(event.changedTouches).find(touch => touch.identifier === start.id);
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) >= 32 && Math.abs(dx) > 1.25 * Math.abs(dy)) {
      // A swipe that starts over the heart is navigation, not an expand tap.
      if (event.cancelable) event.preventDefault();
      move(dx < 0 ? 1 : -1);
    } else if (start.heartTap && Math.hypot(dx, dy) < tapSlop && event.timeStamp - start.time < 500 &&
        event.cancelable && !event.defaultPrevented &&
        toggle.contains(document.elementFromPoint(touch.clientX, touch.clientY))) {
      // Chrome can omit the click after a swipe. Consume a confirmed tap once,
      // leaving non-cancelable touches, mouse and keyboard to native activation.
      event.preventDefault();
      togglePassage();
    }
  }, { passive: false });

  // CSS holds the repeating page corner and heart, including after a layout
  // change. Retain the playheads of in-flight passage fades and size changes.
  document.addEventListener('about-time-stop', event => {
    const frozen = (event as CustomEvent<boolean>).detail;
    if (held === frozen) return;
    held = frozen;
    swipe = undefined;
    if (held) {
      for (const animation of root.getAnimations({ subtree: true })) {
        // The repeating CSS animations are controlled by the frozen body class.
        if (animation instanceof CSSAnimation) continue;
        if (animation.playState !== 'running' && !animation.pending) continue;
        animation.pause();
        paused.add(animation);
      }
    } else {
      for (const animation of paused) {
        if (animation.playState === 'paused') animation.play();
      }
      paused.clear();
      if (needsFit) { needsFit = false; fitPassage(); }
    }
  });

  // The reserve tracks wrapping width and responsive line height, and
  // never changes size when a passage expands or collapses.
  const observer = new ResizeObserver(fitPassage);
  observer.observe(reserve, { box: 'border-box' });
  document.fonts.addEventListener('loadingdone', fitPassage);
}

const root = document.querySelector<HTMLElement>('#commonplace');
if (root) initCommonplace(root);
