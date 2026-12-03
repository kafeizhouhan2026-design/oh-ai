const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { chromium, webkit } = require(process.env.OHAI_PLAYWRIGHT || 'playwright');
const useWebKit = process.env.OHAI_ENGINE === 'webkit';

const root = path.join(__dirname, '..');
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const digest = value => 'sha256-' + createHash('sha256').update(value).digest('base64');
const nextHTML = html.replace('V0.2.2</span>', 'V0.2 test release</span>');
const nextWorker = worker.replace(digest(html), digest(nextHTML))
  .replace(/const RELEASE = '[^']+';/, "const RELEASE = 'test-release-next';");
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };

(async () => {
  let revision = { worker, html };
  let originAvailable = true;
  const server = http.createServer((request, response) => {
    if (!originAvailable) {
      request.socket.destroy();
      return;
    }
    const url = new URL(request.url, 'http://localhost');
    const asset = url.pathname.slice('/oh-ai/'.length) || 'index.html';
    const name = path.resolve(root, asset);
    if (!url.pathname.startsWith('/oh-ai/') || !name.startsWith(root + path.sep) ||
        !types[path.extname(asset)] || !fs.existsSync(name)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Cache-Control': 'no-store', 'Content-Type': types[path.extname(asset)] });
    response.end(asset === 'sw.js' ? revision.worker :
      asset === 'index.html' ? revision.html : fs.readFileSync(name));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = useWebKit ? await webkit.launch() : await chromium.launch({
      executablePath: process.env.OHAI_CHROMIUM || undefined, args: ['--no-sandbox'],
    });
    const context = await browser.newContext();
    const url = `http://127.0.0.1:${server.address().port}/oh-ai/`;
    let page = await context.newPage();
    // Prepare a V0.2 schema-v1 database before the patched app has a chance to open it.
    await page.route(url, route => route.fulfill({ body: '<html></html>', contentType: 'text/html' }));
    await page.goto(url);
    await page.evaluate(async sample => {
      const request = indexedDB.open('ohai-v02', 1);
      request.onupgradeneeded = () => {
        const cases = request.result.createObjectStore('cases', { keyPath: 'case_no' });
        cases.createIndex('encounter_id', 'encounter_id', { unique: true });
        cases.createIndex('legacy_id', 'legacy_v0_1.id', { unique: true });
        cases.add(sample);
      };
      await new Promise((resolve, reject) => {
        request.onsuccess = () => { request.result.close(); resolve(); };
        request.onerror = () => reject(request.error);
      });
      localStorage.setItem('ohai-demo-v1', '[]');
    }, require('../fixtures/mock_cases_v1.2.json').cases[0]);
    await page.unroute(url);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.getByRole('button', { name: '编辑 OHAI-20261201-001' }).waitFor();
    const previous = await page.evaluate(async () => {
      for (const key of ['unrelated-test', 'ohai-demo-v1', 'ohai-pwa-scope:other:test']) await caches.open(key);
      const predecessor = await caches.open('ohai-pwa-v02-1');
      await predecessor.put('./index.html', new Response('old predecessor'));
      return (await caches.keys()).find(key => key.startsWith('ohai-pwa-scope:') && !key.includes(':other:'));
    });
    assert.ok(previous);
    await page.getByRole('button', { name: '新建病例' }).click();
    await page.getByRole('button', { name: '添加医生病因假设' }).click();
    await page.getByRole('button', { name: '保存草稿' }).click();
    await page.getByText('草稿已保存至本机').waitFor();

    revision = { worker: nextWorker, html };
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      const failedInstall = new Promise(resolve => registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'redundant') resolve();
        });
      }, { once: true }));
      await registration.update();
      return failedInstall;
    });
    assert.equal(await page.locator('#update-status').isVisible(), false);
    assert.equal(await page.locator('h1 span').textContent(), 'V0.2.2');

    revision = { worker: nextWorker + '\n// retry of staged release\n', html: nextHTML };
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await page.getByText(/新版已缓存/).waitFor();
    assert.equal(await page.locator('h1 span').textContent(), 'V0.2.2');
    const asset = await page.evaluate(() => fetch('./index.html').then(response => response.text()));
    assert.equal(asset.includes('test release'), false);
    await page.close();
    page = await context.newPage();
    await page.goto(url);
    await page.getByText('V0.2 test release', { exact: true }).waitFor();
    await page.getByRole('button', { name: '编辑 OHAI-20261201-001' }).waitFor();
    await page.getByRole('button', { name: /^继续草稿 / }).waitFor();
    await page.waitForFunction(async previous => {
      const keys = await caches.keys();
      return !keys.includes(previous) && !keys.includes('ohai-pwa-v02-1');
    }, previous);
    const state = await page.evaluate(async () => ({ keys: await caches.keys(), legacy: localStorage.getItem('ohai-demo-v1') }));
    assert.equal(state.legacy, '[]');
    assert.ok(['unrelated-test', 'ohai-demo-v1', 'ohai-pwa-scope:other:test'].every(key => state.keys.includes(key)));
    originAvailable = false;
    await page.reload();
    await page.getByText('V0.2 test release', { exact: true }).waitFor();
    await page.getByRole('button', { name: '编辑 OHAI-20261201-001' }).waitFor();
    console.log('PWA: mixed install rejected, waiting notice, atomic activation, scoped cleanup, cases/drafts preserved and offline reload passed');
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
