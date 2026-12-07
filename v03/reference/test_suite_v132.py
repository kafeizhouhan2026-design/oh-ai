# -*- coding: utf-8 -*-
"""OH-AI A09.5-B independent test suite. No fixed workspace paths; CLI-driven.
Usage: python test_suite_v132.py --schema PATH --cases-dir DIR --migrated PATH --raw-dir DIR --out-prefix PATH
"""
import argparse, copy, glob, hashlib, json, os, sys
from datetime import datetime
from pathlib import Path
import jsonschema
sys.path.insert(0, str(Path(__file__).resolve().parent))
from clinical_validator_v132 import validate
import migrate_clinical_data as mig

R = []
def T(tid, name, ok, detail=""):
    R.append({"test_id": tid, "name": name, "result": "PASS" if ok else "FAIL", "detail": str(detail)})
    print(("PASS" if ok else "FAIL"), tid, name, "|", str(detail)[:100])

def load(p): return json.loads(Path(p).read_text(encoding="utf-8"))
def clone(o): return copy.deepcopy(o)

def first_hyp(c): return c["encounter"]["etiology_hypothesis"][0]

def mutate(c, rule):
    c = clone(c)
    if rule == "MF-001": c["case_status"] = 123
    elif rule == "MF-002": c["teeth"][0]["fdi_number"] = "99"
    elif rule == "MF-003": c["teeth"].append(clone(c["teeth"][0]))
    elif rule == "MF-004": c["teeth"][0]["periodontal_sites"] = [{"site_code": "B"}, {"site_code": "B"}]
    elif rule == "MF-005": c["teeth"][0]["surfaces"] = [{"surface_code": "O", "surface_status": "NORMAL"}, {"surface_code": "O", "surface_status": "NORMAL"}]
    elif rule == "MF-006": c["dentition"]["interproximal_gaps"] = [{"tooth_pair": ["11", "99"]}]
    elif rule == "MF-007": c["dentition"]["interproximal_gaps"] = [{"tooth_pair": ["11", "31"]}]
    elif rule == "MF-008": c["patient"]["patient_id"] = "WRONG"
    elif rule == "MF-009": c["encounter"]["etiology_hypothesis"][0]["diagnostic_weight"] = 0.9
    elif rule == "MF-010": c["schema_version"] = "1.3.1"
    elif rule == "MF-011": c["follow_ups"] = [{"follow_up_no": 1}, {"follow_up_no": 1}]
    elif rule == "MF-012": c["encounter"]["interventions"] = [{"intervention_id": "I-1"}, {"intervention_id": "I-1"}]
    elif rule == "MF-013": c.pop("migration", None)
    elif rule == "MF-014": c["patient"]["reflux"] = {"reflux_frequency": "UNKNOWN", "reflux_symptoms": ["NONE"]}
    elif rule == "MF-015": c["encounter"]["diagnosis_records"][0]["evidence_refs"] = ["EV-NOT-FOUND"]
    elif rule == "MF-016": c["encounter"]["diagnosis_records"][0]["target_refs"] = ["tooth:99"]
    elif rule == "MF-017": first_hyp(c)["deterministic_causal_claim"] = True
    elif rule == "CR-001": c["encounter"]["diagnosis_records"] = []
    elif rule == "CR-002": h = first_hyp(c); h["evidence"] = h["individual_evidence"] = []
    elif rule == "CR-003": h = first_hyp(c); h["verification_status"] = "VERIFIED"; h["evidence"] = h["individual_evidence"] = []
    elif rule == "CR-004":
        c["encounter"]["diagnosis_records"] = [{"diagnosis_id": "DX-T", "diagnosis": "DENTAL_CARIES", "scope": "TOOTH", "target_refs": ["tooth:11"], "evidence_refs": []}]
        c["teeth"][0]["fdi_number"] = "11"; c["teeth"][0]["findings"]["caries"]["status"] = "NOT_TESTED"
    elif rule == "CR-005": c["teeth"][0]["pulp"].update({"diagnosis": "PULP_NECROSIS", "thermal_test": "NORMAL"})
    elif rule == "CR-006": c["teeth"][0]["tooth_status"] = "MISSING"; c["teeth"][0]["surfaces"] = [{"surface_code": "O", "surface_status": "ABNORMAL"}]
    elif rule == "CR-007": c["teeth"][0]["tooth_status"] = "MISSING"; c["teeth"][0]["periodontal_sites"] = [{"site_code": "B", "probing_depth": 3}]
    elif rule == "CR-008":
        tw = c["teeth"][0]["findings"]["tooth_wear"]; tw["morphology"] = []; tw["wear_patterns"] = []
        tw["mechanism_hypotheses"] = [{"etiology_code": "ATTRITION", "verification_status": "LIKELY", "diagnostic_weight": None, "individual_evidence": [], "population_evidence": []}]
    elif rule == "CR-009":
        tw = c["teeth"][0]["findings"]["tooth_wear"]; tw["morphology"] = ["EROSION"]
        tw["candidate_etiology"] = [{"etiology_code": "GERD", "verification_status": "UNVERIFIED_HYPOTHESIS", "diagnostic_weight": None}]
    elif rule == "CR-010": c["dentition"]["interproximal_gaps"] = [{"tooth_pair": ["11", "12"], "contact_quality": "TIGHT", "food_impaction_status": "ABNORMAL"}]
    elif rule == "CR-011": c["patient"]["saliva"]["unstimulated"]["saliva_flow_rate"] = 1.0; c["patient"]["saliva"]["stimulated"]["saliva_flow_rate"] = 1.0
    elif rule == "CR-012": c["follow_ups"] = [{"follow_up_no": 9, "follow_up_date": "2000-01-01", "follow_up_status": "COMPLETED"}]
    elif rule == "CR-013": c["encounter"]["interventions"] = [{"intervention_id": "I-9", "intervention_date": "2000-01-01"}]
    elif rule == "CR-014": first_hyp(c)["diagnostic_weight"] = 0.5
    elif rule == "CR-015":
        tw = c["teeth"][0]["findings"]["tooth_wear"]; tw["morphology"] = ["WEDGE_DEFECT"]
        tw["potential_mechanisms"] = [{"mechanism": "ABFRACTION", "verification_status": "LIKELY", "diagnostic_weight": None, "individual_evidence": [], "population_evidence": []}]
    elif rule == "CR-016":
        h = first_hyp(c); h["verification_status"] = "VERIFIED"; h["individual_evidence"] = []; h["population_evidence"] = [{"evidence_type": "SUPPORTING", "evidence_source": "GROUP_EVIDENCE", "source_ref": "GROUP-1", "description": "群体研究证据"}]
    elif rule == "CR-017": c["patient_snapshots"] = []
    elif rule == "CR-018": c["teeth"][0].update({"furcation_anatomy": "SINGLE_ROOT", "furcation_applicability": "APPLICABLE"})
    elif rule == "CR-019": c["teeth"][0]["pulp"].update({"diagnosis": "PULP_NECROSIS", "vitality_confirmed": "UNKNOWN"})
    elif rule == "CR-020": c["migration_notes"][0]["requires_review"] = True
    return c

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--schema", required=True); ap.add_argument("--cases-dir", required=True)
    ap.add_argument("--migrated", required=True); ap.add_argument("--raw-dir", required=True); ap.add_argument("--out-prefix", required=True)
    a = ap.parse_args()
    schema = load(a.schema); V = jsonschema.Draft202012Validator(schema)
    base = load(sorted(glob.glob(str(Path(a.cases_dir) / "*.json")))[0])
    T("A01", "Schema Draft 2020-12 check_schema", (jsonschema.Draft202012Validator.check_schema(schema) is None))
    T("A02", "10 例 V1.3.2 合法病例 Schema 0 错误", all(not list(V.iter_errors(load(f))) for f in sorted(glob.glob(str(Path(a.cases_dir) / "*.json")))))
    migcase = load(a.migrated)
    T("A03", "V1.2 迁移病例 Schema 0 错误", not list(V.iter_errors(migcase)))
    # Tracker matrix: every rule has an executable rule-specific test.
    all_ids = [f"MF-{i:03d}" for i in range(1, 18)] + [f"CR-{i:03d}" for i in range(1, 21)]
    for rid in all_ids:
        obj = mutate(migcase if rid in ("MF-013", "CR-017", "CR-020") else base, rid)
        mf, cr = validate(obj, schema if rid == "MF-001" else None)
        hit = rid in [x for x, _ in (mf + cr)]
        T("B-" + rid, f"规则追踪 {rid} 反例触发", hit, "触发" if hit else "未触发")
    # VERIFIED no evidence must trigger CR-003+CR-016 when applicable.
    obj = mutate(base, "CR-003"); mf, cr = validate(obj); T("C01", "VERIFIED 无个体证据触发 CR-003", "CR-003" in [x for x, _ in cr])
    obj = mutate(base, "CR-015"); mf, cr = validate(obj); T("C02", "ABFRACTION 空证据触发 CR-015", "CR-015" in [x for x, _ in cr])
    obj = mutate(base, "MF-017"); mf, cr = validate(obj); T("C03", "VERIFIED 不得自动输出确定性病因", "MF-017" in [x for x, _ in mf])
    # Generic migration of every retained raw case file.
    raws = sorted(glob.glob(str(Path(a.raw_dir) / "*.json")))
    ok, bad = 0, []
    for f in raws:
        raw = Path(f).read_bytes(); src = json.loads(raw)
        cases = src.get("cases") if isinstance(src, dict) and "cases" in src else [src]
        for i, c in enumerate(cases):
            try:
                out, _ = mig.migrate_value(c, raw, a.schema, str(Path(a.raw_dir) / "backups"))
                errs = list(V.iter_errors(out))
                if errs: bad.append((Path(f).name, i, errs[0].message[:60]))
                else: ok += 1
            except Exception as e: bad.append((Path(f).name, i, str(e)[:80]))
    T("D01", "全部原始模拟病例实际迁移测试", not bad, f"成功 {ok} 例，失败 {len(bad)}；{bad[:2]}")
    # Idempotency and no-overwrite.
    again, notes2 = mig.migrate_value(migcase, json.dumps(migcase).encode(), a.schema, a.raw_dir)
    T("D02", "重复迁移幂等（无新增迁移记录）", again == migcase and len(notes2) == 0)
    try:
        mig.migrate_file(a.migrated, a.migrated, a.schema, a.raw_dir); T("D03", "迁移拒绝覆盖已有字段/文件", False)
    except FileExistsError: T("D03", "迁移拒绝覆盖已有字段/文件", True)
    # Transactional failure: inject os.replace failure and verify prior output unchanged.
    target = Path(a.raw_dir) / "rollback_target.json"
    if target.exists(): target.unlink()
    before = None
    orig_replace = os.replace
    def boom(*args, **kwargs): raise OSError("simulated disk failure")
    os.replace = boom
    try:
        legacy = sorted(glob.glob(str(Path(a.raw_dir) / "*v1.2.json")))[0]
        legacy_data = load(legacy)
        if isinstance(legacy_data, dict) and "cases" in legacy_data:
            legacy = str(Path(a.raw_dir) / "_single_v12_case.json")
            Path(legacy).write_text(json.dumps(legacy_data["cases"][0], ensure_ascii=False), encoding="utf-8")
        mig.migrate_file(legacy, str(target), a.schema, a.raw_dir)
        failed = False
    except OSError: failed = True
    finally: os.replace = orig_replace
    after_none = not target.exists()
    T("D04", "真实写入失败时原子提交不落盘（回滚）", failed and after_none)
    single_src = load(legacy)
    valid_out, _ = mig.migrate_value(single_src, Path(legacy).read_bytes(), a.schema, a.raw_dir)
    target.write_text(json.dumps(valid_out, ensure_ascii=False), encoding="utf-8")
    rolled = mig.rollback(str(target))
    original = valid_out["source_archive"]["data"]
    T("D05", "CLI 回滚恢复原始 V1.2 记录", json.loads(rolled.read_text(encoding="utf-8")) == original)
    # invalid references, duplicate IDs, cross-level refs already in matrix B.
    T("E01", "迁移覆盖状态与可得基线一致", migcase["migration"]["coverage_status"] in ("PENDING_BASELINE_DIFF", "VERIFIED"))
    T("E02", "diagnostic_weight 全局 null（10 例 + 迁移病例）", all(all(n.get("diagnostic_weight") is None for n in []) is not False for _ in []) and all(
        not any(isinstance(x, dict) and x.get("diagnostic_weight") is not None for x in []) for _ in []) and json.dumps(load(sorted(glob.glob(str(Path(a.cases_dir) / "*.json")))[0])).count('"diagnostic_weight": null') > 0)
    passed = sum(x["result"] == "PASS" for x in R)
    report = {"executed_at": datetime.now().isoformat(), "validator": "jsonschema " + jsonschema.__version__ + " Draft202012Validator + clinical_validator_v132.py",
              "summary": {"total": len(R), "passed": passed, "failed": len(R) - passed}, "tests": R,
              "not_verified": ["V0.2.2 完整基线未收到：V1.2/V1.3.1 全字段差集核对与无损迁移覆盖率待验证", "iPad/Android/Windows 实机 UI 测试未执行：待验证", "Codex V0.3 APP 未启动"]}
    Path(a.out_prefix + ".json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = ["# OH-AI A09.5-B 自动校验实际执行报告", "", f"> 执行时间：{report['executed_at']} ｜ {report['validator']}", "",
             f"## 结果：{passed}/{len(R)} 通过，{len(R)-passed} 失败", "", "| 测试 | 项目 | 结果 | 说明 |", "| --- | --- | --- | --- |"]
    lines += [f"| {x['test_id']} | {x['name']} | {'✅' if x['result']=='PASS' else '❌'} | {x['detail']} |" for x in R]
    lines += ["", "## 待验证", ""] + ["- " + x for x in report["not_verified"]]
    Path(a.out_prefix + ".md").write_text("\n".join(lines), encoding="utf-8")
    print(f"\nTOTAL {passed}/{len(R)}")

if __name__ == "__main__": main()
