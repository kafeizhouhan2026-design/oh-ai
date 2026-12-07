import { node, button } from '../fields.mjs';
import { label, option } from './labels.mjs';
import { checkCase, adjacent } from './rules.mjs';
import { openStore } from './storage.mjs';

const host = document.querySelector('#view');
const status = document.querySelector('#status');
const newButton = document.querySelector('#new');
const listButton = document.querySelector('#list');
const [schema, sampleCases, vocabulary] = await Promise.all(['schema.json','fixtures/cases.json','vocabulary.json'].map(async name => {
  const response = await fetch('./' + name);
  if (!response.ok) throw new Error('测试资料加载失败，请在线重开应用');
  return response.json();
})).catch(error => { status.textContent = error.message; throw error; });
const store = await openStore(schema).catch(error => { status.textContent = '无法打开本机存储：' + error.message; throw error; });
const safe = action => async () => {
  if (busy) return;
  busy = true;
  try { await action(); }
  catch (error) { status.textContent = '操作未完成。' + error.message; }
  finally { busy = false; }
};
let busy = false;
let editor;
const changed = () => editor && JSON.stringify(editor.record) !== editor.baseline;
const mayLeave = () => !changed() || confirm('尚有未保存内容。确定离开？可取消后先保存草稿。');
window.addEventListener('beforeunload', event => {
  if (changed() || busy) { event.preventDefault(); event.returnValue = true; }
});
function section(title) {
  const panel = node('section');
  panel.append(node('h2',title));
  return panel;
}
function report(text) { status.textContent = text; }
function focusTitle(title) {
  title.tabIndex = -1;
  title.focus({ preventScroll:true });
  window.scrollTo(0,0);
}
function download(record) {
  const data = store.export(record);
  const url = URL.createObjectURL(new Blob([data],{ type:'application/json' }));
  const anchor = node('a');
  anchor.href = url;
  anchor.download = record.case_no + '.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
const without = (...keys) => new Set(keys);
const locked = without('schema_version','diagnostic_weight','deterministic_causal_claim','source_archive',
  'migration','migration_notes','validation_warnings','patient_snapshots','clinical_diagnosis');
const panelKeys = { patient: ['patient_pseudonym','age_group','sex','systemic','diet','reflux','saliva'],
  encounter: ['chief_complaint','objective_findings','diagnosis_records','etiology_hypothesis','potential_etiology','interventions'],
  dentition: ['dentition_overview','occlusal_relationship','interproximal_gaps'] };
const nameOf = (key, rule, n) => label(key,rule,n);
function selections(values, key, input, slot) {
  input.append(new Option('未记录',''));
  values.forEach((value, index) => {
    const id = 'v' + index;
    input.append(new Option(option(value,key,index),id));
    if (Object.is(slot,value)) input.value = id;
  });
}
function initial(rule, key) {
  if (Object.hasOwn(rule,'const')) return rule.const;
  if (rule.type === 'object') return Object.fromEntries((rule.required ?? []).map(k => [k,initial(rule.properties[k],k)]));
  if (rule.type === 'array') return [];
  if (rule.enum?.includes('NOT_TESTED') && key?.endsWith('status')) return 'NOT_TESTED';
  if (key === 'verification_status') return 'UNVERIFIED_HYPOTHESIS';
  if (key?.endsWith('_id')) return 'MOCK-' + crypto.randomUUID().slice(0,12);
  return undefined;
}
function controls(rule, value, path, refresh, allowed) {
  const target = node('div', undefined, 'grid');
  let count = 0;
  for (const [key, child] of Object.entries(rule.properties ?? {})) {
    count++;
    if (locked.has(key) || (allowed && !allowed.includes(key))) continue;
    target.append(control(key,child,value,key,path + '.' + key,refresh,count));
  }
  return target;
}
function pane(title, open) {
  const details = node('details',undefined,'module');
  details.append(node('summary',title));
  details.open = open;
  return details;
}
function control(key,rule,owner,where,path,refresh,count) {
  const name = nameOf(key,rule,count);
  const value = owner[where];
  if (rule.type === 'object' || rule.type === 'array') {
    const result = pane(name, false);
    result.dataset.path = path;
    const body = node('div');
    result.append(body);
    const draw = (keepOpen = true) => {
      body.replaceChildren();
      result.open = keepOpen;
      if (rule.type === 'object') {
        if (!owner[where]) {
          body.append(button('记录' + name,() => { owner[where] = initial(rule,key); draw(); refresh(); }));
        } else if (rule.properties) {
          body.append(controls(rule,owner[where],path,refresh));
        } else {
          const notes = node('textarea');
          notes.value = typeof owner[where].note === 'string' ? owner[where].note : '';
          notes.setAttribute('aria-label','补充说明');
          notes.oninput = () => { owner[where].note = notes.value; refresh(); };
          body.append(notes);
        }
        return;
      }
      const items = owner[where] ?? [];
      for (const [i,item] of items.entries()) {
        const row = pane('记录 ' + (i + 1), i === items.length - 1);
        const itemPath = path + '[' + i + ']';
        row.dataset.path = itemPath;
        if (rule.items.type === 'object') row.append(controls(rule.items,item,itemPath,refresh));
        else row.append(control(key,rule.items,items,i,itemPath,refresh,i+1));
        row.append(button('移除此条',() => {
          if (confirm('移除此条编辑内容？')) { items.splice(i,1); draw(); refresh(); }
        }));
        body.append(row);
      }
      body.append(button('新增' + name,() => {
        owner[where] ??= [];
        const item = initial(rule.items,key);
        owner[where].push(item ?? (rule.items.type === 'string' && !rule.items.enum ? '' : null));
        draw(); refresh();
      }));
    };
    draw(false);
    return result;
  }
  const wrap = node('label',undefined,'field');
  wrap.append(node('span',name));
  const types = [rule.type].flat();
  const configuredDiagnoses = schema.properties.encounter.properties.clinical_diagnosis.items.enum;
  const clinicalGroup = /\.findings\.([a-z_]+)\./.exec(path)?.[1];
  const candidatesForGroup = path.includes('.candidate_etiology[') ? vocabulary.groups[clinicalGroup] : null;
  const terms = [...new Set([...(candidatesForGroup ?? Object.keys(vocabulary.labels)),
    ...(typeof value === 'string' && value ? [value] : [])])];
  const enumValues = rule.enum ?? (key === 'etiology_code' ? terms
    : key === 'diagnosis' && path.startsWith('$.encounter.diagnosis_records')
      ? [...configuredDiagnoses, 'DENTIN_HYPERSENSITIVITY'] : undefined);
  const reference = ['target_refs','target_fdi','surface_refs','evidence_refs','related_intervention_ids','tooth_pair'].includes(key);
  const referenceQuery = () => {
    const items = editor?.record.teeth ?? [];
    if (key === 'target_refs') return ['PATIENT','DENTITION', ...items.flatMap(t => [
      'tooth:' + t.fdi_number, ...(t.surfaces ?? []).map(s => 'surface:' + t.fdi_number + '.' + s.surface_code),
      ...(t.periodontal_sites ?? []).map(s => 'perio_site:' + t.fdi_number + '.' + s.site_code),
    ])];
    if (key === 'target_fdi' || key === 'tooth_pair') return items.map(t => t.fdi_number);
    if (key === 'related_intervention_ids') return (editor?.record.encounter.interventions ?? []).map(x => x.intervention_id);
    if (key === 'evidence_refs') {
      const ids = new Set();
      function walk(value) {
        if (!value || typeof value !== 'object') return;
        if (value.evidence_id) ids.add(value.evidence_id);
        for (const [name,item] of Object.entries(value)) if (name !== 'source_archive') walk(item);
      }
      walk(editor?.record);
      return [...ids];
    }
    return [];
  };
  const refs = reference ? referenceQuery() : [];
  if (refs.length && typeof value === 'string' && value && !refs.includes(value)) refs.push(value);
  const isBool = types.includes('boolean');
  const isNum = types.includes('number') || types.includes('integer');
  const candidates = enumValues ?? (refs.length ? refs : isBool ? [true,false] : null);
  const input = node(candidates ? 'select' : (key === 'objective_findings' || key === 'description' ? 'textarea' : 'input'));
  input.dataset.path = path;
  if (candidates) {
    selections(candidates,key,input,value);
    if (key === 'etiology_code') candidates.forEach((code,i) => { input.options[i+1].text = vocabulary.labels[code] ?? '既有词条（保留）'; });
    if (refs.length) candidates.forEach((ref,i) => {
      const text = String(ref);
      const site = /^(surface|perio_site):([1-4][1-8])\.([A-Z]+)$/.exec(text);
      input.options[i+1].text = site
        ? site[2] + ' · ' + option(site[3],site[1] === 'surface' ? 'surface_code' : 'site_code',0)
        : text.replace(/^tooth:/,'牙位 ').replace(/^PATIENT$/,'患者').replace(/^DENTITION$/,'牙列');
    });
    if (isBool) { input.options[1].text = '是'; input.options[2].text = '否'; }
  } else {
    if (input.tagName === 'INPUT') {
      input.type = rule.format === 'date' ? 'date' : isNum ? 'number' : 'text';
      if (isNum) input.step = types.includes('integer') ? '1' : 'any';
    }
    input.value = value ?? '';
  }
  if (key === 'imaging_image_ref') input.readOnly = true;
  if (['patient_id','encounter_id','case_no','case_status','fdi_number'].includes(key)) {
    if (candidates) input.disabled = true;
    else input.readOnly = true;
  }
  input.oninput = () => {
    if (candidates) {
      if (input.value === '') {
        if (Array.isArray(owner)) owner[where] = null;
        else delete owner[where];
      } else owner[where] = candidates[Number(input.value.slice(1))];
    } else if (isNum) {
      if (input.value === '') delete owner[where];
      else owner[where] = input.valueAsNumber;
    } else owner[where] = input.value;
    if (key === 'etiology_code' && rule.type === 'string') owner.etiology_label_zh = vocabulary.labels[owner[where]] ?? '';
    refresh();
  };
  wrap.append(input);
  return wrap;
}

const quadrants = ['18 17 16 15 14 13 12 11','21 22 23 24 25 26 27 28',
  '48 47 46 45 44 43 42 41','31 32 33 34 35 36 37 38'];
function chart(record, refresh) {
  const panel = section('恒牙牙位图');
  const map = node('div',undefined,'odontogram');
  const editorPanel = node('div');
  const rule = schema.properties.teeth.items;
  let selected, neighbour;
  const tileButtons = new Map();
  const ensure = code => {
    let tooth = record.teeth.find(t => t.fdi_number === code);
    if (!tooth) { tooth = { fdi_number:code, tooth_status:'NOT_TESTED', findings:{} }; record.teeth.push(tooth); }
    return tooth;
  };
  const draw = () => {
    for (const [code,b] of tileButtons) {
      b.setAttribute('aria-pressed', String(code === selected));
      b.classList.toggle('recorded',record.teeth.some(t => t.fdi_number === code));
    }
    editorPanel.replaceChildren();
    if (!selected) return;
    const idx = record.teeth.findIndex(item => item.fdi_number === selected);
    editorPanel.append(node('h3','牙位 ' + selected));
    if (neighbour && neighbour !== selected) editorPanel.append(button('记录 ' + neighbour + '–' + selected + ' 间隙',() => {
      const pair = [neighbour,selected].sort();
      ensure(neighbour);
      ensure(selected);
      const gaps = record.dentition.interproximal_gaps ??= [];
      if (!gaps.some(g => [...g.tooth_pair].sort().join('-') === pair.join('-'))) {
        gaps.push({gap_id:'GAP-' + pair.join('-'),tooth_pair:pair,adjacency_kind:adjacent(...pair) ? 'ANATOMICAL' : 'CLINICAL'});
      }
      neighbour = null; draw(); refresh(); report('请在整体牙列检查中核对邻接记录');
    }));
    if (idx < 0) {
      editorPanel.append(button('开始记录此牙',() => { ensure(selected); draw(); refresh(); }));
      return;
    }
    const tooth = record.teeth[idx];
    const path = '$.teeth[' + idx + ']';
    const basics = controls(rule,tooth,path,refresh,['tooth_status','findings']);
    basics.addEventListener('change', event => {
      if (event.target.dataset.path === path + '.tooth_status') {
        draw();
        editorPanel.querySelector('[data-path="' + path + '.tooth_status"]')?.focus();
      }
    });
    editorPanel.append(basics);
    const advanced = pane('高级牙位采集',false);
    advanced.append(controls(rule,tooth,path,refresh,Object.keys(rule.properties).filter(k => !['fdi_number','tooth_status','findings','surfaces','periodontal_sites'].includes(k))));
    const quick = (key, title, codeKey, codes) => {
      const list = rule.properties[key];
      const detail = pane(title,false);
      const actions = node('div',undefined,'section-actions');
      for (const code of codes) actions.append(button(option(code,codeKey,0),() => {
        tooth[key] ??= [];
        if (!tooth[key].some(row => row[codeKey] === code)) {
          tooth[key].push({ ...initial(list.items), [codeKey]:code });
        }
        const opened = Array.from(editorPanel.querySelectorAll('details[open]'), el => el.firstElementChild.textContent);
        draw();
        for (const el of editorPanel.querySelectorAll('details')) if (opened.includes(el.firstElementChild.textContent)) el.open = true;
        refresh();
      }));
      detail.append(actions,control(key,list,tooth,key,path + '.' + key,refresh,0));
      return detail;
    };
    if (tooth.tooth_status !== 'MISSING') {
      editorPanel.append(quick('surfaces','牙面快速录入','surface_code',
        ['M','D','B','L',/[1-3]$/.test(selected) ? 'I' : 'O']));
      editorPanel.append(quick('periodontal_sites','牙周六位点快速录入','site_code',['MB','B','DB','ML','L','DL']));
    }
    editorPanel.append(advanced,button('选为邻接间隙第一牙位',() => {
      neighbour = selected; report('已选 ' + selected + '，请点选另一牙位');
    }));

  };
  quadrants.forEach(group => {
    const row = node('div',undefined,'tooth-group');
    for (const code of group.split(' ')) {
      const tile = button(code,() => { selected = code; draw(); refresh(); },'tooth');
      tileButtons.set(code,tile);
      row.append(tile);
    }
    map.append(row);
  });
  panel.append(map,editorPanel);
  draw();
  return { panel, reveal(code) { selected = code; draw(); } };
}

function start(record, original, key = crypto.randomUUID()) {
  record = structuredClone(record);
  editor = { record, original, key, baseline: JSON.stringify(record) };
  const panel = section('病例 ' + record.case_no);
  const modes = node('div',undefined,'section-actions');
  const body = node('div');
  const footer = node('div',undefined,'save-bar');
  const issues = pane('校验结果',false);
  const list = node('div',undefined,'validation');
  issues.append(list);
  let advanced = false;
  const teeth = chart(record,refresh);
  const basic = button('基础采集',() => { advanced = false; draw(); });
  const full = button('高级采集',() => { advanced = true; draw(); });
  modes.append(basic,full);
  const snapshot = () => {
    const before = editor.original?.patient;
    if (!before || JSON.stringify(before) === JSON.stringify(record.patient)) return;
    const items = record.patient_snapshots ??= [];
    if (items.some(x => JSON.stringify(x.variable_fields?.previous_patient) === JSON.stringify(before))) return;
    items.push({ snapshot_id:'PS-' + crypto.randomUUID(), encounter_ref:record.encounter.encounter_id,
      captured_at:new Date().toISOString(), variable_fields:{ previous_patient:structuredClone(before) } });
  };
  footer.append(issues);
  const actions = node('div',undefined,'section-actions');
  actions.append(button('保存病例',safe(async () => {
    const checked = refresh();
    if (checked.errors.length) { issues.open = true; list.querySelector('button')?.focus(); return; }
    snapshot();
    const saved = await store.save(record,editor.original,key);
    await showList(); report('已保存 ' + saved.case_no);
  })),button('保存草稿',safe(async () => {
    await store.draft(record,editor.original,key);
    editor.baseline = JSON.stringify(record);
    report('草稿已保存在本机');
  })),button('病例列表',safe(async () => { if (mayLeave()) await showList(); })));
  footer.append(actions);
  panel.append(modes,body,footer);
  function draw() {
    basic.setAttribute('aria-pressed',String(!advanced));
    full.setAttribute('aria-pressed',String(advanced));
    body.replaceChildren();
    const main = node('div',undefined,'editor-grid');
    for (const key of ['patient','encounter','dentition']) {
      const rule = schema.properties[key];
      const part = pane(nameOf(key,rule,0),key === 'encounter');
      part.append(controls(rule,record[key],'$.'+key,refresh,advanced ? undefined : panelKeys[key]));
      if (key === 'dentition') {
        const image = node('div');
        const picture = () => {
          image.replaceChildren();
          if (record.dentition.imaging_image_ref === 'MOCK_IMG_HANDOFF.png') {
            const preview = node('img');
            preview.src = '../assets/MOCK_IMG_HANDOFF.png';
            preview.alt = '项目内置合成图形';
            image.append(preview);
          }
        };
        part.append(button('关联内置合成影像',() => {
          record.dentition.imaging_image_ref = 'MOCK_IMG_HANDOFF.png'; picture(); refresh();
        }),image);
        picture();
      }
      main.append(part);
    }
    body.append(main,teeth.panel);
    if (advanced) body.append(control('follow_ups',schema.properties.follow_ups,record,'follow_ups','$.follow_ups',refresh,0));
    if (record.source_archive) {
      const history = pane('历史来源和迁移复核', false);
      history.append(node('p',record.migration?.coverage_status === 'VERIFIED' ? '基线差集已核对' : '基线差集待核对'));
      history.append(node('p','原始历史记录随病例导出。'));
      for (const item of record.migration_notes ?? []) history.append(node('p',item.reason));
      body.append(history);
    }
    refresh();
  }
  function refresh() {
    const result = checkCase(schema,record,editor?.original);
    list.replaceChildren();
    issues.firstElementChild.textContent = '待修正 ' + result.errors.length + ' 项 · 待核实 ' + result.warnings.length + ' 项';
    const render = (item, style) => {
      const path = item.path;
      list.append(button(item.message,() => {
        const match = /^\$\.teeth\[(\d+)\]/.exec(path);
        if (match) teeth.reveal(record.teeth[Number(match[1])]?.fdi_number);
        const find = () => Array.from(body.querySelectorAll('[data-path]')).filter(x => path === x.dataset.path ||
          path.startsWith(x.dataset.path + '.') || path.startsWith(x.dataset.path + '['))
          .sort((a,b) => b.dataset.path.length - a.dataset.path.length)[0];
        let target = find();
        if (!target && !advanced) { advanced = true; draw(); target = find(); }
        if (!target) { report(item.message); return; }
        for (let el = target; el && el !== body; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
        (target.matches('details') ? target.querySelector('summary') : target).focus();
        target.scrollIntoView({ block:'center' });
      },style));
    };
    result.errors.forEach(item => render(item,'error'));
    result.warnings.forEach(item => render(item,'review'));
    return result;
  }
  host.replaceChildren(panel);
  draw();
  focusTitle(panel.firstElementChild);
  report('');
}

async function showList() {
  const [records,drafts] = await Promise.all([store.list(),store.drafts()]);
  const panel = section('病例列表');
  const search = node('input');
  search.placeholder = '输入病例编号';
  search.setAttribute('aria-label','查找病例');
  const rows = node('div');
  const update = () => {
    rows.replaceChildren();
    for (const record of records.filter(r => r.case_no.toLowerCase().includes(search.value.trim().toLowerCase()))) {
      const row = node('div',undefined,'panel');
      row.append(node('p',record.case_no + ' · ' + (record.encounter.chief_complaint.join('、') || '未记录主诉')));
      row.append(button('编辑 ' + record.case_no,safe(async () => {
        const latest = await store.get(record.case_no);
        if (!latest) throw new Error('病例已不存在，请刷新');
        start(latest,latest);
      })),button('导出 ' + record.case_no,safe(() => download(record))),
      button('删除 ' + record.case_no,safe(async () => {
        if (!confirm('确认删除此虚构病例？建议先导出。')) return;
        await store.remove(record.case_no); await showList();
      })));
      rows.append(row);
    }
  };
  search.oninput = update;
  update();
  panel.append(search,rows);
  const draftPanel = section('本机草稿');
  for (const draft of drafts) draftPanel.append(button('继续草稿 ' + draft.record.case_no,() => start(draft.record,draft.original,draft.key)));
  const samples = section('交付包虚构病例');
  for (const sample of sampleCases) samples.append(button(sample.case_no,safe(async () => {
    const existing = await store.get(sample.case_no);
    start(existing ?? sample,existing);
  })));
  const imports = section('导入虚构病例');
  const file = node('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.setAttribute('aria-label','选择仅含虚构病例的文件');
  file.onchange = safe(async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected || !confirm('确认仅含虚构病例及合成影像？')) return;
    const data = JSON.parse(await selected.text());
    const records = data.cases ?? (Array.isArray(data) ? data : [data]);
    if (records.some(row => row.schema_version !== '1.3.2')) throw new Error('旧数据请先使用随附迁移工具生成独立备份与转换文件');
    await store.import(records); await showList(); report('导入完成');
  });
  imports.append(file);
  host.replaceChildren(panel,draftPanel,imports,samples);
  editor = null;
  focusTitle(panel.firstElementChild);
}
newButton.onclick = safe(async () => {
  if (!mayLeave()) return;
  const date = new Date().toISOString().slice(0,10);
  const prefix = 'OHAI-' + date.replaceAll('-','') + '-';
  const used = new Set([...(await store.list()), ...(await store.drafts()).map(x => x.record), ...sampleCases].map(x => x.case_no));
  const n = Array.from({ length:999 },(_,i) => prefix + String(i+1).padStart(3,'0')).find(id => !used.has(id));
  if (!n) throw new Error('当日病例编号已用完');
  const suffix = crypto.randomUUID();
  start({ schema_version:'1.3.2',case_no:n,visit_date:date,patient:{ patient_id:'P-OHAI-' + suffix, patient_pseudonym:'模拟病例' },
    encounter:{ encounter_id:'E-OHAI-' + suffix, visit_date:date, case_status:'DRAFT', chief_complaint:[], clinical_diagnosis:[], diagnosis_records:[] },
    dentition:{}, teeth:[], follow_ups:[] });
});
listButton.onclick = safe(async () => { if (mayLeave()) { await showList(); report(''); } });
newButton.disabled = listButton.disabled = false;
await showList();
report('');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => report('离线缓存未就绪，请保持联网。' + error.message));
