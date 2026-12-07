import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkCase } from '../v03/rules.mjs';
const schema = JSON.parse(readFileSync(new URL('../v03/schema.json',import.meta.url)));
const all = JSON.parse(readFileSync(new URL('../v03/fixtures/cases.json',import.meta.url)));
const baseline = {
  schema_version:'1.3.2', case_no:'OHAI-20261207-001', visit_date:'2026-12-07',
  patient:{patient_id:'P-OHAI-TEST',patient_pseudonym:'模拟'},
  encounter:{encounter_id:'E-OHAI-TEST',chief_complaint:[],clinical_diagnosis:[],diagnosis_records:[]},
  dentition:{}, follow_ups:[],
  teeth:[{fdi_number:'16',tooth_status:'PRESENT',findings:{caries:{status:'ABNORMAL'}}}],
};
const dx = {diagnosis_id:'DX-1',diagnosis:'DENTAL_CARIES',scope:'TOOTH',target_refs:['tooth:16'],evidence_refs:[]};
const hyp = {hypothesis:'虚构假设',basis:'虚构依据',verification_status:'UNVERIFIED_HYPOTHESIS',diagnostic_weight:null};
const completeFollow = {follow_up_no:1,follow_up_date:'2026-12-07',follow_up_status:'COMPLETED'};
const i = {intervention_id:'I-1',intervention_type:'FOLLOW_UP_ONLY'};
const historical = all.find(item => item.migration);
const tests = [
  ['MF-001',r=>{r.dentition.present_teeth_count='错误';}],
  ['MF-002',r=>{r.teeth[0].fdi_number='99';}],
  ['MF-003',r=>{r.teeth.push(structuredClone(r.teeth[0]));}],
  ['MF-004',r=>{r.teeth[0].periodontal_sites=[{site_code:'B'},{site_code:'B'}];}],
  ['MF-005',r=>{r.teeth[0].surfaces=[{surface_code:'O',surface_status:'NORMAL'},{surface_code:'O',surface_status:'NORMAL'}];}],
  ['MF-006',r=>{r.dentition.interproximal_gaps=[{gap_id:'G',tooth_pair:['16','99']}];}],
  ['MF-007',r=>{r.dentition.interproximal_gaps=[{gap_id:'G',tooth_pair:['16','17']}];}],
  ['MF-008',r=>{r.patient.patient_id='错误';}],
  ['MF-009',r=>{r.encounter.etiology_hypothesis=[{...hyp,diagnostic_weight:1}];}],
  ['MF-010',r=>{r.schema_version='1.2';}],
  ['MF-011',r=>{r.follow_ups=[completeFollow,completeFollow];}],
  ['MF-012',r=>{r.encounter.interventions=[i,i];}],
  ['MF-013',r=>{r.migration_notes=historical.migration_notes;}],
  ['MF-014',r=>{r.patient.reflux={reflux_frequency:'UNKNOWN',reflux_symptoms:['NONE']};}],
  ['MF-015',r=>{r.encounter.diagnosis_records=[{...dx,evidence_refs:['MISSING']}];}],
  ['MF-016',r=>{r.encounter.diagnosis_records=[{...dx,scope:'DENTITION'}];}],
  ['MF-017',r=>{r.encounter.etiology_hypothesis=[{...hyp,deterministic_causal_claim:true}];}],
  ['CR-001',r=>{r.encounter.clinical_diagnosis=['DENTAL_CARIES'];}],
  ['CR-002',r=>{r.encounter.etiology_hypothesis=[hyp];}],
  ['CR-003',r=>{r.encounter.etiology_hypothesis=[{...hyp,verification_status:'VERIFIED'}];}],
  ['CR-004',r=>{r.encounter.diagnosis_records=[dx];r.teeth[0].findings.caries.status='NOT_TESTED';}],
  ['CR-005',r=>{r.teeth[0].pulp={status:'ABNORMAL',diagnosis:'PULP_NECROSIS',thermal_test:'NORMAL'};}],
  ['CR-006',r=>{r.teeth[0].tooth_status='MISSING';r.teeth[0].surfaces=[{surface_code:'O',surface_status:'ABNORMAL'}];}],
  ['CR-007',r=>{r.teeth[0].tooth_status='MISSING';r.teeth[0].periodontal_sites=[{site_code:'B'}];}],
  ['CR-008',r=>{r.teeth[0].findings.tooth_wear={status:'ABNORMAL',potential_mechanisms:[{mechanism:'ATTRITION',verification_status:'LIKELY'}]};}],
  ['CR-009',r=>{r.teeth[0].findings.tooth_wear={status:'ABNORMAL',potential_mechanisms:[{mechanism:'EROSION',verification_status:'UNVERIFIED_HYPOTHESIS'}],candidate_etiology:[{etiology_code:'GERD',etiology_label_zh:'胃食管反流',verification_status:'UNVERIFIED_HYPOTHESIS'}]};}],
  ['CR-010',r=>{r.teeth.push({fdi_number:'17',tooth_status:'PRESENT',findings:{}});r.dentition.interproximal_gaps=[{gap_id:'G',tooth_pair:['16','17'],contact_quality:'TIGHT',food_impaction_status:'ABNORMAL'}];}],
  ['CR-011',r=>{r.patient.saliva={stimulated:{saliva_flow_rate:1},unstimulated:{saliva_flow_rate:1}};}],
  ['CR-012',r=>{r.follow_ups=[{...completeFollow,follow_up_date:'2026-12-01'}];}],
  ['CR-013',r=>{r.encounter.interventions=[{...i,intervention_date:'2026-12-01'}];}],
  ['CR-014',r=>{r.encounter.etiology_hypothesis=[{...hyp,diagnostic_weight:1}];}],
  ['CR-015',r=>{r.teeth[0].findings.tooth_wear={status:'ABNORMAL',morphology:['WEDGE_DEFECT'],potential_mechanisms:[{mechanism:'ABFRACTION',verification_status:'LIKELY'}]};}],
  ['CR-016',r=>{r.encounter.etiology_hypothesis=[{...hyp,verification_status:'LIKELY',population_evidence:[{evidence_type:'SUPPORTING',evidence_source:'GROUP_EVIDENCE',source_ref:'模拟资料',description:'虚构研究'}]}];}],
  ['CR-017',r=>{r.patient.patient_pseudonym='修改后模拟';}],
  ['CR-018',r=>{Object.assign(r.teeth[0],{furcation_anatomy:'SINGLE_ROOT',furcation_applicability:'APPLICABLE'});}],
  ['CR-019',r=>{r.teeth[0].pulp={status:'ABNORMAL',diagnosis:'PULP_NECROSIS',vitality_confirmed:'UNKNOWN'};}],
  ['CR-020',r=>{Object.assign(r,{migration:historical.migration,source_archive:historical.source_archive,migration_notes:historical.migration_notes});}],
];
for (const [code,mutate] of tests) {
  const clean = checkCase(schema,baseline,baseline);
  assert.ok(![...clean.errors,...clean.warnings].some(issue=>issue.code===code),code+' clean');
  const altered = structuredClone(baseline);
  mutate(altered);
  const result = checkCase(schema,altered,baseline);
  const expected = code.startsWith('MF') ? result.errors : result.warnings;
  assert.ok(expected.some(issue=>issue.code===code),code + ' ' + JSON.stringify(result));
}
assert.equal(tests.length,37);
console.log('Browser logic: all 37 MF/CR rules have an executed positive and negative scenario');
