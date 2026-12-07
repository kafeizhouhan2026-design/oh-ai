const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.OHAI_PLAYWRIGHT || 'playwright');
const samples = require('../v03/fixtures/cases.json');
const url = process.env.OHAI_TEST_URL || 'http://localhost:3000/v03/';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.OHAI_CHROMIUM, args:['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport:{width:1180,height:820},hasTouch:true,isMobile:true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button',{name,exact:true});
    const saved = id => page.getByText('已保存 ' + id,{exact:true}).waitFor();
    const form = id => page.getByRole('heading',{name:'病例 ' + id,exact:true}).waitFor();
    await page.goto(url);
    for (const item of samples) {
      const id = item.case_no;
      await button(id).click();
      await form(id);
      await button('保存病例').click();
      await saved(id);
      await page.getByLabel('查找病例').fill(id);
      await button('编辑 ' + id).click();
      await form(id);
      const findings = page.locator('[data-path="$.encounter.objective_findings"]');
      await findings.fill('虚构回归检查');
      await button('保存病例').click();
      await saved(id);
      const pending = page.waitForEvent('download');
      await button('导出 ' + id).click();
      const data = JSON.parse(fs.readFileSync(await (await pending).path()));
      assert.equal(data.case_no,id);
      assert.equal(data.encounter.objective_findings,'虚构回归检查');
      if (item.source_archive) assert.deepEqual(data.source_archive,item.source_archive);
    }
    console.log('10 historical + 10 new fictional cases passed UI save, search, edit, re-save and JSON download');
    await button('新建病例').click();
    await button('11').tap();
    await button('开始记录此牙').tap();
    await button('选为邻接间隙第一牙位').tap();
    await button('21').tap();
    await button('记录 11–21 间隙').tap();
    await button('保存草稿').click();
    await page.getByText('草稿已保存在本机').waitFor();
    await page.reload();
    await page.getByRole('button',{name:/继续草稿/}).click();
    await page.getByText('恒牙牙位图').waitFor();
    await page.locator('#list').click();
    const record = structuredClone(samples.find(sample => !sample.migration));
    record.case_no = 'OHAI-20261207-999';
    record.encounter.encounter_id = 'E-OHAI-TEST-IMPORT';
    page.once('dialog',dialog => dialog.accept());
    await page.locator('input[type=file]').setInputFiles({
      name:'fictional.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(record)),
    });
    await page.getByText('导入完成',{exact:true}).waitFor();
    page.once('dialog',dialog => dialog.dismiss());
    await button('删除 ' + record.case_no).click();
    await button('编辑 ' + record.case_no).waitFor();
    page.once('dialog',dialog => dialog.accept());
    await button('删除 ' + record.case_no).click();
    await button('编辑 ' + record.case_no).waitFor({state:'detached'});
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await button('编辑 ' + samples[0].case_no).waitFor();
    assert.deepEqual(errors,[]);
    console.log('New draft recovery, cross-midline selection, file import, cancel/confirm deletion and offline reopening passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
