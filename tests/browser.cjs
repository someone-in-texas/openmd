const fs = require('fs');
const assert = require('node:assert/strict');
const {fileURLToPath, pathToFileURL} = require('url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const link = (page, name) => page.getByRole('link', {name, exact: true});
const href = (page, name) => link(page, name).evaluate(a => a.href);
const colors = page => page.evaluate(() =>
  ['main p', 'main a', 'main pre', 'main .hljs-keyword'].map(selector => {
    const style = getComputedStyle(document.querySelector(selector));
    return [style.color, style.backgroundColor];
  }));

(async () => {
  const {execFileSync} = require('child_process');
  const path = require('path');
  const output = execFileSync('python3', [path.join(__dirname, 'smoke.py'), '--keep-fixture'], {encoding:'utf8'});
  const fixture = JSON.parse(fs.readFileSync(output.trim().split('\n').pop()));
  const browser = await chromium.launch({headless: true});
  try {
    const errors = [];
    const newPage = async () => {
      const p = await browser.newPage({colorScheme: 'light'});
      p.on('pageerror', e => errors.push(e.message));
      return p;
    };
    const previewURL = pathToFileURL(fixture.preview).href;
    const page = await newPage();
    await page.goto(previewURL);
    await page.waitForSelector('#content h1', {timeout: 20000});
    assert.equal(await page.locator('#content h1').textContent(), 'Working copy');
    assert.match(await page.locator('#git-status').textContent(), /staged changes, unstaged changes, untracked files/);
    assert.equal(await href(page, 'CSV'), pathToFileURL(fixture.csv).href);
    assert.equal(await href(page, 'External'), 'https://example.com/test');
    assert.equal(await href(page, 'Nearby'), pathToFileURL(fixture.other).href);
    const otherReport = new URL(await href(page, 'Other report'));
    assert.equal(fileURLToPath(otherReport), fixture.sameName);
    assert.equal(otherReport.hash, '#results');
    await page.waitForFunction(() => [...document.querySelectorAll('#content img')].every(img => img.complete));
    const images = await page.locator('#content img').evaluateAll(imgs => imgs.map(i => i.currentSrc));
    assert.deepEqual(images.map(url => fileURLToPath(url)), [...Array(4).fill(fixture.image), fixture.pixel]);
    assert.deepEqual(await page.locator('#content img').evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [20,20,20,20,1]);
    for (const name of ['Section', 'Here', 'Raw self']) {
      assert.equal(await href(page, name), previewURL + '#results');
    }
    await link(page, 'Here').click();
    assert(await page.locator('#results').evaluate(el => parseFloat(el.style.scrollMarginTop) > document.querySelector('header').getBoundingClientRect().height));
    assert.equal(page.url(), previewURL + '#results');
    await link(page, 'Malformed').click();
    assert.equal(page.url(), previewURL + '#results');
    await page.locator('#git-version').selectOption({label:'Staged changes'});
    assert.equal(await page.locator('#content h1').textContent(), 'Staged');
    assert.equal(new URL(page.url()).hash, '');
    await page.locator('#git-version').selectOption({label:'Last committed version (HEAD)'});
    assert.equal(await page.locator('#content h1').textContent(), 'Committed');
    assert.equal(await page.locator('#content #results').count(), 1);
    await page.locator('#git-version').selectOption({label:'Branch: feature/docs'});
    assert.equal(await page.locator('#content h1').textContent(), 'Branch version');
    assert.equal(await href(page, 'Nearby'), pathToFileURL(fixture.other).href);
    const tab = await newPage();
    await tab.goto(await href(page, 'Section'));
    assert.equal(new URL(tab.url()).hash, '#results');
    assert.equal(await tab.locator('#content h1').textContent(), 'Branch version');
    assert.equal(await tab.locator('#git-version option:checked').textContent(), 'Branch: feature/docs');
    await tab.reload();
    assert.equal(await tab.locator('#content h1').textContent(), 'Branch version');
    await tab.goto(pathToFileURL(fixture.plain).href);
    assert(await tab.locator('#git-panel').isHidden());
    assert.equal(await tab.locator('#content h1').textContent(), 'Working copy');
    // Browsers may display a local .md file as text or offer a download.
    const opened = Promise.race([
      tab.waitForURL(pathToFileURL(fixture.other).href),
      tab.waitForEvent('download')
    ]);
    await link(tab, 'Nearby').click();
    const file = await opened;
    if (file) assert.deepEqual(fs.readFileSync(await file.path()), fs.readFileSync(fixture.other));
    else assert.match(await tab.locator('body').innerText(), /Linked document/);
    await tab.close();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {value:{writeText: async text => {window.copied = text;}}});
    });
    await page.locator('[data-action="copy-markdown"]').click();
    assert.match(await page.evaluate(() => window.copied), /^# Branch version/);
    await page.getByRole('button', {name: 'Copy code', exact: true}).click();
    assert.equal(await page.evaluate(() => window.copied), 'const answer = 42;\n');
    await page.locator('[data-action="copy-path"]').click();
    assert.equal(await page.evaluate(() => window.copied), fixture.source);
    assert.equal(await page.locator('#git-version option', {hasText:'Branch: missing'}).isDisabled(), true);
    await page.locator('#git-version').selectOption('0');
    assert.equal(await page.locator('#content h1').textContent(), 'Working copy');
    assert.equal(page.url(), previewURL);
    const light = await colors(page);
    const pathColor = () => page.locator('#source-details code').evaluate(el => getComputedStyle(el).color);
    const lightPath = await pathColor();
    await page.locator('[data-mode="dark"]').click();
    assert.equal(await page.locator('body').getAttribute('data-theme'), 'dark');
    assert.equal(await page.locator('.theme-toggle[aria-pressed="true"]').textContent(), 'Dark');
    const dark = await colors(page);
    dark.forEach((pair, i) => assert.notDeepEqual(pair, light[i]));
    assert.notEqual(await pathColor(), lightPath);
    await page.emulateMedia({colorScheme: 'dark'});
    assert.deepEqual(await colors(page), dark);
    await page.locator('[data-mode="light"]').click();
    assert.deepEqual(await colors(page), light);
    assert.equal(await pathColor(), lightPath);
    await page.locator('[data-mode="system"]').click();
    assert.deepEqual(await colors(page), dark);
    await page.emulateMedia({media:'print'});
    assert.deepEqual(await colors(page), light);
    assert(await page.locator('header').isHidden());
    assert(await page.locator('.copy-code').isHidden());
    await page.emulateMedia({media:'screen', colorScheme:'light'});
    await page.waitForFunction(() => document.body.dataset.theme === 'light');
    assert.deepEqual(await colors(page), light);
    await page.setViewportSize({width: 320, height: 720});
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      document.querySelector('header').scrollWidth <= innerWidth));
    await page.getByRole('button', {name:'Collapse'}).click();
    assert.equal(await page.locator('#header-toggle').getAttribute('aria-expanded'), 'false');
    assert(await page.locator('#git-panel').isHidden());
    assert(await page.locator('#controls').isHidden());
    assert(await page.locator('.meta strong').isVisible());
    await page.getByRole('button', {name:'Expand'}).click();
    assert(await page.locator('#git-panel').isVisible());
    await page.setViewportSize({width: 1280, height: 720});
    const downloadPromise = page.waitForEvent('download');
    await page.locator('a', {hasText: 'CSV', exact:true}).click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'results final.csv');
    assert.equal(await download.failure(), null);
    assert.deepEqual(errors, []);
    // With CDN requests blocked, versions still work using escaped plain text.
    const offline = await newPage();
    await offline.route('https://cdn.jsdelivr.net/**', route => route.abort());
    await offline.goto(pathToFileURL(fixture.preview).href);
    assert.match(await offline.locator('.fallback-markdown').textContent(), /^# Working copy/);
    await offline.locator('#git-version').selectOption({label:'Last committed version (HEAD)'});
    assert.match(await offline.locator('.fallback-markdown').textContent(), /^# Committed/);
    assert.match(await offline.locator('.fallback-markdown').textContent(), /__FILE_JSON__ and <\/script>/);
    assert.match(await offline.locator('.fallback-markdown').textContent(), /<!--.*<script>/);
    assert.equal(await offline.locator('.fallback-markdown script').count(), 0);
    assert.deepEqual(errors, []);

    // Regression: switching versions must not restore a stale bottom anchor
    // or let browser scroll anchoring move the view to the footer.
    for (const currentPage of [page, offline]) {
      await currentPage.evaluate(() => {
        SOURCE.snapshots.forEach((text, i) => {
          SOURCE.snapshots[i] = '# Version ' + i + '\n' +
            'Paragraph of long content.\n\n'.repeat(i === 0 ? 200 : 100) + '\n## Bottom';
        });
      });
      await currentPage.locator('#git-version').selectOption('0');
      await currentPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      for (const hash of ['', '#bottom']) {
        await currentPage.evaluate(hash => {
          history.replaceState(null, '', location.pathname + hash);
          window.scrollTo(0, document.documentElement.scrollHeight * .6);
        }, hash);
        assert(await currentPage.evaluate(() => scrollY > 500));
        await currentPage.locator('#git-version').selectOption('1');
        await currentPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await currentPage.waitForFunction(() => scrollY === 0);
        assert.equal(await currentPage.evaluate(() => location.hash), '');
        await currentPage.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await currentPage.locator('#git-version').selectOption('0');
        await currentPage.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await currentPage.waitForFunction(() => scrollY === 0);
      }
    }
    // Native fragment navigation must not override a heading named after the main container.
    await page.goto(pathToFileURL(fixture.headings).href + '#content');
    const reachedHeading = i => page.waitForFunction(i => {
      const target = document.querySelectorAll('main h2')[i];
      const offset = document.querySelector('header').getBoundingClientRect().bottom + 16;
      return Math.abs(target.getBoundingClientRect().top - offset) < 2;
    }, i, {timeout: 4000});
    await reachedHeading(0);
    const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(el => el.id));
    assert.equal(new Set(ids).size, ids.length);
    const targets = ['Contents', 'Status', 'Accent', 'Japan', 'Underscore', null, 'Repeat', 'Numbered'];
    for (const [i, name] of targets.entries()) {
      if (!name) continue;
      await link(page, name).click();
      await reachedHeading(i);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: local documents, downloads and images, Unicode anchors, Git views and links, copy actions, themes, print, narrow layouts, offline fallback, scroll reset');
  } finally { await browser.close(); fs.rmSync(fixture.root, {recursive:true, force:true}); }
})().catch(e => { console.error(e); process.exitCode=1; });
