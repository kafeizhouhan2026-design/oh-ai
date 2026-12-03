const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium, webkit } = require(process.env.OHAI_PLAYWRIGHT || 'playwright');
(async () => {
  const browser = process.env.OHAI_ENGINE === 'webkit' ? await webkit.launch() :
    await chromium.launch({ executablePath: process.env.OHAI_CHROMIUM, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const button = name => page.getByRole('button', { name, exact: true });
    const field = path => page.locator('[data-path="' + path + '"]');
    const heading = page.getByRole('heading', { name: '已保存病例' });
    const focusList = () => page.waitForFunction(() =>
      document.activeElement?.textContent === '已保存病例' &&
      document.querySelector('#list')?.getAttribute('aria-current') === 'page' && scrollY < 5);
    await page.goto(process.env.OHAI_TEST_URL || 'http://localhost:3000/');
    await heading.waitFor();
    await button('新建病例').tap();
    const id = await field('case_no').inputValue();
    await field('oral_exam.objective_findings').fill('A08.1 虚构检查');
    await button('保存草稿').tap();
    await page.getByText('草稿已保存至本机').waitFor();
    await button('返回病例列表').tap();
    await focusList();
    await button('继续草稿 ' + id).tap();
    assert.equal(await field('oral_exam.objective_findings').inputValue(), 'A08.1 虚构检查');

    // A failed drafts read after the case transaction must keep the editor and saved identity.
    await page.evaluate(() => {
      const getAll = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (...args) {
        if (this.name === 'drafts' && window.failDraftRead) throw new Error('模拟列表读取失败');
        return getAll.apply(this, args);
      };
      window.failDraftRead = true;
    });
    await button('保存模拟病例').tap();
    await page.getByText(/已保存 .*但病例列表读取失败/).waitFor();
    await page.getByText('病例状态 · SAVED', { exact: true }).waitFor();
    const download = page.waitForEvent('download');
    await button('导出 JSON').tap();
    assert.equal(JSON.parse(fs.readFileSync(await (await download).path())).case_no, id);
    await page.evaluate(() => { window.failDraftRead = false; });
    await button('病例列表').tap();
    await focusList();
    await page.getByLabel('按病例编号查找').fill(id);
    await button('打开病例').tap();
    await field('oral_exam.objective_findings').fill('再次保存的虚构检查');
    await button('保存模拟病例').tap();
    await focusList();
    await button('编辑 ' + id).tap();
    assert.equal(await field('oral_exam.objective_findings').inputValue(), '再次保存的虚构检查');
    await page.setViewportSize({ width: 1180, height: 820 });
    await button('返回病例列表').tap();
    await focusList();
    console.log('Touch navigation, search, draft restore, read failure recovery, re-save and JSON export passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
