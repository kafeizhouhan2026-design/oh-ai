import { CaseRepository } from '../repository.mjs';
import { checkCase } from './rules.mjs';

export async function openStore(schema, name = 'ohai-v03-simulation') {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const cases = request.result.createObjectStore('cases', { keyPath: 'case_no' });
      cases.createIndex('encounter_id', 'encounter.encounter_id', { unique: true });
      request.result.createObjectStore('drafts', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('请关闭其他旧窗口后重试'));
  });
  db.onversionchange = () => db.close();
  const repo = new CaseRepository(schema, db);
  return {
    list: () => repo.list(),
    drafts: () => repo.listDrafts(),
    get: key => repo.get(key),
    draft: (record, original, key) => repo.saveDraft(record, original, key),
    remove: key => repo.remove(key),
    removeDraft: key => repo.removeDraft(key),
    async save(record, original, draftKey) {
      const snapshot = structuredClone(record);
      const result = checkCase(schema, snapshot, original);
      if (result.errors.length) throw new Error(result.errors[0].message);
      if (snapshot.encounter.case_status === 'DRAFT') snapshot.encounter.case_status = 'SAVED';
      const properties = schema.properties.validation_warnings.items.properties;
      snapshot.validation_warnings = result.warnings.map(x => ({
        rule_id: x.code, severity: 'WARN', message_zh: x.message, field_path: x.path,
        ...(properties.generated_at ? { generated_at: new Date().toISOString() } : {}),
      }));
      if (original && (original.case_no !== snapshot.case_no ||
          original.patient.patient_id !== snapshot.patient.patient_id ||
          original.encounter.encounter_id !== snapshot.encounter.encounter_id)) {
        throw new Error('已保存的标识不可修改');
      }
      await new Promise((resolve, reject) => {
        const tx = repo.db.transaction(['cases','drafts'],'readwrite');
        const cases = tx.objectStore('cases');
        const current = cases.get(snapshot.case_no);
        let conflict = false;
        current.onsuccess = () => {
          if (JSON.stringify(current.result) !== JSON.stringify(original)) {
            conflict = true;
            tx.abort();
            return;
          }
          cases.put(snapshot);
          tx.objectStore('drafts').delete(draftKey);
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(conflict ? new Error('病例编号已占用或病例已在其他窗口修改，请重新打开') : tx.error);
      });
      return snapshot;
    },
    async import(records) {
      if (!Array.isArray(records) || !records.length) throw new Error('未找到要导入的病例');
      for (const record of records) {
        const result = checkCase(schema, record);
        if (result.errors.length) throw new Error(result.errors[0].message);
      }
      await repo.run('readwrite', store => {
        let request;
        for (const record of records) request = store.add(record);
        return request;
      });
    },
    export(record) {
      const result = checkCase(schema, record);
      if (result.errors.length) throw new Error(result.errors[0].message);
      return JSON.stringify(record, null, 2) + '\n';
    },
  };
}
