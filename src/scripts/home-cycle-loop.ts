import type { MobileFluxController } from './home-cycle-mobile-flux';

/** Mobile cycle loop, focus color and lazy liquid effect. */
export function initHomeCycleLoop() {
  const media = window.matchMedia('(max-width: 640px)');
  const gridElement = document.querySelector<HTMLElement>('[data-home-cycle-focus]');

  if (!gridElement) return;

  const grid: HTMLElement = gridElement;
  // Preview comparisons: off keeps the new layout; original restores
  // the existing layout too. These switches never alter desktop.
  const liquidMode = new URLSearchParams(window.location.search).get('mobile-liquid');
  const centeredLayout = liquidMode !== 'original';
  grid.toggleAttribute('data-mobile-flux-layout', centeredLayout);
  const liquidEligible = window.matchMedia('(max-width: 640px) and (prefers-reduced-motion: no-preference)');
  let liquid: MobileFluxController | undefined;
  let loadingLiquid = false;
  let moving = false, touching = false;
  let resetTarget: number | undefined;
  let settleTimer = 0;
  const nativeScrollEnd = Reflect.has(grid, 'onscrollend');

  const tiles = Array.from(grid.querySelectorAll<HTMLElement>(':scope > .tile'));
  if (!tiles.length) return;

  let loop: { ordered: HTMLElement[]; before: HTMLElement[]; after: HTMLElement[] } | undefined;
  let geometry: { centers: number[]; viewportHalf: number; period: number } | undefined;
  let centeredCycleId: string | undefined;
  let focused: HTMLElement[] = [];
  let gridVisible = false;
  let frame = 0;

  function notifyLiquidSettled() {
    if (moving || touching || !media.matches || !gridVisible || !loop || !liquidEligible.matches || document.hidden) return;
    if (liquidMode === 'off' || liquidMode === 'original') return;
    if (!liquid) {
      if (loadingLiquid || !('IntersectionObserver' in window)) return;
      loadingLiquid = true;
      void import('./home-cycle-mobile-flux')
        .then(({ mountMobileCycleFlux }) => {
          liquid = mountMobileCycleFlux(grid, liquidEligible);
          notifyLiquidSettled();
        })
        .catch(() => { /* Keep the native gallery if decoration fails. */ });
      return;
    }
    const { centers, viewportHalf, period } = geometry ?? measureGeometry();
    const logical = loop.ordered.findIndex((tile) => tile.dataset.cycleId === centeredCycleId);
    if (logical < 0 || !period) return;
    const copy = Math.round((grid.scrollLeft + viewportHalf - centers[logical]) / period);
    const visible = [...loop.before, ...loop.ordered, ...loop.after];
    const index = (copy + 1) * loop.ordered.length + logical;
    if (index <= 0 || index >= visible.length - 1) return;
    liquid.settled(visible[index - 1], visible[index], visible[index + 1]);
  }

  function jumpTo(left: number) {
    if (Math.abs(grid.scrollLeft - left) < 0.5) return;
    resetTarget = left;
    grid.scrollTo({ left, behavior: 'instant' });
  }

  function clearFocus() {
    focused.forEach((tile) => tile.classList.remove('is-mobile-focus'));
    focused = [];
  }

  function createLoop() {
    // Match the existing visual order, which differs from the desktop fan.
    const visualOrder = tiles.map((tile) => ({ tile, order: Number(getComputedStyle(tile).order) }));
    visualOrder.sort((a, b) => a.order - b.order);
    const ordered = visualOrder.map(({ tile }) => tile);
    const copySet = (groupOrder: number) => ordered.map((tile) => {
      const copy = tile.cloneNode(true) as HTMLElement;
      copy.style.order = String(groupOrder);
      copy.setAttribute('aria-hidden', 'true');
      if (copy instanceof HTMLAnchorElement) copy.tabIndex = -1;
      return copy;
    });

    const before = copySet(visualOrder[0].order - 1);
    const after = copySet(visualOrder[visualOrder.length - 1].order + 1);
    const position = grid.scrollLeft;
    loop = { ordered, before, after };
    grid.prepend(...before);
    grid.append(...after);
    const { centers, viewportHalf, period } = measureGeometry();
    const restoredIndex = ordered.findIndex((tile) => tile.dataset.cycleId === centeredCycleId);
    const left = restoredIndex >= 0 ? centers[restoredIndex] - viewportHalf
      : centeredLayout ? centers[0] - viewportHalf : position + period;
    jumpTo(left);
  }

  function measureGeometry() {
    const gridBox = grid.getBoundingClientRect();
    const scrollLeft = grid.scrollLeft;
    const boxes = (loop?.ordered ?? tiles).map((tile) => tile.getBoundingClientRect());
    geometry = {
      centers: boxes.map((box) => box.left - gridBox.left + scrollLeft + box.width / 2),
      viewportHalf: gridBox.width / 2,
      period: loop ? loop.after[0].getBoundingClientRect().left - boxes[0].left : 0,
    };
    return geometry;
  }

  function invalidateGeometry() {
    geometry = undefined;
    scheduleUpdate();
    if (!moving && !touching && media.matches && gridVisible) {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(settle, 180);
    }
  }

  function recenterLoop() {
    if (!media.matches || !gridVisible || !loop) return;

    const { period: width } = geometry ?? measureGeometry();
    if (!width) return;
    const position = grid.scrollLeft;
    // Wait for the native swipe and snap to finish, then shift to the
    // same view in the original set. Allow for fractional snap positions.
    if (position < width - 1) {
      jumpTo(position + width);
    } else if (position >= 2 * width - 1) {
      jumpTo(position - width);
    }
  }

  function updateFocus() {
    frame = 0;
    if (!media.matches || !gridVisible) {
      clearFocus();
      return;
    }

    if (!loop && tiles.length > 1) createLoop();

    const { centers, viewportHalf, period } = geometry ?? measureGeometry();
    const carouselCenter = grid.scrollLeft + viewportHalf;
    const ordered = loop?.ordered ?? tiles;
    let closestIndex = 0;
    let closestDistance = Infinity;

    centers.forEach((center, index) => {
      const delta = center - carouselCenter;
      const distance = Math.abs(period ? delta - Math.round(delta / period) * period : delta);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestIndex = index;
      }
    });

    if (focused[0] === ordered[closestIndex]) {
      notifyLiquidSettled();
      return;
    }
    centeredCycleId = ordered[closestIndex].dataset.cycleId;
    clearFocus();
    // Keep the visual state matched when a copy becomes an original.
    focused = [ordered[closestIndex]];
    if (loop) focused.push(loop.before[closestIndex], loop.after[closestIndex]);
    focused.forEach((tile) => tile.classList.add('is-mobile-focus'));
    notifyLiquidSettled();
  }

  function scheduleUpdate() {
    // Keep loop setup and measurements out of the opening render.
    if (!media.matches || !gridVisible || frame) return;
    frame = requestAnimationFrame(updateFocus);
  }

  function setGridVisible(visible: boolean) {
    if (gridVisible === visible) return;
    gridVisible = visible;

    if (gridVisible) {
      invalidateGeometry();
      return;
    }

    cancelAnimationFrame(frame);
    frame = 0;
    window.clearTimeout(settleTimer);
    moving = false;
    liquid?.suspend();
    clearFocus();
  }

  function settle() {
    window.clearTimeout(settleTimer);
    if (touching || !media.matches || !gridVisible) return;
    // Native momentum owns the gesture. Once it ends, use the exact
    // cached center so fractional scroll rounding cannot accumulate.
    moving = true;
    cancelAnimationFrame(frame);
    updateFocus();
    if (centeredLayout && loop) {
      const index = loop.ordered.findIndex((tile) => tile.dataset.cycleId === centeredCycleId);
      const { centers, viewportHalf } = geometry ?? measureGeometry();
      if (index >= 0) jumpTo(centers[index] - viewportHalf);
    } else recenterLoop();
    moving = false;
    notifyLiquidSettled();
  }

  function scheduleSettle() {
    window.clearTimeout(settleTimer);
    if (!touching && loop) settleTimer = window.setTimeout(settle, 150);
  }

  grid.addEventListener('scroll', () => {
    scheduleUpdate();
    if (!media.matches || !gridVisible) return;
    // A duplicate-to-original jump is not a fresh swipe. A genuine
    // gesture at any other position still immediately stops the painter.
    if (resetTarget !== undefined && Math.abs(grid.scrollLeft - resetTarget) < 1) {
      resetTarget = undefined;
      return;
    }
    resetTarget = undefined;
    window.clearTimeout(settleTimer);
    if (!moving) liquid?.moving();
    moving = true;
    if (!nativeScrollEnd) scheduleSettle();
  }, { passive: true });
  if (nativeScrollEnd) grid.addEventListener('scrollend', settle);
  grid.addEventListener('touchstart', () => {
    if (!media.matches) return;
    touching = true;
    moving = true;
    liquid?.moving();
    window.clearTimeout(settleTimer);
  }, { passive: true });
  function finishTouch(event: TouchEvent) {
    touching = event.targetTouches.length > 0;
    // Also handles a tap/vertical gesture that produces no scrollend.
    // Any subsequent momentum scroll cancels this timer on native paths.
    scheduleSettle();
  }
  grid.addEventListener('touchend', finishTouch, { passive: true });
  grid.addEventListener('touchcancel', finishTouch, { passive: true });
  liquidEligible.addEventListener('change', () => {
    if (liquidEligible.matches) settle();
    else liquid?.discard();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      touching = false;
      window.clearTimeout(settleTimer);
    } else settle();
  });
  window.addEventListener('pagehide', () => { touching = false; });
  window.addEventListener('pageshow', settle);
  window.addEventListener('resize', invalidateGeometry);
  if ('ResizeObserver' in window) new ResizeObserver(invalidateGeometry).observe(grid);

  media.addEventListener('change', () => {
    geometry = undefined;
    if (media.matches) {
      scheduleUpdate();
      return;
    }

    window.clearTimeout(settleTimer);
    moving = false;
    touching = false;
    resetTarget = undefined;
    liquid?.discard();
    clearFocus();
    loop?.before.forEach((tile) => tile.remove());
    loop?.after.forEach((tile) => tile.remove());
    loop = undefined;
  });

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        setGridVisible(entries.some((entry) => entry.isIntersecting));
      },
      { rootMargin: '120px 0px' },
    );

    observer.observe(grid);
  } else {
    // Old-browser fallback preserves the existing behavior.
    setGridVisible(true);
  }
}
