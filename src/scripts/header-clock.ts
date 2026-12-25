/** Now uses a separate seven-segment clock in the mobile header. */
export function initHeaderClock(root: HTMLElement, mobileQuery: MediaQueryList, reducedMotion: boolean) {
  const clock = root.querySelector<HTMLButtonElement>('[data-hc-clock]');
  const display = root.querySelector<HTMLElement>('[data-hc-clk-display]');
  if (!clock || !display) return;

  const timeRow = display.querySelector<HTMLElement>('[data-hc-clk-time]');
  const dayLabel = display.querySelector<HTMLElement>('[data-hc-clk-day]');
  const dateRow = display.querySelector<HTMLElement>('[data-hc-clk-date]');
  if (!timeRow || !dayLabel || !dateRow) return;

  /* segments: a top, b top-right, c bottom-right, d bottom, e bottom-left,
     f top-left, g middle — as chunky rects, one SVG per digit */
  const SEGS: Record<string, string> = {
    a: '<rect x="2" y="0" width="6" height="2"/>',
    b: '<rect x="8" y="2" width="2" height="6"/>',
    c: '<rect x="8" y="10" width="2" height="6"/>',
    d: '<rect x="2" y="16" width="6" height="2"/>',
    e: '<rect x="0" y="10" width="2" height="6"/>',
    f: '<rect x="0" y="2" width="2" height="6"/>',
    g: '<rect x="2" y="8" width="6" height="2"/>'
  };
  const DIGIT_SEGS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abfgcd'];

  const digitSvg = () => {
    let inner = '';
    for (const key of Object.keys(SEGS)) {
      inner += SEGS[key].replace('/>', ` class="hc-seg hc-seg--${key}"/>`);
    }
    return `<svg viewBox="0 0 10 18" shape-rendering="crispEdges" class="hc-clk-digit">${inner}</svg>`;
  };
  const colonSvg = () =>
    '<svg viewBox="0 0 4 18" shape-rendering="crispEdges" class="hc-clk-colon"><rect x="1" y="4" width="2" height="2" class="hc-seg"/><rect x="1" y="12" width="2" height="2" class="hc-seg"/></svg>';

  const dotSvg = () =>
    '<svg viewBox="0 0 4 18" shape-rendering="crispEdges" class="hc-clk-dot"><rect x="1" y="16" width="2" height="2" class="hc-seg"/></svg>';

  timeRow.innerHTML =
    digitSvg() + digitSvg() + colonSvg() + digitSvg() + digitSvg() + colonSvg() + digitSvg() + digitSvg();
  dateRow.innerHTML =
    digitSvg() + digitSvg() + dotSvg() + digitSvg() + digitSvg() + dotSvg() +
    digitSvg() + digitSvg() + digitSvg() + digitSvg();

  const digits = Array.from(timeRow.querySelectorAll<SVGElement>('.hc-clk-digit'));
  const colons = Array.from(timeRow.querySelectorAll<SVGElement>('.hc-clk-colon'));
  const dateDigits = Array.from(dateRow.querySelectorAll<SVGElement>('.hc-clk-digit'));
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  const showDigit = (el: SVGElement, value: number) => {
    const lit = DIGIT_SEGS[value];
    for (const seg of el.querySelectorAll<SVGElement>('.hc-seg')) {
      const key = seg.getAttribute('class')?.match(/hc-seg--(\w)/)?.[1] ?? '';
      seg.classList.toggle('is-lit', lit.includes(key));
    }
  };

  let stopped = false;
  let busy = false;

  const render = () => {
    const now = new Date();
    const parts = [now.getHours(), now.getMinutes(), now.getSeconds()];
    let i = 0;
    for (const value of parts) {
      showDigit(digits[i++], Math.floor(value / 10));
      showDigit(digits[i++], value % 10);
    }
    const blinkOn = now.getSeconds() % 2 === 0;
    for (const colon of colons) colon.classList.toggle('is-lit', blinkOn);

    dayLabel.textContent = DAYS[now.getDay()];
    const day = now.getDate();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const dateValues = [
      Math.floor(day / 10), day % 10,
      Math.floor(month / 10), month % 10,
      Math.floor(year / 1000), Math.floor((year / 100) % 10),
      Math.floor((year / 10) % 10), year % 10
    ];
    dateValues.forEach((value, index) => showDigit(dateDigits[index], value));
    for (const dot of dateRow.querySelectorAll<SVGElement>('.hc-clk-dot .hc-seg')) {
      dot.classList.add('is-lit');
    }
  };

  render();
  window.setInterval(() => {
    // Only refresh the time while the mobile layout and document are visible.
    if (stopped || document.hidden || !mobileQuery.matches) return;
    render();
  }, 250);

  const shake = (strength: number) =>
    new Promise<void>((resolve) => {
      if (reducedMotion) { resolve(); return; }
      const anim = display.animate(
        [
          { transform: 'translate(0, 0)' },
          { transform: `translate(${strength}px, ${-strength * 0.4}px) rotate(${strength * 0.7}deg)` },
          { transform: `translate(${-strength * 0.8}px, ${strength * 0.35}px) rotate(${-strength * 0.5}deg)` },
          { transform: `translate(${strength * 0.5}px, 0)` },
          { transform: 'translate(0, 0)' }
        ],
        { duration: 280 + strength * 40, easing: 'ease-in-out' }
      );
      anim.finished.then(() => resolve(), () => resolve());
    });

  const wait = (ms: number) =>
    new Promise<void>((r) => window.setTimeout(r, reducedMotion ? Math.min(ms, 400) : ms));

  const finalShake = () =>
    new Promise<void>((resolve) => {
      if (reducedMotion) { resolve(); return; }
      const anim = display.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)' },
          { transform: 'translate(5px, -3px) rotate(3deg)' },
          { transform: 'translate(-6px, 3px) rotate(-3.4deg)' },
          { transform: 'translate(6px, -2px) rotate(3.4deg)' },
          { transform: 'translate(-5px, 3px) rotate(-3deg)' },
          { transform: 'translate(3.5px, -1.5px) rotate(2deg)' },
          { transform: 'translate(-1.8px, 0.8px) rotate(-1deg)' },
          { transform: 'translate(0.8px, 0) rotate(0.4deg)' },
          { transform: 'translate(0, 0) rotate(0deg)' }
        ],
        { duration: 700, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' }
      );
      anim.finished.then(() => resolve(), () => resolve());
    });

  clock.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    stopped = true;
    clock.dataset.state = 'stopped';

    await wait(900);
    await shake(1.2);
    await wait(430);
    await shake(2.4);
    await wait(320);
    await finalShake();

    stopped = false;
    render();
    delete clock.dataset.state;
    busy = false;
  });
}
