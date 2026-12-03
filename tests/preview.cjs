const assert = require('node:assert/strict');
const { chromium, webkit, devices } = require(process.env.OHAI_PLAYWRIGHT || 'playwright');

const routes = (process.env.OHAI_PREVIEW_URLS || 'http://localhost:3000/ http://localhost:3000/oh-ai/')
  .split(/\s+/).map(value => new URL(value));
const useWebKit = process.env.OHAI_ENGINE === 'webkit';
const engines = useWebKit ? webkit : chromium;

async function assertResponse(request, base, file, mime) {
  const response = await request.get(new URL(file, base).href);
  assert.equal(response.status(), 200, file);
  assert.match(response.headers()['content-type'], mime, file);
}

(async () => {
  const browser = await engines.launch(useWebKit ? {} : {
    executablePath: process.env.OHAI_CHROMIUM || undefined, args: ['--no-sandbox'],
  });
  try {
    const { defaultBrowserType, ...device } = devices['iPad (gen 7)'];
    for (const route of routes) {
      const context = await browser.newContext({ ...device, serviceWorkers: 'block' });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(route.href);
      const base = new URL(page.url());
      if (process.env.OHAI_CANONICAL_PATH) assert.equal(base.pathname, process.env.OHAI_CANONICAL_PATH);
      await assertResponse(context.request, base, './styles.css', /^text\/css\b/);
      for (const file of ['app.mjs','fields.mjs','repository.mjs','migration.mjs','validation.mjs','sw.js']) {
        await assertResponse(context.request, base, './' + file, /^(text|application)\/javascript\b/);
      }
      await assertResponse(context.request, base, './schemas/clinical_data_schema_v1.2.json', /^application\/json\b/);
      await page.getByRole('heading', { name: '已保存病例' }).waitFor();
      assert.equal(await page.locator('header').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(23, 43, 64)');
      assert.equal(await page.locator('nav').evaluate(node => getComputedStyle(node).display), 'grid');
      assert.ok(await page.locator('#new').evaluate(node => node.getBoundingClientRect().height >= 48));
      await page.locator('#new').tap();
      await page.locator('[data-fdi="16"]').tap();
      await page.getByRole('button', { name: '开始记录牙位 16' }).tap();
      await page.locator('[data-path="oral_exam.objective_findings"]').fill('合成预览测试');
      const { width, height } = device.viewport;
      await page.setViewportSize({ width: height, height: width });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await page.locator('[data-path="oral_exam.objective_findings"]').inputValue(), '合成预览测试');
      await page.getByRole('button', { name: '保存草稿' }).tap();
      await page.getByText('草稿已保存至本机').waitFor();
      assert.deepEqual(errors, []);
      await context.close();
    }

    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const deny = async route => route.fulfill({ status: 401, contentType: 'text/html', body: '<p>Sign in</p>' });
    await page.route('**/styles.css', deny);
    await page.goto(routes[0].href);
    await page.getByText(/完整样式加载失败/).waitFor();
    assert.equal(await page.locator('header').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(23, 43, 64)');
    await page.getByRole('heading', { name: '已保存病例' }).waitFor();
    await page.route('**/app.mjs', deny);
    await page.reload();
    await page.getByText(/应用脚本加载失败/).waitFor();
    assert.equal(await page.locator('#new').isDisabled(), true);
    await page.unroute('**/app.mjs');
    await page.route('**/clinical_data_schema_v1.2.json', route =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Sign in</p>' }));
    await page.reload();
    await page.getByText(/资源类型异常/).waitFor();
    assert.equal(await page.locator('#new').isDisabled(), true);
    await context.close();
    console.log((useWebKit ? 'WebKit' : 'Chromium') + ': route, MIME, fallback, touch, rotation and draft passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
