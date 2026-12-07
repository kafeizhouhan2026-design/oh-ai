import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adjacent, checkCase } from '../v03/rules.mjs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const schema = read('../v03/schema.json');
const cases = read('../v03/fixtures/cases.json');
const base = cases.find(record => !record.migration);
for (const record of cases) assert.deepEqual(checkCase(schema,record).errors,[],record.case_no);
assert.ok(adjacent('11','21') && adjacent('41','31'));
assert.ok(!adjacent('11','41') && !adjacent('12','21'));
const clone = () => structuredClone(base);
const errors = value => checkCase(schema,value).errors.map(x => x.code);
const withGap = (pair, type, explanation) => {
  const record = clone();
  record.teeth = pair.map(fdi_number => ({ fdi_number, tooth_status:'PRESENT',findings:{} }));
  record.encounter.diagnosis_records = [];
  record.dentition.interproximal_gaps = [{ gap_id:'test',tooth_pair:pair,adjacency_kind:type,
    ...(explanation ? { adjacency_evidence:explanation } : {}) }];
  return record;
};
assert.deepEqual(errors(withGap(['11','21'],'ANATOMICAL')),[]);
assert.deepEqual(errors(withGap(['31','41'],'ANATOMICAL')),[]);
assert.ok(errors(withGap(['11','41'],'ANATOMICAL')).includes('MF-007'));
assert.ok(errors(withGap(['12','21'],'CLINICAL')).includes('MF-007'));
const clinical = withGap(['12','21'],'CLINICAL','模拟检查观察到邻接');
assert.deepEqual(errors(clinical),[]);
clinical.teeth.push({ fdi_number:'11',tooth_status:'PRESENT',findings:{} });
assert.ok(errors(clinical).includes('MF-007'));
const proof = clone();
proof.encounter.etiology_hypothesis = [{ hypothesis:'虚构待验证假设', basis:'模拟检验',
  verification_status:'VERIFIED', diagnostic_weight:null, etiology_category:'INDIVIDUAL_HYPOTHESIS',
  evidence:[], individual_evidence:[], population_evidence:[] }];
assert.ok(errors(proof).includes('MF-015'));
proof.encounter.etiology_hypothesis[0].individual_evidence.push({
  evidence_id:'EV-SYNTHETIC',evidence_type:'SUPPORTING',evidence_source:'INDIVIDUAL_EVIDENCE',
  source_ref:'PLACEHOLDER',description:'模拟检查', recorded_by:'模拟记录员',recorded_at:'2026-12-07T00:00:00Z',
});
assert.ok(errors(proof).includes('MF-015'));
proof.encounter.etiology_hypothesis[0].individual_evidence[0].source_ref = '模拟检查-001';
assert.deepEqual(errors(proof),[]);
proof.encounter.etiology_hypothesis[0].diagnostic_weight = 1;
assert.ok(errors(proof).includes('MF-009'));
const diagnoses = clone();
diagnoses.encounter.diagnosis_records = [{diagnosis_id:'DX-1',diagnosis:'DENTAL_CARIES',
  scope:'PATIENT',target_refs:['DENTITION'],evidence_refs:[]}];
assert.ok(errors(diagnoses).includes('MF-016'));
diagnoses.encounter.diagnosis_records[0].target_refs = ['PATIENT'];
assert.deepEqual(errors(diagnoses),[]);
const historical = cases.filter(x => x.migration);
assert.ok(historical.some(r => r.follow_ups.some(f => f.follow_up_status === 'UNKNOWN')));
assert.ok(historical.every(r => r.migration.coverage_status === 'VERIFIED'));
console.log('20 schema/clinical records; midline, clinical adjacency, evidence gate, weight, scope and unknown follow-up assertions passed');
