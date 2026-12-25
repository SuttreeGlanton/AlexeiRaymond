/** The Guests Are Here. The header chooses when to wake the eyes and reports reading progress. */
export function initHeaderEyes(eyes: HTMLElement, reducedMotion: boolean) {
  let awake = false;

  const setState = (state: string) => {
    eyes.dataset.state = state;
  };

  const wake = () => {
    if (awake) return;
    awake = true;

    if (reducedMotion) {
      setState('open');
      return;
    }

    /* Same uneven wake as the full coda: left eye first, then the right. */
    setState('left-narrow');
    window.setTimeout(() => setState('left-open'), 220);
    window.setTimeout(() => setState('right-narrow'), 650);
    window.setTimeout(() => setState('open'), 920);
  };

  const setProgress = (progress: number) => {
    eyes.classList.toggle('is-tired-1', progress >= 0.86);
    eyes.classList.toggle('is-tired-2', progress >= 0.94);
  };

  const canAnimate = () =>
    awake &&
    eyes.dataset.state === 'open' &&
    !eyes.dataset.clickBlink &&
    eyes.getClientRects().length > 0;

  const blink = (hold: number) => {
    if (!canAnimate()) return;
    setState('narrow');
    window.setTimeout(() => setState('closed'), 70);
    window.setTimeout(() => setState('narrow'), 70 + hold);
    window.setTimeout(() => setState('open'), 150 + hold);
  };

  const glance = () => {
    if (!canAnimate()) return;
    const direction = Math.random() < 0.5 ? -4 : 4;
    eyes.style.setProperty('--ge-gaze', String(direction));
    window.setTimeout(() => {
      eyes.style.setProperty('--ge-gaze', '0');
    }, 1500 + Math.random() * 1800);
  };

  if (!reducedMotion) {
    const scheduleBlink = () => {
      window.setTimeout(() => {
        if (!document.hidden) blink(Math.random() < 0.12 ? 700 + Math.random() * 450 : 120);
        scheduleBlink();
      }, 5000 + Math.random() * 6000);
    };

    const scheduleGlance = () => {
      window.setTimeout(() => {
        if (!document.hidden) glance();
        scheduleGlance();
      }, 10000 + Math.random() * 16000);
    };

    scheduleBlink();
    scheduleGlance();
  }

  for (const hit of eyes.querySelectorAll<HTMLButtonElement>('[data-hc-eye-hit]')) {
    hit.addEventListener('click', () => {
      if (!awake || eyes.dataset.state !== 'open' || eyes.dataset.clickBlink) return;

      const side = hit.dataset.hcEyeHit === 'right' ? 'right' : 'left';

      if (reducedMotion) {
        eyes.dataset.clickBlink = `${side}-closed`;
        window.setTimeout(() => delete eyes.dataset.clickBlink, 120);
        return;
      }

      eyes.dataset.clickBlink = `${side}-narrow`;
      window.setTimeout(() => { eyes.dataset.clickBlink = `${side}-closed`; }, 70);
      window.setTimeout(() => { eyes.dataset.clickBlink = `${side}-narrow`; }, 155);
      window.setTimeout(() => { delete eyes.dataset.clickBlink; }, 245);
    });
  }

  return { wake, setProgress };
}
