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
  let rewind: AudioBufferSourceNode | undefined;

  // One preload for six one-second impacts followed by the rewind.
  async function prepareSounds(url: string) {
    const response = await fetch(url);
    if (!response.ok) return;
    const decoder = new OfflineAudioContext(1, 1, 48000);
    sounds = await decoder.decodeAudioData(await response.arrayBuffer());
  }

  function playSound(offset: number, duration: number) {
    if (!sounds) return;
    // A new hit or reset cuts off any rewind still playing.
    rewind?.stop();
    rewind = undefined;
    context ??= new AudioContext({ latencyHint: 'interactive' });
    if (context.state !== 'running') void context.resume().catch(() => {});
    const source = context.createBufferSource();
    source.buffer = sounds;
    source.connect(context.destination);
    // Some decoders retain MP3 encoder padding before the track.
    const padding = Math.max(0, sounds.duration - (stages + rewindSeconds));
    source.start(0, padding + offset, duration);
    return source;
  }

  // Reveal the car with sound ready. A slow or blocked request must never
  // make the visual interaction unavailable indefinitely.
  // Wait for the cover column to come into view on short screens. An
  // in-place repair resumes the engine without replaying the entrance.
  let arrival: Animation | undefined;
  const park = () => {
    arrival?.cancel();
    arrival = undefined;
    car.dataset.idling = '';
  };
  const reveal = () => {
    // Firefox can restore an enabled button on reload. Mark readiness
    // for this document independently of the restored form state.
    car.dataset.ready = '';
    car.disabled = false;
    if (!desktop.matches || reducedMotion.matches || damage) {
      park();
      return;
    }
    const distance = window.innerWidth - car.getBoundingClientRect().left;
    arrival = car.animate([
      { translate: distance + 'px 0', opacity: 0 },
      { opacity: 1, offset: 0.6 },
      { translate: '0px 0', opacity: 1 },
    ], { duration: 3600, easing: 'cubic-bezier(.3,.3,.5,1)' });
    arrival.onfinish = park;
  };
  const ready = () => {
    if (!desktop.matches || !('IntersectionObserver' in window)) {
      reveal();
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      // Avoid playing the entrance below the fold on a short viewport.
      if (entry.intersectionRatio < 0.6) return;
      observer.disconnect();
      reveal();
    }, { threshold: 0.6 });
    observer.observe(car);
  };
  desktop.addEventListener('change', park);
  reducedMotion.addEventListener('change', () => {
    rattle?.cancel();
    park();
  });
  void Promise.race([
    prepareSounds(car.dataset.impacts!).catch(() => {}),
    new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
  ]).then(ready);

  reset?.addEventListener('click', () => {
    if (!damage) return;
    reset.disabled = true;
    rattle?.cancel();
    park();
    damage = sound = 0;
    car.style.removeProperty('--frame-offset');
    car.removeAttribute('data-damaged');
    car.setAttribute('aria-label', 'Hit the blue car');
    rewind = playSound(stages, rewindSeconds);
  });

  car.addEventListener('click', () => {
    if (!damage) {
      car.dataset.damaged = '';
      if (reset) reset.disabled = false;
      park();
    }
    damage = Math.min(damage + 1, stages);
    car.style.setProperty('--frame-offset', `-${damage * 100}%`);
    car.setAttribute('aria-label', `Hit the blue car. Damage ${damage} of ${stages}.`);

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
