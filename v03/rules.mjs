import { validate } from '../validation.mjs';

const fdi = /^[1-4][1-8]$/;
const arch = code => /[12]/.test(code[0]) ? 'UPPER' : 'LOWER';
const groups = { DENTAL_CARIES: 'caries', PERIODONTAL_DISEASE: 'periodontal', FOOD_IMPACTION: 'food_impaction',
  DENTIN_HYPERSENSITIVITY: 'sensitivity', TOOTH_SENSITIVITY: 'sensitivity', TOOTH_WEAR: 'tooth_wear',
  TOOTH_LOSS: 'tooth_loss', MALOCCLUSION: 'malocclusion' };
const evidenceKeys = ['evidence', 'individual_evidence', 'population_evidence'];
const inactive = ['NOT_TESTED', 'UNKNOWN', 'NOT_APPLICABLE', 'NORMAL'];
const usable = e => Boolean(e?.source_ref?.trim() && e?.description?.trim() &&
  !/TODO|TBD|PLACEHOLDER|LITERATURE_PENDING|文献待补|待补文献/i.test(e.source_ref));

export function adjacent(a, b) {
  if (!fdi.test(a) || !fdi.test(b) || a === b) return false;
  return (a[0] === b[0] && Math.abs(a[1] - b[1]) === 1) ||
    ['11-21', '31-41'].includes([a, b].sort().join('-'));
}

export function checkCase(schema, record, previous) {
  const errors = [], warnings = [];
  const add = (target, code, path, message) => {
    if (!target.some(item => item.code === code && item.path === path && item.message === message)) {
      target.push({ code, path, message });
    }
  };
  const M = (rule, path, msg) => add(errors, 'MF-' + rule, path, msg);
  const C = (rule, path, msg) => add(warnings, 'CR-' + rule, path, msg);
  function safetyLocks(value, path) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item,index) => safetyLocks(item,path + '[' + index + ']'));
      return;
    }
    if (Object.hasOwn(value,'diagnostic_weight') && value.diagnostic_weight !== null) {
      M('009',path,'诊断权重必须为空');
      if (value.verification_status !== 'VERIFIED') C('014',path,'诊断权重与核实状态不符');
    }
    if (value.deterministic_causal_claim === true) M('017',path,'禁止确定性个体病因声明');
    for (const [key,item] of Object.entries(value)) safetyLocks(item,path + '.' + key);
  }
  safetyLocks(record,'$');
  const structural = validate(schema, record);
  for (const message of structural) {
    const [path, ...parts] = message.split(' · ');
    M('001', path, parts.join(' · '));
    if (/\.fdi_number$/.test(path)) M('002',path,'牙位无效');
    if (/\.tooth_pair(?:\[\d+\])?$/.test(path)) M('006',path,'牙位对无效');
    if (/\.(patient_id|encounter_id)$/.test(path)) M('008',path,'患者或就诊编号格式不符');
    if (path === '$.schema_version') M('010',path,'数据版本不符');
  }
  if (structural.length) return { errors, warnings };
  const { patient, encounter, dentition, teeth, follow_ups: follow } = record;
  const ids = new Map();
  const unique = (entries, key, code, path, label) => {
    const seen = new Set();
    entries.forEach((row, index) => {
      if (seen.has(row[key])) M(code, path + '[' + index + ']', label + '重复');
      seen.add(row[key]);
    });
    return seen;
  };
  unique(teeth, 'fdi_number', '003', '$.teeth', '牙位');
  teeth.forEach((tooth, index) => {
    const path = '$.teeth[' + index + ']';
    ids.set(tooth.fdi_number, tooth);
    if (!fdi.test(tooth.fdi_number)) M('002', path, '牙位无效');
    unique(tooth.periodontal_sites ?? [], 'site_code', '004', path + '.periodontal_sites', '牙周位点');
    unique(tooth.surfaces ?? [], 'surface_code', '005', path + '.surfaces', '牙面');
    if (tooth.furcation_anatomy === 'SINGLE_ROOT' && tooth.furcation_applicability === 'APPLICABLE') C('018', path, '单根牙根分叉适用性待核实');
    const wear = tooth.findings.tooth_wear ?? {};
    const shape = wear.morphology?.length ? wear.morphology : wear.wear_patterns ?? [];
    for (const item of [...wear.mechanism_hypotheses ?? [], ...wear.potential_mechanisms ?? []]) {
      if (['VERIFIED','LIKELY'].includes(item.verification_status)) {
        if (!shape.length) C('008', path, '磨损机制需要对应客观形态');
        if ((item.mechanism ?? item.etiology_code) === 'ABFRACTION' &&
          !item.individual_evidence?.some(e => e.evidence_source === 'INDIVIDUAL_EVIDENCE' && usable(e))) C('015', path, '楔状缺损应力归因需要个体证据');
      }
    }
    const erosionRecorded = [...wear.mechanism_hypotheses ?? [], ...wear.potential_mechanisms ?? []]
      .some(item => (item.mechanism ?? item.etiology_code) === 'EROSION');
    if (erosionRecorded && wear.candidate_etiology?.some(item => item.etiology_code === 'GERD' &&
        (item.verification_status ?? 'UNVERIFIED_HYPOTHESIS') === 'UNVERIFIED_HYPOTHESIS')) C('009', path, '反流与酸蚀关联待核实');
    if (tooth.pulp?.diagnosis === 'PULP_NECROSIS') {
      if (tooth.pulp.thermal_test === 'NORMAL') C('005', path, '牙髓诊断与冷热检查结果冲突');
      if (['UNKNOWN','NOT_TESTED'].includes(tooth.pulp.vitality_confirmed)) C('019', path, '感觉检查与血供活力须分别核实');
    }
    if (tooth.tooth_status === 'MISSING') {
      if (tooth.surfaces?.some(row => !inactive.slice(0,3).includes(row.surface_status))) C('006', path, '缺失牙的牙面记录需复核');
      if (tooth.periodontal_sites?.length) C('007', path, '缺失牙的牙周位点记录需复核');
    }
  });
  const gapPairs = new Set();
  for (const [index, gap] of (dentition.interproximal_gaps ?? []).entries()) {
    const path = '$.dentition.interproximal_gaps[' + index + ']';
    const [a,b] = gap.tooth_pair;
    if (!fdi.test(a) || !fdi.test(b) || a === b) M('006', path, '牙位对无效');
    const pair = [a,b].sort().join('-');
    if (gapPairs.has(pair)) M('006', path, '邻接牙位对重复');
    gapPairs.add(pair);
    const between = (code, first, last) => {
      const order = first === 'UPPER' ? '18 17 16 15 14 13 12 11 21 22 23 24 25 26 27 28' : '48 47 46 45 44 43 42 41 31 32 33 34 35 36 37 38';
      const positions = order.split(' ');
      const ends = last.map(x => positions.indexOf(x)).sort((x,y) => x-y);
      const at = positions.indexOf(code);
      return at > ends[0] && at < ends[1];
    };
    const clinical = gap.adjacency_kind === 'CLINICAL' && gap.adjacency_evidence?.trim() &&
      fdi.test(a) && fdi.test(b) && a !== b && arch(a) === arch(b) &&
      [a,b].every(code => ['PRESENT','IMPLANT'].includes(ids.get(code)?.tooth_status)) &&
      !teeth.some(tooth => ['PRESENT','IMPLANT'].includes(tooth.tooth_status) && between(tooth.fdi_number, arch(a), [a,b]));
    if (!ids.has(a) || !ids.has(b) || !(gap.adjacency_kind === 'CLINICAL' ? clinical : adjacent(a,b))) M('007', path, '核对牙位存在、邻接类型及实际邻接依据');
    if (gap.food_impaction_status === 'ABNORMAL' && gap.contact_quality === 'TIGHT') C('010', path, '嵌塞与紧密邻接记录需核实');
  }
  if (!/^P-OHAI-[\w.-]+$/.test(patient.patient_id) || !/^E-OHAI-[\w.-]+$/.test(encounter.encounter_id)) M('008', '$', '患者或就诊编号格式不符');
  if (record.schema_version !== '1.3.2') M('010', '$.schema_version', '数据版本不符');
  unique(follow,'follow_up_no','011','$.follow_ups','随访编号');
  const interventions = encounter.interventions ?? [];
  const interventionIds = unique(interventions,'intervention_id','012','$.encounter.interventions','干预编号');
  const evidence = [];
  const hypotheses = [];
  function walk(value, path, insideArchive = false) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach((item,index) => walk(item,path + '[' + index + ']',insideArchive)); return; }
    if (!insideArchive && Object.hasOwn(value,'verification_status')) hypotheses.push([value,path]);
    for (const [key,item] of Object.entries(value)) {
      if (['migration_notes','validation_warnings','patient_snapshots'].includes(key)) continue;
      if (!insideArchive && evidenceKeys.includes(key) && Array.isArray(item)) evidence.push(...item);
      walk(item,path + '.' + key,insideArchive || key === 'source_archive');
    }
  }
  walk(record,'$');
  const evidenceIds = unique(evidence.filter(item => item.evidence_id),'evidence_id','015','$','证据编号');
  for (const [item,path] of hypotheses) {
    const individual = item.individual_evidence?.filter(e => e.evidence_source === 'INDIVIDUAL_EVIDENCE' && usable(e)) ?? [];
    if (!individual.length) C('002',path,'病因假设缺少个体证据');
    if (item.verification_status === 'VERIFIED' && !individual.some(e => e.evidence_type === 'SUPPORTING')) {
      C('003',path,'已核实状态需要可追溯的个体支持证据');
      M('015',path,'缺少个体支持证据，不能保存为已核实');
    }
    if (['LIKELY','VERIFIED'].includes(item.verification_status) && !individual.length &&
       item.population_evidence?.some(usable)) C('016',path,'群体证据不能替代个体证据');
    if (item.evidence_refs?.some(id => !evidenceIds.has(id))) M('015',path,'证据引用不存在');
  }
  const migration = record.migration;
  if ((record.migration_notes?.length && (!migration?.backup_ref || !migration.rollback_available)) ||
      (migration && !record.source_archive)) M('013','$.migration','迁移元数据或原始备份不完整');
  if (patient.reflux?.reflux_frequency === 'UNKNOWN' && patient.reflux.reflux_symptoms?.includes('NONE')) M('014','$.patient.reflux','反流未知不能记录为无症状');
  const definitions = { TOOTH: 'tooth', SURFACE: 'surface', PERIODONTAL_SITE: 'perio_site' };
  for (const [index,d] of (encounter.diagnosis_records ?? []).entries()) {
    const path = '$.encounter.diagnosis_records[' + index + ']';
    if (d.evidence_refs.some(id => !evidenceIds.has(id))) M('015',path,'诊断证据引用不存在');
    for (const ref of d.target_refs) {
      if (['DENTITION','PATIENT'].includes(d.scope)) {
        if (ref !== d.scope) M('016',path,'诊断目标与范围不符');
        continue;
      }
      const match = /^(tooth|surface|perio_site):([1-4][1-8])(?:\.([A-Z]+))?$/.exec(ref);
      const target = match && ids.get(match[2]);
      const resolved = target && definitions[d.scope] === match[1] &&
        (match[1] === 'tooth' ? !match[3] : match[1] === 'surface'
          ? target.surfaces?.some(row => row.surface_code === match[3])
          : target.periodontal_sites?.some(row => row.site_code === match[3]));
      if (!resolved) { M('016',path,'诊断目标不存在或与范围不符'); continue; }
      const status = target.findings?.[groups[d.diagnosis]]?.status;
      if (inactive.includes(status)) C('001',path,'诊断与检查状态需核实');
      if (status === 'NOT_TESTED' && d.diagnosis !== 'NONE') C('004',path,'诊断目标尚未检查');
    }
  }
  if (encounter.clinical_diagnosis.some(item => !(encounter.diagnosis_records ?? []).some(row => row.diagnosis === item))) C('001','$.encounter','历史诊断缺少明确目标，不应用于全口牙位');
  const u = patient.saliva?.unstimulated?.saliva_flow_rate;
  if (u != null && u === patient.saliva?.stimulated?.saliva_flow_rate) C('011','$.patient.saliva','两种唾液采集的流率相同，请核实');
  const visit = encounter.visit_date ?? record.visit_date;
  follow.forEach((row,index) => {
    if (row.related_intervention_ids?.some(id => !interventionIds.has(id))) M('015','$.follow_ups[' + index + ']','随访所引用的干预不存在');
    if (row.follow_up_status === 'COMPLETED' && visit && row.follow_up_date < visit) C('012','$.follow_ups[' + index + ']','随访日期早于就诊');
  });
  interventions.forEach((row,index) => {
    if (visit && row.intervention_date < visit) C('013','$.encounter.interventions[' + index + ']','干预日期早于就诊');
  });
  if ((migration && !record.patient_snapshots?.length) ||
      (previous && JSON.stringify(previous.patient) !== JSON.stringify(patient) &&
       (record.patient_snapshots?.length ?? 0) <= (previous.patient_snapshots?.length ?? 0))) C('017','$.patient','患者资料修改或迁移缺少历史快照');
  if (record.migration_notes?.some(note => note.requires_review)) C('020','$.migration_notes','存在待核实的历史转换记录');
  return { errors, warnings };
}
