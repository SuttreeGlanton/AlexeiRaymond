// The tips share the wing's viewBox. Only their free ends move as the page resizes.
const main = document.querySelector<HTMLElement>('.colophon-page .site-main');
const wing = main?.querySelector<SVGSVGElement>('.sprig.right');

if (main && wing) {
  const [upper, second, middle, bottom] = wing.querySelectorAll('path');
  // Length in viewBox units of the fixed stroke from M604 408 to 1038 150 in colophon-wing.svg.
  const secondBase = 514.49;

  const fit = () => {
    const page = main.getBoundingClientRect();
    const box = wing.getBoundingClientRect();
    const scale = box.width / 862;
    if (!scale) return;

    // Keep the strokes clear of the viewport even when the poem fills the screen.
    const edge = (page.right - box.left - 10) / scale + 180;
    const headroom = (box.top - page.top) / scale;
    const topRise = (headroom + 33) * 0.5;
    const secondRise = (headroom + 10) * 0.4;
    const margin = edge - 1043;
    const topRun = Math.min(topRise * 1.36, edge - 904 - Math.min(70, margin * 0.36));
    const secondRun = Math.min(secondRise * 1.57, edge - 1038);

    // Continue the tiny central fork halfway along the upper sweep.
    // The lowest stroke starts farther in and ends just past its neighbour at x=1041.
    const middleRun = Math.min(margin * 0.52, (topRun + secondRun) / 4);
    const bottomRun = 1041 - 869 + middleRun * 0.32;
    const drop = bottomRun * 0.54;

    // Both upper strokes must turn together to keep the inner one clear of its neighbour.
    const tight = topRun < topRise * 0.45;

    // In the narrow margins, ease into a near-vertical line before the first bend.
    const narrow = (dx: number, dy: number, slope: number) =>
      `c${dx * 0.34} ${dx * 0.34*slope} ${dx * 0.42} ${dy * 0.14} ${dx * 0.48} ${dy * 0.25}
       s${dx * 0.29} ${dy * 0.22} ${dx * 0.24} ${dy * 0.36}
       s${dx * 0.26} ${dy * 0.28} ${dx * 0.28} ${dy * 0.39}`;

    // Follow the tangent of each pen stroke, then bend gently at different intervals.
    upper.setAttribute('d', 'M904 173 ' + (tight
      ? narrow(topRun, -topRise, -0.35)
      : `c${topRun * 0.13} ${-topRun * 0.045} ${topRun * 0.24} ${-topRise * 0.31} ${topRun * 0.42} ${-topRise * 0.39}
      s${topRun * 0.23} ${-topRise * 0.30} ${topRun * 0.37} ${-topRise * 0.41}
      s${topRun * 0.17} ${-topRise * 0.13} ${topRun * 0.21} ${-topRise * 0.20}`));
    second.setAttribute('d', 'M1038 150 ' + (tight
      ? narrow(secondRun, -secondRise, -0.71)
      : `c${secondRun * 0.12} ${-secondRun * 0.085} ${secondRun * 0.28} ${-secondRise * 0.20} ${secondRun * 0.39} ${-secondRise * 0.35}
      s${secondRun * 0.23} ${-secondRise * 0.31} ${secondRun * 0.34} ${-secondRise * 0.38}
      s${secondRun * 0.21} ${-secondRise * 0.13} ${secondRun * 0.27} ${-secondRise * 0.27}`));
    middle.setAttribute('d', `M1043 695
      c${middleRun * 0.21} ${-middleRun * 0.093} ${middleRun * 0.32} ${-middleRun * 0.065} ${middleRun * 0.51} ${-middleRun * 0.13}
      s${middleRun * 0.29} ${-middleRun * 0.17} ${middleRun * 0.49} ${-middleRun * 0.19}`);
    bottom.setAttribute('d', `M869 1201
      c${bottomRun * 0.23} ${bottomRun * 0.017} ${bottomRun * 0.32} ${drop * 0.36} ${bottomRun * 0.51} ${drop * 0.49}
      s${bottomRun * 0.32} ${drop * 0.23} ${bottomRun * 0.49} ${drop * 0.51}`);

    // Trim a quarter of the complete strand without changing its bends or the other tips.
    const extension = second.getTotalLength();
    const visible = Math.max(0, extension - (secondBase + extension) * 0.25);
    second.setAttribute('stroke-dasharray', `${visible} ${extension}`);
  };

  const observer = new ResizeObserver(fit);
  observer.observe(main);
  observer.observe(wing);
  observer.observe(wing.parentElement!);
  fit();
}
