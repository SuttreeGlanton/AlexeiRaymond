// Exercise the actual production output with the runner's existing Chrome.
import assert from 'node:assert/strict';
import { preview } from 'astro';
import { chromium } from 'playwright-core';

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
const started = performance.now();
const server = await preview({ logLevel: 'error', server: { host: '127.0.0.1' } });
const origin = 'http://127.0.0.1:' + server.port;
let browser;
try {
  const executablePath = process.env.CHROME_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
  const context = await browser.newContext({ baseURL: origin, viewport: desktop });
  // No analytics, remote publications or CDN requests during the checks.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  const errors = [];
  page.on('pageerror', error => errors.push(page.url() + ' ' + error.message));
  const open = async (path, size = desktop) => {
    console.log('Checking', path, size.width);
    await page.setViewportSize(size);
    const response = await page.goto(path);
    assert.equal(response.status(), 200, path);
    await page.evaluate(() => document.fonts.ready.then(() => true));
  };

  const spriteRequests = [];
  page.on('request', request => {
    if (!request.url().startsWith(origin + '/')) return;
    const path = decodeURI(new URL(request.url()).pathname);
    if (path.includes('/Objects of Love.') || path.includes('/portrait-clock.')) spriteRequests.push(path);
  });
  await open('/?hero=day');
  await page.locator('[data-color-reveal]').hover();
  await page.locator('.hero.is-color-reveal-active').waitFor();
  const tiles = page.locator('[data-home-cycle-fan] > .tile');
  const order = () => tiles.evaluateAll(items => items.map(tile => tile.dataset.cycleId));
  const before = await order();
  await page.locator('.home-cycle-shuffle').click();
  const after = await order();
  assert.ok(before.length > 1 && before.every((id, i) => after[i] !== id), 'fan did not shuffle');

  await open('/?hero=night', phone);
  const strip = page.locator('[data-home-cycle-focus]');
  await strip.scrollIntoViewIfNeeded();
  await strip.locator('.is-mobile-focus:not([aria-hidden])').waitFor();
  assert.equal(await tiles.count(), before.length * 3);
  assert.equal(await strip.locator('.tile[aria-hidden="true"][tabindex="-1"]').count(), before.length * 2);

  assert.deepEqual(spriteRequests, [], 'homepage loaded About assets');
  // Pin the opening roll for each of the two intro branches. Restore normal
  // randomness as soon as the first sprite is inserted.
  await page.addInitScript(() => {
    const intro = new URLSearchParams(location.search).get('check-intro');
    if (!intro) return;
    const random = Math.random;
    Math.random = () => intro === 'alpha' ? 0.1 : 0.5;
    const observer = new MutationObserver(() => {
      if (!document.querySelector('.portrait-critters .bio-sprite')) return;
      Math.random = random;
      observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await open('/about/?check-intro=rabbit');
  const rabbit = page.locator('.portrait-critters .bio-sprite[aria-label="Toss Rabbit"]');
  await rabbit.waitFor({ state: 'visible' });
  assert.ok(await rabbit.evaluate(node => getComputedStyle(node, '::before').backgroundImage.includes('data:image/png')),
    'the opening rabbit should use its embedded coat');
  assert.equal(spriteRequests.some(path => path.includes('/Objects of Love.')), false, 'intro fetched the sprite sheet');
  await page.locator('[data-heartbeat-location].bio-sprite-word').first().click();
  await page.locator('.portrait-critters .bio-sprite').nth(1).waitFor({ state: 'attached' });
  assert.ok(spriteRequests.some(path => path.includes('/Objects of Love.')), 'missing sprite sheet on first word');
  const passage = page.locator('.commonplace-current');
  const previous = await passage.textContent();
  await page.locator('.commonplace-turn').dispatchEvent('click');
  await page.waitForFunction(text => document.querySelector('.commonplace-current').textContent !== text, previous);

  // Use genuine touch input, rather than a viewport resize on the mouse context.
  const touchContext = await browser.newContext({ baseURL: origin, viewport: phone,
    isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  try {
    await touchContext.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    const touchPage = await touchContext.newPage();
    await touchPage.goto('/about/');
    await touchPage.locator('#commonplace[data-browsable]').waitFor();
    await touchPage.evaluate(() => document.fonts.ready.then(() => true));
    const client = await touchContext.newCDPSession(touchPage);
    const current = touchPage.locator('.commonplace-current');
    async function swipe(selector, dx, dy, shouldTurn, gutter = false) {
      await touchPage.locator('#commonplace').evaluate(node =>
        node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const box = await touchPage.locator(selector).boundingBox();
      assert.ok(box, selector);
      const x = gutter ? phone.width - 8 : box.x + box.width * 0.5;
      const y = box.y + Math.min(box.height / 2, 20);
      const text = await current.textContent();
      const scroll = await touchPage.evaluate(() => scrollY);
      const start = { x, y, id: 1, radiusX: 6, radiusY: 6 };
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      for (let i = 1; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove',
          touchPoints: [{ ...start, x: x + dx * i / 8, y: y + dy * i / 8 }] });
      }
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touchPage.waitForTimeout(150);
      assert.equal(await current.textContent() !== text, shouldTurn, selector + ' swipe');
      if (Math.abs(dy) > Math.abs(dx)) assert.ok(await touchPage.evaluate(() => scrollY) > scroll,
        'vertical scroll must still work');
    }
    const text = '.commonplace-current blockquote';
    await swipe(text, -35, 0, true);
    await swipe(text, -70, 50, true);
    await swipe(text, -22, 0, false);
    await swipe(text, -5, -100, false);
    await swipe('.commonplace-heading', -90, 0, true);
    await swipe(text, -90, 0, true, true);
    await swipe(text, 90, 0, true);
    const heart = touchPage.locator('.commonplace-expand');
    for (let i = 0; i < await touchPage.locator('#commonplace template').count() && !(await heart.isVisible()); i++) {
      await swipe(text, -90, 0, true);
    }
    // Use the same touch session as the swipes, allow scrolling and the
    // browser's synthesized click to settle, then wait for the real state.
    async function tapHeart(expanded) {
      await heart.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await touchPage.waitForTimeout(350);
      const box = await heart.boundingBox();
      assert.ok(box, 'visible heart');
      const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1, radiusX: 6, radiusY: 6 };
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await touchPage.waitForTimeout(80);
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await touchPage.locator(`.commonplace-expand[aria-expanded="${expanded}"]`).waitFor({ state: 'visible' });
    }
    await tapHeart(true);
    await tapHeart(false);
    await swipe('.commonplace-expand', -80, 0, true);
    assert.ok(!(await heart.isVisible()) || await heart.getAttribute('aria-expanded') === 'false',
      'a heart swipe must not expand the next passage');
  } finally {
    await touchContext.close();
  }

  // A folded passage and the corner must hold their current animation phases,
  // not disappear or restart. Spawn the watch through the real biography binding.
  const fold = page.locator('.commonplace-expand');
  const passageCount = await page.locator('#commonplace template').count();
  for (let i = 0; i < passageCount && !(await fold.isVisible()); i++) {
    await page.locator('.commonplace-turn').dispatchEvent('click');
  }
  await fold.waitFor({ state: 'visible' });
  // The portrait simulation suspends when scrolled away from the photo.
  await page.locator('.about-visual').scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    const name = document.querySelector('[data-inspiration-name]');
    name.textContent = 'William Faulkner';
    name.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  const faulkner = page.locator('.bio-sprite[aria-label="Toss William Faulkner"]');
  await faulkner.waitFor({ state: 'attached' });
  await faulkner.dispatchEvent('dblclick');
  const watch = page.locator('.time-watch:not(.morphing)');
  await watch.waitFor({ state: 'attached' });
  assert.equal(await watch.getAttribute('title'), null, 'watch must have no hover hint');
  await watch.dispatchEvent('dblclick');
  await page.locator('body.about-time-frozen').waitFor();
  await page.waitForFunction(() => {
    const paths = document.querySelectorAll('.commonplace-expand .heart-beats path');
    return paths.length && [...paths, document.querySelector('.commonplace-curl')]
      .every(node => node.getAnimations().length && node.getAnimations().every(a => a.playState === 'paused' && !a.pending));
  });
  const phases = () => page.evaluate(() =>
    [...document.querySelectorAll('.commonplace-curl, .commonplace-expand .heart-beats path')]
      .flatMap(node => node.getAnimations().map(a => a.currentTime)));
  assert.equal(await fold.locator('svg').evaluate(node => getComputedStyle(node).filter), 'grayscale(1)');
  const held = await phases();
  const text = await passage.textContent();
  await page.locator('.commonplace-turn').dispatchEvent('click');
  await fold.dispatchEvent('click');
  await page.waitForTimeout(350);
  assert.deepEqual(await phases(), held, 'Commonplace animations advanced during time stop');
  assert.equal(await passage.textContent(), text, 'passage changed during time stop');
  assert.equal(await fold.getAttribute('aria-expanded'), 'false');
  assert.equal(await watch.getAttribute('title'), null, 'watch gained a frozen hover hint');
  await watch.dispatchEvent('dblclick');
  await page.locator('body.about-time-frozen').waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.querySelector('.commonplace-curl').getAnimations()[0].playState === 'running');
  assert.equal(await fold.locator('svg').evaluate(node => getComputedStyle(node).filter), 'none');
  await page.waitForTimeout(200);
  assert.notDeepEqual(await phases(), held, 'Commonplace animations did not resume');
  assert.equal(await watch.getAttribute('title'), null);


  for (const size of [desktop, phone]) {
    await open('/about/?check-intro=alpha', size);
    // The mobile portrait may start below the fold.
    await page.locator('.about-visual').scrollIntoViewIfNeeded();
    const alpha = page.locator('.portrait-critters .bio-sprite[aria-label="Toss Alpha"]');
    await alpha.waitFor({ state: 'visible' });
    assert.equal(await rabbit.count(), 0);
    assert.ok(await alpha.evaluate(node => decodeURI(getComputedStyle(node, '::before').backgroundImage).includes('Objects of Love')),
      'Alpha must have a decoded atlas tile');
    await page.waitForTimeout(1000);
    const pose = await alpha.evaluate(node => node.style.transform);
    await page.waitForTimeout(250);
    assert.equal(await alpha.evaluate(node => node.style.transform), pose, 'Alpha should remain seated');
    await page.evaluate(() => {
      const word = document.querySelector('[data-heartbeat-love]');
      word.textContent = 'dogs';
      word.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await page.locator('.portrait-critters .bio-sprite').nth(1).waitFor({ state: 'attached' });
    assert.equal(await alpha.count(), 1, 'dogs cannot duplicate the opening Alpha');
  }

  // The same existing melt must run whether the cage or the sun arrives first,
  // and in reduced motion the spirit must be freed without animation.
  async function summonAuthor(name) {
    await page.evaluate(name => {
      const word = document.querySelector('[data-inspiration-name]');
      word.textContent = name;
      word.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }, name);
    const author = page.locator(`.bio-sprite[aria-label="Toss ${name}"]`);
    await author.waitFor({ state: 'attached' });
    await author.dispatchEvent('dblclick');
  }
  for (const motion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion: motion });
    for (const order of [['J. R. R. Tolkien', 'Max Weber'], ['Max Weber', 'J. R. R. Tolkien']]) {
      await open('/about/');
      await page.locator('.about-visual').scrollIntoViewIfNeeded();
      await summonAuthor(order[0]);
      await page.locator('.bio-sprite[aria-label="Toss ' +
        (order[0] === 'Max Weber' ? 'Iron cage' : 'Sun') + '"]:not(.morphing)').waitFor({ state: 'attached' });
      assert.equal(await page.locator('.bio-sprite[aria-label="Toss Freed spirit"]').count(), 0);
      await summonAuthor(order[1]);
      if (motion === 'no-preference') {
        await page.locator('canvas.shed-iron[width="138"]').first().waitFor({ state: 'attached' });
      }
      await page.locator('.bio-sprite[aria-label="Toss Freed spirit"]').waitFor({ state: 'attached' });
      assert.equal(await page.locator('.bio-sprite[aria-label="Toss Iron cage"]').count(), 0);
      assert.equal(await page.locator('.bio-sprite[aria-label="Toss Sun"]').count(), 1);
    }
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  await open('/selected/');
  const clips = page.locator('[data-reading-kind="excerpt"][data-reading-ready]');
  for (const index of [0, 1]) {
    const clip = clips.nth(index);
    await page.locator('[data-piece-card]').filter({ has: page.locator('[data-reading-kind="excerpt"]') }).nth(index).hover();
    await clip.locator('[data-reading-toggle]').click();
    await clip.locator('[aria-pressed="true"]').waitFor();
  }
  assert.equal(await clips.first().getAttribute('data-state'), 'paused');

  await open('/chronology/', phone);
  await page.locator('[data-sort-order="oldest"]').click();
  await page.locator('[data-sort-order="oldest"][aria-pressed="true"]').waitFor();
  const banner = await page.locator('.chronology-hero').boundingBox();
  assert.ok(Math.abs(banner.x) < 1 && Math.abs(banner.width - phone.width) < 1, 'banner width');
  assert.equal(await page.locator('.chronology-with-visual').evaluate(el => getComputedStyle(el).overflowX),
    'visible', 'Chronology clips the banner at the text margins');

  await open('/accounts/mothhead/');
  await page.locator('button.mh-word:not(.mh-roost)').first().click();
  await page.locator('.mh-moth-fly').first().waitFor({ state: 'attached' });

  await open('/accounts/the-mourning-hounds/');
  const words = page.locator('.hounds-word');
  assert.equal(await words.count(), 2);
  await words.first().hover();
  assert.equal(await words.first().evaluate(el => getComputedStyle(el).textShadow), 'none');
  assert.equal(await page.locator('.hounds-word-toggle[hidden]').count(), 2);
  await words.last().scrollIntoViewIfNeeded();
  await page.locator('.mh-return:visible:enabled').waitFor();

  await open('/accounts/the-guests-are-here/', { width: 844, height: 390 });
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.locator('.header-coda-on').waitFor();
  await page.setViewportSize(phone);
  await page.locator('[data-hc-eyes][data-state="open"]').waitFor();

  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
  });
  await open('/accounts/the-trail/');
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.locator('[data-tt-pill].is-laid').first().waitFor();
  assert.deepEqual(errors, []);
  console.log('Browser checks passed in ' + ((performance.now() - started) / 1000).toFixed(1) + ' s.');
} finally {
  await browser?.close();
  await server.stop();
}
