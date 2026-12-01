import { blank, button, field, node, objectFields } from './fields.mjs';
import { CaseRepository, legacyKey } from './repository.mjs';
import { newCase, upgrade01 } from './migration.mjs';

const view = document.querySelector('#view');
const status = document.querySelector('#status');
const imageName = 'MOCK_IMG_HANDOFF.png';
const imagePath = './assets/' + imageName;
let repo;
let schema;
let samples;
let current;
let persisted;
let dirty = false;
let busy = false;

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const data = async url => {
  const response = await fetch(url);
  if (!response.ok) throw new Error('无法读取 ' + url);
  return response;
};
function message(text, error = false) {
  status.textContent = text;
  status.classList.toggle('error', error);
}
function run(action) {
  return async () => {
    if (busy) return;
    busy = true;
    try { await action(); }
    catch (error) { message(error.message, true); }
    finally { busy = false; }
  };
}
function leave() {
  return !dirty || confirm('当前病例有未保存内容。继续离开？');
}
window.addEventListener('beforeunload', event => {
  if (dirty) event.preventDefault();
});
function download(name, contents) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const anchor = node('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function section(title) {
  const panel = node('section');
  panel.append(node('h2', title));
  return panel;
}
function legacyRecords() {
  const raw = localStorage.getItem(legacyKey);
  if (!raw) return [];
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error('V0.1 记录格式异常，可导出原文备份');
  return records;
}
const nextCaseNo = date => repo.nextCaseNo(date, samples.map(record => record.case_no));

async function fresh(patient) {
  if (!leave()) return;
  const date = today();
  openCase(newCase(await nextCaseNo(date), date, patient));
}

async function list() {
  const records = await repo.list();
  current = persisted = null;
  dirty = false;
  const panel = section('已保存病例');
  const search = node('label', undefined, 'field');
  const id = node('input');
  id.placeholder = 'OHAI-YYYYMMDD-NNN';
  search.append(node('span', '按病例编号查找'), id);
  const lookup = node('form', undefined, 'actions');
  const find = node('button', '打开病例');
  lookup.append(search, find);
  lookup.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      const record = await repo.get(id.value.trim());
      if (!record) throw new Error('未找到对应病例');
      openCase(record, record);
    })();
  };
  panel.append(lookup);
  if (!records.length) panel.append(node('p', '当前浏览器暂无已保存病例。'));
  for (const record of records) {
    const group = node('div', undefined, 'panel');
    group.append(node('p', record.case_no + ' · ' + (record.oral_exam.chief_complaint.join('、') || '未记录主诉')));
    const actions = node('div', undefined, 'actions');
    actions.append(
      button('编辑 ' + record.case_no, run(async () => {
        const latest = await repo.get(record.case_no);
        if (!latest) throw new Error('病例已被删除，请刷新列表');
        openCase(latest, latest);
      })),
      button('为该患者新建就诊', run(() => fresh(record))),
      button('导出此病例', run(async () => download(record.case_no + '.json', await repo.exportJSON(record.case_no)))),
      button('删除此病例', run(async () => {
        if (!confirm('删除模拟病例 ' + record.case_no + '？')) return;
        await repo.remove(record.case_no);
        await list();
        message('已删除 ' + record.case_no);
      })),
    );
    group.append(actions);
    panel.append(group);
  }
  const demo = section('交接包模拟病例');
  const demos = node('div', undefined, 'actions');
  demo.append(button('显示 10 例模拟病例', run(async () => {
    demos.replaceChildren(...samples.map(record => button(record.case_no, run(async () => {
      const existing = await repo.get(record.case_no);
      if (existing && existing.encounter_id !== record.encounter_id) {
        throw new Error('此编号已用于另一病例，请先导出该病例，再选择其他模拟病例');
      }
      openCase(existing ?? record, existing);
    }))));
  })), demos);

  const legacy = section('V0.1 历史记录');
  let raw;
  try { raw = localStorage.getItem(legacyKey); }
  catch { legacy.append(node('p', '浏览器拒绝读取 V0.1 存储。')); }
  if (raw) {
    legacy.append(node('p', '升级会创建 V1.2 副本，并保留旧记录、原字段及影像。请先导出备份。'));
    legacy.append(button('备份 V0.1 原始记录', () => download('ohai-demo-v0.1.json', raw)));
    try {
      for (const original of legacyRecords()) {
        if (records.some(record => record.legacy_v0_1?.id === original.id)) continue;
        legacy.append(button('升级 ' + original.id, run(async () => {
          const date = /^\d{4}-\d{2}-\d{2}T/.test(original.created) ? original.created.slice(0, 10) : today();
          openCase(upgrade01(original, await nextCaseNo(date), date));
          message('核对升级内容后保存。原始数据随病例保留。');
        })));
      }
    } catch (error) { legacy.append(node('p', error.message)); }
  } else if (raw === null) legacy.append(node('p', '此浏览器暂无 V0.1 数据。'));
  view.replaceChildren(panel, demo, legacy);
}

function toothChart(record, rule) {
  const panel = section('FDI 恒牙牙位图');
  panel.append(node('p', '面对患者排列。深色为当前牙位，浅青为已录入牙位。'));
  const map = node('div');
  const editor = node('div');
  let selected;
  const renderMap = () => {
    map.replaceChildren();
    for (const [arch, quadrants] of [['上颌', [[1, '右上'], [2, '左上']]], ['下颌', [[4, '右下'], [3, '左下']]]]) {
      map.append(node('h3', arch));
      const row = node('div', undefined, 'arch');
      for (const [number, label] of quadrants) {
        const column = node('div');
        const grid = node('div', undefined, 'quadrant');
        const positions = number === 1 || number === 4 ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
        for (const position of positions) {
          const fdi = String(number * 10 + position);
          const tile = button(fdi, () => {
            selected = fdi;
            renderMap();
            renderEditor();
            map.querySelector('[data-fdi="' + fdi + '"]').focus();
          }, 'tooth' + (record.teeth.some(tooth => tooth.fdi_number === fdi) ? ' recorded' : ''));
          tile.dataset.fdi = fdi;
          tile.setAttribute('aria-pressed', String(selected === fdi));
          grid.append(tile);
        }
        column.append(node('small', label), grid);
        row.append(column);
      }
      map.append(row);
    }
  };
  const renderEditor = () => {
    editor.replaceChildren();
    if (!selected) return;
    const tooth = record.teeth.find(item => item.fdi_number === selected);
    editor.append(node('h3', '牙位 ' + selected));
    if (!tooth) {
      editor.append(button('开始记录牙位 ' + selected, () => {
        record.teeth.push({ ...blank(rule), fdi_number: selected });
        dirty = true;
        renderMap();
        renderEditor();
        editor.querySelector('select')?.focus();
      }));
      return;
    }
    editor.append(objectFields(rule, tooth, { path: 'teeth.' + selected, omit: ['fdi_number','surfaces'] }));
    const surface = rule.properties.surfaces.items;
    const schemaCodes = surface.properties.surface_code.enum;
    const validCodes = schemaCodes.filter(code => /[1-3]$/.test(selected) ? code !== 'O' : code !== 'I');
    const surfacePanel = node('fieldset');
    surfacePanel.append(node('legend', '牙面'));
    const actions = node('div', undefined, 'surface-buttons');
    for (const code of validCodes) {
      const existing = tooth.surfaces?.some(item => item.surface_code === code);
      const tile = button((existing ? '查看 ' : '记录 ') + code, () => {
        const items = tooth.surfaces ??= [];
        if (!items.some(item => item.surface_code === code)) {
          items.push({ surface_code: code, surface_status: 'NOT_TESTED', surface_findings: [] });
          dirty = true;
          renderEditor();
        }
        editor.querySelector('[data-path="teeth.' + selected + '.surfaces.' + code + '.surface_status"]')?.focus();
      });
      tile.setAttribute('aria-label', tile.textContent + ' 牙面');
      actions.append(tile);
    }
    surfacePanel.append(actions);
    for (const item of tooth.surfaces ?? []) {
      const card = node('fieldset');
      card.append(node('legend', '牙面 ' + item.surface_code),
        objectFields(surface, item, { path: 'teeth.' + selected + '.surfaces.' + item.surface_code, readOnly: ['surface_code'], omit: ['surface_code'] }),
        button('移除此牙面', () => {
          tooth.surfaces = tooth.surfaces.filter(candidate => candidate !== item);
          dirty = true;
          renderEditor();
          editor.querySelector('.surface-buttons button')?.focus();
        }));
      surfacePanel.append(card);
    }
    editor.append(surfacePanel, button('移除此牙位记录', () => {
      if (!confirm('移除牙位 ' + selected + ' 的全部记录？')) return;
      record.teeth = record.teeth.filter(item => item !== tooth);
      dirty = true;
      renderMap();
      renderEditor();
      editor.querySelector('button')?.focus();
    }));
  };
  renderMap();
  panel.append(map, editor);
  return panel;
}

function images(oral) {
  const panel = section('模拟影像');
  const preview = node('div');
  const label = node('label', undefined, 'field');
  const file = node('input');
  file.type = 'file';
  file.accept = 'image/png';
  file.disabled = true;
  label.append(node('span', '选择项目附带的合成影像'), file);
  const draw = () => {
    preview.replaceChildren();
    const ref = oral.imaging_image_ref;
    if (!ref || ref === 'NOT_APPLICABLE') return;
    preview.append(node('p', ref));
    if (ref !== imageName) return;
    const image = node('img');
    image.src = imagePath;
    image.alt = '合成图形测试影像';
    image.width = 160;
    image.height = 100;
    preview.append(image);
  };
  const attach = () => {
    oral.imaging_image_ref = imageName;
    dirty = true;
    draw();
    message('已关联合成影像，保存病例以保留引用。');
  };
  file.onchange = run(async () => {
    const picked = file.files[0];
    file.value = '';
    if (!picked) return;
    const known = new Uint8Array(await (await data(imagePath)).arrayBuffer());
    if (picked.name !== imageName || picked.type !== 'image/png' || picked.size !== known.length) {
      throw new Error('请选择项目附带的 ' + imageName);
    }
    const bytes = new Uint8Array(await picked.arrayBuffer());
    if (!bytes.every((byte, index) => byte === known[index])) throw new Error('文件内容与项目合成影像不一致');
    attach();
  });
  file.disabled = false;
  panel.append(label, button('关联内置合成影像', attach), button('移除影像引用', () => {
    delete oral.imaging_image_ref;
    dirty = true;
    draw();
  }), preview);
  draw();
  return panel;
}

function openCase(record, original) {
  current = structuredClone(record);
  persisted = original;
  dirty = false;
  const model = current;
  const props = schema.properties;
  const form = node('form');
  form.noValidate = true;
  form.addEventListener('input', () => { dirty = true; });
  const base = section('模拟病例 ' + model.case_no);
  base.append(objectFields(schema, model, {
    omit: ['schema_version','patient','oral_exam','teeth','follow_ups','legacy_v0_1','case_status'],
    readOnly: ['case_no','patient_id','encounter_id'],
  }), node('p', '病例状态 · ' + model.case_status));
  const patient = section('患者资料');
  patient.append(objectFields(props.patient, model.patient, { path: 'patient' }));
  const oral = section('口腔整体检查');
  oral.append(objectFields(props.oral_exam, model.oral_exam, { path: 'oral_exam', omit: ['imaging_image_ref'] }));
  const followUps = section('纵向随访');
  followUps.append(field('随访', props.follow_ups, () => model.follow_ups, next => { model.follow_ups = next; }, { required: true, path: 'follow_ups' }));
  form.append(base, patient, oral, toothChart(model, props.teeth.items), images(model.oral_exam), followUps);
  if (model.legacy_v0_1) {
    const legacy = section('V0.1 原始字段与影像');
    const details = node('details');
    details.append(node('summary', '查看保留的原字段'));
    for (const [key, value] of Object.entries(model.legacy_v0_1.values)) details.append(node('p', key + ' · ' + value));
    details.append(node('p', '保留的历史影像数量 · ' + model.legacy_v0_1.photos.length));
    legacy.append(details, button('导出此病例的 V0.1 原始记录', () =>
      download('ohai-v0.1-' + model.case_no + '.json', JSON.stringify(model.legacy_v0_1, null, 2))));
    form.append(legacy);
  }
  const submit = node('button', '保存模拟病例');
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      try {
        await repo.save(model, original);
      } catch (error) {
        if (!original && error.name === 'ConstraintError' && !model.legacy_v0_1 && model.case_status === 'DRAFT') {
          const next = await nextCaseNo(model.case_no.slice(5, 9) + '-' + model.case_no.slice(9, 11) + '-' + model.case_no.slice(11, 13));
          const updated = { ...model, case_no: next };
          openCase(updated);
          dirty = true;
          message('另一页面已占用原病例编号。已重新分配 ' + next + '，请核对并保存。', true);
          return;
        }
        throw error;
      }
      await list();
      message('已保存 ' + model.case_no);
    })();
  };
  view.replaceChildren(form);
  message('');
}

try {
  schema = await (await data('./schemas/clinical_data_schema_v1.2.json')).json();
  ({ cases: samples } = await (await data('./fixtures/mock_cases_v1.2.json')).json());
  repo = await CaseRepository.open(schema);
  document.querySelector('#new').onclick = run(() => fresh());
  document.querySelector('#list').onclick = run(async () => {
    if (leave()) { await list(); message(''); }
  });
  document.querySelector('#export').onclick = run(async () => {
    if (current) {
      if (!persisted) throw new Error('请先保存病例，再导出 JSON');
      if (dirty && !confirm('导出上次保存的版本？')) return;
      download(persisted.case_no + '.json', await repo.exportJSON(persisted.case_no));
    } else {
      const records = await repo.list();
      const exported = await Promise.all(records.map(record => repo.exportJSON(record.case_no)));
      download('ohai-v0.2-cases.json', JSON.stringify(exported.map(JSON.parse), null, 2));
    }
    message('已生成 JSON 文件');
  });
  await list();
} catch (error) {
  document.querySelectorAll('nav button').forEach(button => { button.disabled = true; });
  message('无法启动病例采集 · ' + error.message, true);
}
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('OH-AI offline registration failed', error);
  });
}
