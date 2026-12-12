const car = document.querySelector<HTMLButtonElement>('[data-militia-car]');

if (car) {
  const reset = document.querySelector<HTMLButtonElement>('[data-militia-reset]');
  const desktop = window.matchMedia('(min-width: 861px)');
  const stages = 6;
  const rewindSeconds = 2;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let damage = 0;
  let sound = 0;
  let rattle: Animation | undefined;
  let context: AudioContext | undefined;
  let sounds: AudioBuffer | undefined;

  // One preload for six one-second impacts followed by the rewind.
  async function prepareSounds(url: string) {
    const response = await fetch(url);
    if (!response.ok) return;
    const decoder = new OfflineAudioContext(1, 1, 48000);
    sounds = await decoder.decodeAudioData(await response.arrayBuffer());
  }

  function playSound(offset: number, duration: number) {
    if (!sounds) return;
    context ??= new AudioContext({ latencyHint: 'interactive' });
    if (context.state !== 'running') void context.resume().catch(() => {});
    const source = context.createBufferSource();
    source.buffer = sounds;
    source.connect(context.destination);
    // Some decoders retain MP3 encoder padding before the track.
    const padding = Math.max(0, sounds.duration - (stages + rewindSeconds));
    source.start(0, padding + offset, duration);
  }

  // Preload immediately, independently of how quickly the reader scrolls.
  const audioReady = Promise.race([
    prepareSounds(car.dataset.impacts!).catch(() => {}),
    new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
  ]);

  let arrival: Animation | undefined;
  const park = () => {
    arrival?.cancel();
    arrival = undefined;
    car.dataset.idling = '';
  };
  const reveal = () => {
    // Firefox can restore an enabled button on reload. Mark readiness
    // for this document independently of the restored form state.
    car.removeAttribute('data-idling');
    car.dataset.ready = '';
    car.disabled = false;
    if (reducedMotion.matches || damage) {
      park();
      return;
    }
    const box = car.getBoundingClientRect();
    const distance = desktop.matches ? window.innerWidth - box.left : -box.right;
    arrival = car.animate([
      { translate: distance + 'px 0', opacity: desktop.matches ? 0 : 1 },
      { opacity: 1, offset: 0.6 },
      { translate: '0px 0', opacity: 1 },
    ], { duration: desktop.matches ? 3600 : 2200, easing: 'cubic-bezier(.3,.3,.5,1)', fill: 'both' });
    arrival.onfinish = park;
  };

  // A fast scroll or restored position can skip the sentence entirely.
  // Check whether it has reached OR passed the reading line, once per frame
  // until the first crossing. Keep the same car on subsequent backtracking.
  const cue = document.querySelector<HTMLElement>('[data-militia-arrival]');
  const waiting = new AbortController();
  let pending = false;
  const checkDepth = () => {
    pending = false;
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    if (!atEnd && cue && cue.getBoundingClientRect().top > window.innerHeight * 0.75) return;
    waiting.abort();
    void audioReady.then(reveal);
  };
  const scheduleCheck = () => {
    if (pending || waiting.signal.aborted) return;
    pending = true;
    requestAnimationFrame(checkDepth);
  };
  for (const event of ['scroll', 'resize', 'pageshow']) {
    window.addEventListener(event, scheduleCheck, { passive: true, signal: waiting.signal });
  }
  document.fonts.ready.then(scheduleCheck);
  scheduleCheck();

  // One iteration is one trip across the mobile header. Turn the artwork
  // while the button holds its position, then travel back on the same path.
  car.addEventListener('animationiteration', (event) => {
    if (!desktop.matches && event.animationName.startsWith('militia-roll')) {
      car.toggleAttribute('data-left');
    }
  });
  desktop.addEventListener('change', () => {
    car.removeAttribute('data-left');
    park();
  });
  reducedMotion.addEventListener('change', () => {
    car.removeAttribute('data-left');
    rattle?.cancel();
    park();
  });

  const showDamage = (stage: number) => {
    damage = stage;
    if (stage) {
      car.style.setProperty('--frame-offset', `-${stage * 100}%`);
      car.setAttribute('aria-label', `Hit the blue car. Damage ${stage} of ${stages}.`);
    } else {
      car.style.removeProperty('--frame-offset');
      car.removeAttribute('data-damaged');
      car.setAttribute('aria-label', 'Hit the blue car');
    }
  };

  reset?.addEventListener('click', () => {
    if (!damage || car.disabled) return;
    reset.disabled = true;
    car.disabled = true;
    rattle?.cancel();
    sound = 0;

    // Space only the frames already reached across the full rewind.
    // Use absolute deadlines so a slow frame cannot delay every later step.
    const from = damage;
    const duration = rewindSeconds * 1000;
    const started = performance.now();
    const step = () => {
      const elapsed = performance.now() - started;
      const remaining = Math.max(0, from - Math.floor(elapsed * from / duration));
      if (remaining !== damage) showDamage(remaining);
      if (!remaining) {
        car.disabled = false;
        arrival?.play();
        return;
      }
      const next = (from - remaining + 1) * duration / from;
      window.setTimeout(step, Math.ceil(next - elapsed));
    };

    // The visual rewind also works if playback is blocked.
    step();
    playSound(stages, rewindSeconds);
  });

  car.addEventListener('click', () => {
    if (car.disabled) return;
    if (!damage) {
      car.dataset.damaged = '';
      if (reset) reset.disabled = false;
      // A hit during the mobile entrance must not snap to the parked position.
      if (arrival && !desktop.matches) arrival.pause();
      else park();
    }
    showDamage(Math.min(damage + 1, stages));

    rattle?.cancel();
    if (!reducedMotion.matches) {
      rattle = car.animate([
        { transform: 'translate(3px, 1px) rotate(1deg)' },
        { transform: 'translate(-3px, -2px) rotate(-1deg)' },
        { transform: 'translate(2px, 1px) rotate(0.5deg)' },
        { transform: 'translate(-1px, 0)' },
        { transform: 'none' },
      ], { duration: 175, easing: 'ease-out' });
    }

    // Further hits still sound and shake the car without repairing it.
    playSound(sound, 1);
    sound = (sound + 1) % stages;
  });
}
