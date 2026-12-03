const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.OHAI_PLAYWRIGHT || 'playwright');
const { cases } = require('../fixtures/mock_cases_v1.2.json');
const baseURL = process.env.OHAI_TEST_URL || 'http://localhost:3000/';

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.OHAI_CHROMIUM || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(baseURL);
    await page.getByRole('heading', { name: '已保存病例' }).waitFor();
    const results = await page.evaluate(async ({ cases }) => {
      const { CaseRepository } = await import('./repository.mjs');
      const { validateCase } = await import('./validation.mjs');
      const { upgrade11 } = await import('./migration.mjs');
      const schema = await fetch('./schemas/clinical_data_schema_v1.2.json').then(r => r.json());
      const original = await fetch('./fixtures/mock_cases_v1.1.json').then(r => r.json());
      const name = 'ohai-test-' + crypto.randomUUID();
      const repo = await CaseRepository.open(schema, name);
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      for (const [i, record] of cases.entries()) {
        if (!same(upgrade11(original.cases[i]), record)) throw Error('Migration mismatch ' + record.case_no);
        await repo.save(record);
      }
      repo.db.close();
      const reopened = await CaseRepository.open(schema, name);
      for (const record of cases) {
        const expected = record.case_status === 'DRAFT' ? { ...record, case_status: 'SAVED' } : record;
        const got = await reopened.get(record.case_no);
        if (!same(got, expected)) throw Error('Reload mismatch ' + record.case_no);
        const exported = JSON.parse(await reopened.exportJSON(record.case_no));
        if (!same(exported, expected) || validateCase(schema, exported).length) throw Error('Export mismatch');
        const edited = structuredClone(got);
        edited.oral_exam.objective_findings += '（模拟编辑）';
        await reopened.save(edited, got);
        if (!same(await reopened.get(record.case_no), edited)) throw Error('Edit mismatch');
      }
      const bad = [
        ['missing ID', r => delete r.patient_id],
        ['null required status', r => { r.teeth[0].findings.caries.status = null; }],
        ['invalid status', r => { r.teeth[0].tooth_status = 'BAD'; }],
        ['blank status', r => { r.teeth[0].findings.caries.status = ''; }],
        ['invalid FDI', r => { r.teeth[0].fdi_number = '51'; }],
        ['duplicate FDI', r => r.teeth.push({ ...r.teeth[0], tooth_status: 'NOT_TESTED' })],
        ['duplicate surface', r => r.teeth[0].surfaces.push({ ...r.teeth[0].surfaces[0], surface_findings: [] })],
        ['invalid anterior surface', r => { r.teeth[0].fdi_number = '11'; }],
        ['missing tooth with surface', r => { r.teeth[0].tooth_status = 'MISSING'; }],
        ['invalid date', r => { r.visit_date = '2026-02-29'; }],
        ['invalid tooth pulp status combination', r => { r.teeth[0].pulp_exam = { status: 'NOT_TESTED', cold_response: 'NORMAL' }; }],
        ['unknown periodontal site', r => { r.teeth[0].findings.periodontal.sites = { X: { status: 'NORMAL' } }; }],
        ['unexamined site with measurement', r => { r.teeth[0].findings.periodontal.sites = { MB: { status: 'NOT_TESTED', probing_depth: 3 } }; }],
        ['nonadjacent pair', r => { r.oral_exam.interproximal_food_impaction = [{ space: '11-18', status: 'ABNORMAL' }]; }],
        ['none mixed with a diagnosis', r => r.oral_exam.final_diagnosis.push('NONE')],
        ['image outside accepted convention', r => { r.oral_exam.imaging_image_ref = 'photo.png'; }],
        ['follow-up before visit', r => { r.follow_ups = [{ follow_up_no: 1, follow_up_date: '2025-01-01' }]; }],
        ['missing tooth with current caries', r => {
          r.teeth = [{ fdi_number: '16', tooth_status: 'MISSING', findings: { caries: { status: 'ABNORMAL' } } }];
        }],
        ['missing tooth with current pulp finding', r => {
          r.teeth = [{ fdi_number: '16', tooth_status: 'MISSING', findings: {},
            pulp_exam: { status: 'UNKNOWN', cold_response: 'UNKNOWN' } }];
        }],
        ['implant with current pulp finding', r => {
          r.teeth = [{ fdi_number: '16', tooth_status: 'IMPLANT', findings: {},
            pulp_exam: { status: 'ABNORMAL', cold_response: 'LINGERING' } }];
        }],
        ...['NOT_TESTED', 'UNKNOWN', 'NOT_APPLICABLE', 'NORMAL'].map(status => [
          status + ' with confirmed impaction type', r => {
            r.oral_exam.interproximal_food_impaction = [{ space: '16-17', status, type: 'VERTICAL' }];
          },
        ]),
      ];
      for (const [label, mutate] of bad) {
        const current = await reopened.get(cases[0].case_no);
        const record = structuredClone(current);
        mutate(record);
        if (!validateCase(schema, record).length) throw Error('Unexpectedly valid: ' + label);
        if (await reopened.save(record, current).then(() => true, () => false)) throw Error('Saved invalid: ' + label);
        if (!same(await reopened.get(current.case_no), current)) throw Error('Rejected save mutated record');
        record.case_no = 'OHAI-20261201-997';
        record.encounter_id = 'invalid-' + crypto.randomUUID();
        if (await reopened.importCases(record).then(() => true, () => false)) throw Error('Imported invalid: ' + label);
        if (label.includes('current') || label.includes('confirmed impaction')) {
          const snapshot = await reopened.saveDraft(record, current, 'invalid');
          const draft = (await reopened.listDrafts()).find(item => item.key === 'invalid');
          if (!same(snapshot, record) || !same(draft.record, record) || !same(draft.original, current)) {
            throw Error('Draft changed uncorrected data: ' + label);
          }
        }
      }
      const first = await reopened.get(cases[0].case_no);
      const duplicateEncounter = { ...first, case_no: 'OHAI-20261201-999' };
      for (const attempt of [
        () => reopened.save(first),
        () => reopened.save(duplicateEncounter),
        () => reopened.save({ ...first, patient_id: 'changed-id' }, first),
        () => reopened.save(first, { ...first, case_status: 'DRAFT' }),
      ]) {
        if (await attempt().then(() => true, () => false)) throw Error('Accepted duplicate, changed identity, or stale save');
      }
      const missing = cases[6].teeth.flatMap(tooth => Object.values(tooth.findings));
      if (missing.some(finding => finding.status === 'NORMAL')) throw Error('Defaulted missing status to NORMAL');
      if ((await reopened.list()).length !== cases.length) throw Error('Unexpected record count');
      const { newCase } = await import('./migration.mjs');
      const related = newCase('OHAI-20261201-998', first.visit_date, first);
      if (related.patient_id !== first.patient_id || related.encounter_id === first.encounter_id) {
        throw Error('Invalid related encounter identity');
      }
      related.patient.systemic = { reflux_frequency: 'WEEKLY' };
      related.patient.diet = { acidic_food_frequency: 'RARELY', between_meal_sugar_frequency: 'MULTIPLE_DAILY' };
      related.patient.saliva = {
        unstimulated: { saliva_flow_rate: 0.4, saliva_ph: 6.8 },
        stimulated: { saliva_flow_rate: 1.2, saliva_ph: 7.1 },
      };
      related.oral_exam.interproximal_food_impaction = [{ space: '16-17', status: 'ABNORMAL', type: 'MIXED' }];
      related.teeth = [{
        fdi_number: '16', tooth_status: 'PRESENT',
        findings: {
          periodontal: { status: 'ABNORMAL', sites: Object.fromEntries(
            ['MB','B','DB','ML','L','DL'].map((site, i) =>
              [site, { status: i ? 'NORMAL' : 'ABNORMAL', probing_depth: i ? 2 : 5 }])
          ) },
          tooth_wear: {
            status: 'ABNORMAL',
            manifestations: ['WEDGE', 'CUPPING'],
            mechanism_hypotheses: [
              { mechanism: 'EROSION', basis: '模拟依据一' },
              { mechanism: 'ABRASION', basis: '模拟依据二' },
            ],
          },
        },
        pulp_exam: { status: 'ABNORMAL', cold_response: 'LINGERING', percussion: 'NORMAL' },
      }];
      await reopened.save(related);
      if (!same(JSON.parse(await reopened.exportJSON(related.case_no)), { ...related, case_status: 'SAVED' })) {
        throw Error('V1.2 field or related encounter roundtrip mismatch');
      }
      const imported = { ...first, case_no: 'OHAI-20261201-996', encounter_id: 'imported-test' };
      if (await reopened.importCases([imported, first]).then(() => true, () => false)) {
        throw Error('Duplicate import unexpectedly succeeded');
      }
      if (await reopened.get(imported.case_no)) throw Error('Duplicate import partially written');
      await reopened.importCases(imported);
      if (!same(await reopened.get(imported.case_no), imported)) throw Error('Import roundtrip mismatch');
      reopened.db.close();
      return { cases: cases.length, invalid: bad.length, conflicts: 4, extendedCase: 1 };
    }, { cases });
    console.log('IndexedDB validation/save/reopen/edit/export:', results);

    const click = name => page.getByRole('button', { name, exact: true }).click();
    const field = path => page.locator('[data-path="' + path + '"]');
    await click('新建病例');
    const caseNo = await field('case_no').inputValue();
    assert.match(caseNo, /^OHAI-\d{8}-\d{3}$/);
    assert.equal(await field('case_no').getAttribute('readonly'), '');
    assert.equal(await page.locator('[data-fdi]').count(), 32);
    await page.locator('[data-fdi="16"]').focus();
    await page.keyboard.press('Enter');
    await click('开始记录牙位 16');
    await field('teeth.16.tooth_status').selectOption('PRESENT');
    await page.getByRole('checkbox', { name: '记录龋病', exact: true }).check();
    await field('teeth.16.findings.caries.status').selectOption('ABNORMAL');
    await click('记录 O 牙面');
    await field('teeth.16.surfaces.O.surface_status').selectOption('ABNORMAL');
    await page.getByRole('checkbox', { name: 'CARIES', exact: true }).check();
    await page.getByRole('checkbox', { name: 'FILLING', exact: true }).check();
    await field('oral_exam.objective_findings').fill('虚构检查');
    for (const [width, height] of [[1024,768],[768,1024],[1180,820],[390,844],[320,640]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await field('oral_exam.objective_findings').inputValue(), '虚构检查');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + ' overflow');
      assert.ok(await page.locator('[data-fdi="16"]').evaluate(el => el.offsetWidth >= 44 && el.offsetHeight >= 44));
    }
    await page.locator('input[type=file]').setInputFiles({
      name: 'MOCK_IMG_HANDOFF.png', mimeType: 'image/png', buffer: Buffer.from('not the bundled image'),
    });
    await page.getByText('请选择项目附带的 MOCK_IMG_HANDOFF.png', { exact: true }).waitFor();
    await page.locator('input[type=file]').setInputFiles('assets/MOCK_IMG_HANDOFF.png');
    await page.getByAltText('合成图形测试影像').waitFor();
    await click('保存模拟病例');
    await page.getByText('已保存 ' + caseNo, { exact: true }).waitFor();
    await page.reload();
    await click('编辑 ' + caseNo);
    assert.equal(await field('oral_exam.objective_findings').inputValue(), '虚构检查');
    await field('oral_exam.objective_findings').fill('虚构编辑结果');
    await click('保存模拟病例');
    await page.getByText('已保存 ' + caseNo, { exact: true }).waitFor();
    const downloading = page.waitForEvent('download');
    await click('导出此病例');
    const download = await downloading;
    assert.equal(download.suggestedFilename(), caseNo + '.json');
    const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.equal(exported.oral_exam.objective_findings, '虚构编辑结果');
    assert.equal(exported.oral_exam.imaging_image_ref, 'MOCK_IMG_HANDOFF.png');
    assert.deepEqual(exported.teeth[0].surfaces[0].surface_findings, ['CARIES', 'FILLING']);

    // Preserve the existing localStorage entry and its original values and photos.
    const old = { id: 'fictional-v01', created: '2026-11-01T00:00:00Z', values: { 主诉: 'V0.1 虚构记录', 年龄: '32' }, photos: [] };
    await page.evaluate(old => localStorage.setItem('ohai-demo-v1', JSON.stringify([old])), old);
    await page.reload();
    await click('升级 fictional-v01');
    const migrated = await field('case_no').inputValue();
    await click('保存模拟病例');
    await page.getByText('已保存 ' + migrated, { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ohai-demo-v1'))), [old]);
    await click('显示 10 例模拟病例');
    await click(cases[0].case_no);
    assert.equal(await field('case_no').inputValue(), cases[0].case_no);
    await click('保存模拟病例');
    await page.getByText('已保存 ' + cases[0].case_no, { exact: true }).waitFor();
    await click('新建病例');
    const draftNo = await field('case_no').inputValue();
    await click('添加医生病因假设');
    await page.getByText('有未保存内容', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    }), true);
    const warning = page.waitForEvent('dialog');
    const leaving = click('病例列表');
    const confirmLeave = await warning;
    assert.match(confirmLeave.message(), /未保存内容/);
    await confirmLeave.dismiss();
    await leaving;
    await click('保存草稿');
    await page.getByText('草稿已保存至本机', { exact: true }).waitFor();
    await page.reload();
    await click('继续草稿 ' + draftNo);
    await field('oral_exam.etiology_hypothesis[0].hypothesis').fill('虚构假设');
    await field('oral_exam.etiology_hypothesis[0].basis').fill('虚构依据');
    await page.locator('[data-fdi="16"]').click();
    await click('开始记录牙位 16');
    await field('teeth.16.tooth_status').selectOption('MISSING');
    await page.getByRole('checkbox', { name: '记录龋病', exact: true }).check();
    await field('teeth.16.findings.caries.status').selectOption('ABNORMAL');
    await page.locator('[data-path="teeth.16.findings.caries.status"][aria-invalid=true]').waitFor();
    await click('保存模拟病例');
    await page.locator('.form-issues').getByRole('button', { name: /16 号牙.*龋病.*检查状态/ }).waitFor();
    page.once('dialog', dialog => dialog.accept());
    await click('将原龋病或牙髓记录移至历史病史');
    assert.equal(await field('teeth.16.history.caries.status').inputValue(), 'ABNORMAL');
    await click('保存模拟病例');
    await page.getByText('已保存 ' + draftNo, { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: '继续草稿 ' + draftNo, exact: true }).count(), 0);

    const syntheticImport = { ...cases[1], case_no: 'OHAI-20261201-950', encounter_id: 'ui-import-test' };
    page.once('dialog', dialog => dialog.accept());
    await page.locator('input[type=file]').setInputFiles({
      name: 'mock.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(syntheticImport)),
    });
    await page.getByText('模拟病例导入完成', { exact: true }).waitFor();
    await page.getByRole('button', { name: '编辑 ' + syntheticImport.case_no }).waitFor();

    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
    await click('编辑 ' + caseNo);
    assert.equal(await field('oral_exam.objective_findings').inputValue(), '虚构编辑结果');
    assert.deepEqual(pageErrors, []);
    console.log('Chromium UI: FDI, multifinding, images, download, migration, 5 viewport sizes, draft warning/restore, UI validation, import and offline reload passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
