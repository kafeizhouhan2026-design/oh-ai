import { validateCase } from './validation.mjs';

export const legacyKey = 'ohai-demo-v1';
export class CaseRepository {
  constructor(schema, db) {
    this.schema = schema;
    this.db = db;
  }

  static async open(schema, name = 'ohai-v02') {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore('cases', { keyPath: 'case_no' });
        store.createIndex('encounter_id', 'encounter_id', { unique: true });
        store.createIndex('legacy_id', 'legacy_v0_1.id', { unique: true });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('请关闭旧标签页后重试'));
    });
    db.onversionchange = () => db.close();
    return new CaseRepository(schema, db);
  }

  async run(mode, action) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction('cases', mode);
      const request = action(transaction.objectStore('cases'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('存储操作已取消'));
    });
  }

  list() { return this.run('readonly', store => store.getAll()); }
  get(caseNo) { return this.run('readonly', store => store.get(caseNo)); }
  remove(caseNo) { return this.run('readwrite', store => store.delete(caseNo)); }

  async save(record, original) {
    const saved = structuredClone(record);
    const errors = validateCase(this.schema, saved);
    if (errors.length) throw new Error(errors.join('\n'));
    if (saved.case_status === 'DRAFT') saved.case_status = 'SAVED';
    if (!original) return this.run('readwrite', store => store.add(saved));
    const keys = ['case_no', 'encounter_id', 'patient_id'];
    if (keys.some(key => original[key] !== saved[key])) throw new Error('病例、患者及就诊编号不可修改');
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction('cases', 'readwrite');
      const store = tx.objectStore('cases');
      const request = store.get(saved.case_no);
      let conflict = false;
      request.onsuccess = () => {
        if (JSON.stringify(request.result) !== JSON.stringify(original)) {
          conflict = true;
          tx.abort();
        } else store.put(saved);
      };
      tx.oncomplete = () => resolve(saved.case_no);
      tx.onabort = () => reject(new Error(conflict ? '病例已在其他页面更改，请重新打开后编辑' : (tx.error?.message ?? '保存失败')));
    });
  }

  async exportJSON(caseNo) {
    const record = await this.get(caseNo);
    if (!record) throw new Error('未找到病例 ' + caseNo);
    const errors = validateCase(this.schema, record);
    if (errors.length) throw new Error(errors.join('\n'));
    return JSON.stringify(record, null, 2) + '\n';
  }

  async nextCaseNo(date, reserved = []) {
    const prefix = 'OHAI-' + date.replaceAll('-', '') + '-';
    const taken = new Set([...reserved, ...(await this.list()).map(record => record.case_no)]);
    for (let n = 1; n <= 999; n++) {
      const id = prefix + String(n).padStart(3, '0');
      if (!taken.has(id)) return id;
    }
    throw new Error('当天病例编号已用完');
  }
}
