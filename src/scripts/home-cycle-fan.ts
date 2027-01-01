/** Desktop cycle fan entrance, index focus and shuffle. */
export function initHomeCycleFan() {
  const desktop = window.matchMedia('(min-width: 861px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fanElement = document.querySelector<HTMLElement>('[data-home-cycle-fan]');

  if (!fanElement) return;

  const fan: HTMLElement = fanElement;

  const tiles = Array.from(fan.querySelectorAll<HTMLElement>('.tile'));
  if (!tiles.length) return;

  // Index links share the existing focus state. Keep them outside the fan
  // so the liquid renderer still measures exactly the same eight cards.
  const cycleIndex = fan.parentElement?.querySelector<HTMLElement>('.home-cycle-index');
  const indexLinks = Array.from(cycleIndex?.querySelectorAll<HTMLAnchorElement>('[data-home-cycle-link]') ?? []);
  const tileForLink = (link?: HTMLAnchorElement) =>
    link ? tiles.find((tile) => tile.dataset.cycleId === link.dataset.homeCycleLink) : undefined;

  // Match tab order to the layout while leaving the tablet index below the cards.
  function placeIndex() {
    if (!cycleIndex || desktop.matches === (cycleIndex.nextElementSibling === fan)) return;

    const focusedLink = indexLinks.find((link) => link === document.activeElement);
    if (desktop.matches) fan.before(cycleIndex);
    else fan.after(cycleIndex);
    focusedLink?.focus({ preventScroll: true });
  }

  function setFanFocus(focusedTile?: HTMLElement) {
    const liftTile = reducedMotion.matches ? undefined : focusedTile;
    tiles.forEach((tile) => {
      tile.classList.toggle('is-fan-focus', tile === liftTile);
    });
    indexLinks.forEach((link) => {
      link.classList.toggle('is-fan-highlight', link.dataset.homeCycleLink === focusedTile?.dataset.cycleId);
    });
  }

  function restoreFanFocus() {
    if (!desktop.matches) {
      setFanFocus();
      return;
    }

    /* Only genuine pointer or keyboard focus should lift a card. */
    const hoverTile = tiles.find((tile) => tile.matches(':hover'));
    const keyboardTile = tiles.find((tile) => tile.matches(':focus-visible'));
    const hoverLink = indexLinks.find((link) => link.matches(':hover'));
    const keyboardLink = indexLinks.find((link) => link.matches(':focus-visible'));
    setFanFocus(hoverTile ?? tileForLink(hoverLink) ?? keyboardTile ?? tileForLink(keyboardLink));
  }

  let entranceTimer = 0;
  let entranceObserver: IntersectionObserver | undefined;

  function finishFanEntrance() {
    window.clearTimeout(entranceTimer);
    entranceObserver?.disconnect();
    const wasMoving = fan.classList.contains('is-fan-pending') || fan.classList.contains('is-fan-entering');
    fan.classList.remove('is-fan-pending', 'is-fan-entering');
    if (wasMoving) {
      // Let the caller restore focus before the liquid checks the resting geometry.
      requestAnimationFrame(() => fan.dispatchEvent(new Event('home-cycle-fan-ready')));
    }
  }

  function playFanEntrance() {
    fan.classList.remove('is-fan-pending');
    fan.classList.add('is-fan-entering');

    /* 950ms animation + 135ms outermost delay: hand over right as the
       last ring lands, with no dead beat before the focus lift. */
    entranceTimer = window.setTimeout(() => {
      finishFanEntrance();
      restoreFanFocus();
    }, 1100);
  }

  function armFanEntrance() {
    if (!desktop.matches || reducedMotion.matches) {
      restoreFanFocus();
      return;
    }

    fan.classList.add('is-fan-pending');
    setFanFocus();

    if (!('IntersectionObserver' in window)) {
      playFanEntrance();
      return;
    }

    entranceObserver = new IntersectionObserver(
      (entries) => {
        if (!fan.classList.contains('is-fan-pending') || !entries.some((entry) => entry.isIntersecting)) return;

        entranceObserver?.disconnect();
        entranceTimer = window.setTimeout(playFanEntrance, 240);
      },
      {
        rootMargin: '0px 0px -12% 0px',
        threshold: 0.18,
      },
    );

    entranceObserver.observe(fan);
  }

  const shuffle = fan.parentElement?.querySelector<HTMLButtonElement>('.home-cycle-shuffle');
  let order = tiles;
  let shuffles: Animation[] = [];

  function stopShuffle() {
    shuffles.forEach((animation) => animation.cancel());
    shuffles = [];
  }

  function shuffleFan() {
    if (!desktop.matches || tiles.length < 2) return;
    // Sample before cancelling so a second click starts exactly where the cards are.
    const before = tiles.map((tile) => getComputedStyle(tile).transform);
    stopShuffle();
    finishFanEntrance();
    // Sattolo's shuffle moves every card. Keep the index and the original order intact.
    order = order.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    fan.dispatchEvent(new Event('home-cycle-fan-shuffle'));
    fan.append(...order);
    restoreFanFocus();
    if (reducedMotion.matches || !fan.animate) return;

    const after = tiles.map((tile) => getComputedStyle(tile).transform);
    shuffles = tiles.map((tile, i) => tile.animate([
      { transform: before[i], easing: 'ease-in' },
      { transform: 'translate(-50%, 28px) scale(.96)', offset: 0.38, easing: 'cubic-bezier(.18,.88,.3,1)' },
      { transform: after[i] },
    ], { duration: 440 }));
  }

  if (shuffle && tiles.length > 1) {
    shuffle.hidden = false;
    shuffle.addEventListener('click', shuffleFan);
  }

  tiles.forEach((tile) => {
    tile.addEventListener('pointerenter', () => {
      if (
        desktop.matches &&
        !fan.classList.contains('is-fan-pending') &&
        !fan.classList.contains('is-fan-entering')
      ) {
        setFanFocus(tile);
      }
    });

    tile.addEventListener('pointerleave', (event) => {
      // A lift can carry the card away from a stationary pointer. Wait for
      // real movement into a gap so the card and index reset without bouncing.
      if (desktop.matches && event.relatedTarget === fan) {
        fan.addEventListener('pointermove', restoreFanFocus, { once: true });
      }
    });

    tile.addEventListener('focusin', () => {
      if (desktop.matches) setFanFocus(tile);
    });
  });

  fan.addEventListener('pointerleave', restoreFanFocus);
  fan.addEventListener('focusout', (event) => {
    const nextTarget = event.relatedTarget;

    if (!(nextTarget instanceof Node) || !fan.contains(nextTarget)) {
      restoreFanFocus();
    }
  });

  indexLinks.forEach((link) => {
    function focusLinkedTile() {
      if (!desktop.matches) return;
      finishFanEntrance();
      setFanFocus(tileForLink(link));
    }

    link.addEventListener('pointerenter', focusLinkedTile);
    link.addEventListener('focusin', () => {
      if (link.matches(':focus-visible')) focusLinkedTile();
    });
    link.addEventListener('pointerleave', () => requestAnimationFrame(restoreFanFocus));
    link.addEventListener('focusout', () => requestAnimationFrame(restoreFanFocus));
  });

  desktop.addEventListener('change', () => {
    finishFanEntrance();
    if (!desktop.matches && order !== tiles) {
      stopShuffle();
      fan.append(...tiles);
      order = tiles;
    }
    placeIndex();
    restoreFanFocus();
  });
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      stopShuffle();
      finishFanEntrance();
    }
    restoreFanFocus();
  });

  placeIndex();
  armFanEntrance();
}
