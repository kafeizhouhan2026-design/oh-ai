import { readFileSync, writeFileSync } from 'node:fs';
import { validate, validateCase } from '../validation.mjs';
import { upgrade11 } from '../migration.mjs';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const schema11 = read('schemas/clinical_data_schema_v1.1.json');
const schema12 = read('schemas/clinical_data_schema_v1.2.json');
const { cases } = read('fixtures/mock_cases_v1.1.json');
const upgraded = cases.map(record => {
  const originalErrors = validate(schema11, record);
  if (originalErrors.length) throw new Error(originalErrors.join('\n'));
  const result = upgrade11(record);
  const errors = validateCase(schema12, result);
  if (errors.length) throw new Error(record.case_no + '\n' + errors.join('\n'));
  return result;
});
writeFileSync(new URL('../fixtures/mock_cases_v1.2.json', import.meta.url), JSON.stringify({
  _meta: { schema_version: '1.2', source: 'mock_cases_v1.1.json', synthetic: true },
  cases: upgraded,
}, null, 2) + '\n');
