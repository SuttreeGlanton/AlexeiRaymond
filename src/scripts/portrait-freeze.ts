// Pause only animations belonging to this sprite layer. In particular the
// short WAAPI bursts/fades (beams, scarf reunions, morph scaling) do not share
// the physics clock, so retain their own playheads as well.
export function createSpriteFreeze(layer: HTMLElement) {
  const paused = new Set<Animation>();

  return {
    pause() {
      for (const animation of layer.getAnimations({ subtree: true })) {
        if (animation.playState !== 'running' && !animation.pending) continue;
        animation.pause();
        paused.add(animation);
      }
      layer.classList.add('time-frozen');
    },
    resume() {
      layer.classList.remove('time-frozen');
      for (const animation of paused) {
        if (animation.playState === 'paused') animation.play();
      }
      paused.clear();
    }
  };
}
