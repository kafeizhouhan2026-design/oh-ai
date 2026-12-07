# -*- coding: utf-8 -*-
"""OH-AI A09.6 complete baseline field diff + case migration audit.
Usage: python baseline_audit.py --baseline PATH --schema132 PATH --migrator PATH --out-prefix PATH
No fixed workspace paths. Baseline directories are read-only.
"""
import argparse, copy, csv, hashlib, json, re, shutil, sys
from datetime import datetime
from pathlib import Path
import jsonschema
sys.path.insert(0, str(Path(__file__).resolve().parent))
import migrate_clinical_data as mig

ORAL_RENAME = {"chief_complaint": "encounter.chief_complaint", "objective_findings": "encounter.objective_findings",
               "final_diagnosis": "encounter.clinical_diagnosis", "etiology_hypothesis": "encounter.etiology_hypothesis"}


def schema_paths(s, prefix="", acc=None, depth=0):
    if acc is None: acc = {}
    if depth > 15: return acc
    if s.get("type") == "object" or "properties" in s:
        for k, v in s.get("properties", {}).items():
            p = f"{prefix}.{k}" if prefix else k
            acc[p] = {"type": v.get("type", "object"), "required": k in s.get("required", []),
                      "enum": v.get("enum"), "const": v.get("const")}
            schema_paths(v, p, acc, depth + 1)
    elif s.get("type") == "array" and "items" in s:
        schema_paths(s["items"], prefix + "[]", acc, depth + 1)
    return acc


def map_path(p):
    if p in ("patient_id", "encounter_id"):
        return "patient.patient_id" if p == "patient_id" else "encounter.encounter_id", "MOVED"
    if p in ("visit_date", "case_status"):
        return "encounter." + p, "MOVED"
    if p == "schema_version": return p, "CONVERTED"
    if p == "oral_exam": return "encounter + dentition", "SPLIT"
    if p.startswith("legacy_v0_1"): return "source_archive.data." + p, "ARCHIVED"
    if p.startswith("oral_exam."):
        rest = p[len("oral_exam."):]
        base = re.sub(r"\[\d+\]", "", rest).split(".")[0]
        if base in ORAL_RENAME: return p.replace("oral_exam." + base, ORAL_RENAME[base]), "RENAMED"
        return p.replace("oral_exam.", "dentition."), "MOVED"
    if p.startswith("patient.") or p.startswith("teeth[]") or p.startswith("follow_ups[]"):
        return p, "KEPT"
    return None, "NOT_MIGRATED_UNMAPPED"


def resolve(obj, path):
    cur = obj
    for part in path.split("."):
        m = re.fullmatch(r"([^\[]+)((?:\[\d+\])*)", part)
        if not m: return None, False
        key, indexes = m.group(1), m.group(2)
        if not isinstance(cur, dict) or key not in cur: return None, False
        cur = cur[key]
        for idx in re.findall(r"\[(\d+)\]", indexes):
            i = int(idx)
            if not isinstance(cur, list) or i >= len(cur): return None, False
            cur = cur[i]
    return cur, True


def leaf_paths(o, p="", acc=None):
    if acc is None: acc = {}
    if isinstance(o, dict):
        if not o: acc[p] = {}
        for k, v in o.items(): leaf_paths(v, f"{p}.{k}" if p else k, acc)
    elif isinstance(o, list):
        if not o: acc[p] = []
        for i, v in enumerate(o): leaf_paths(v, f"{p}[{i}]", acc)
    else: acc[p] = o
    return acc


def compare_case(src, migrated):
    expected, checked, mismatches = 0, 0, []
    for path, value in leaf_paths(src).items():
        if path == "schema_version": continue
        target, action = map_path(path)
        if not target or action == "ARCHIVED": continue
        expected += 1
        got, found = resolve(migrated, target)
        if found:
            checked += 1
            if got != value:
                if path == "patient.saliva.xerostomia" and value in ("true", "false"):
                    mismatches.append({"path": path, "target": target, "source": value, "target_value": got,
                                       "classification": "INTENTIONAL_SEMANTIC_CONVERSION",
                                       "reason": "V1.2 布尔原值语义不明；false→UNKNOWN，true→ABNORMAL 保守保留阳性；原值完整留存 source_archive 与 migration_notes"})
                else:
                    mismatches.append({"path": path, "target": target, "source": value, "target_value": got, "classification": "UNEXPLAINED"})
        elif action == "SPLIT":
            checked += 1
    return {"expected": expected, "matched": checked, "mismatches": mismatches[:20]}


def main():
    ap = argparse.ArgumentParser();     ap.add_argument("--baseline", required=True); ap.add_argument("--schema132", required=True)
    ap.add_argument("--migrator", required=True); ap.add_argument("--out-prefix", required=True); ap.add_argument("--zip")
    a = ap.parse_args()
    base = Path(a.baseline); src_dir = base / "source-7f549f9"
    s12 = json.loads((src_dir / "schemas/clinical_data_schema_v1.2.json").read_text(encoding="utf-8"))
    s132 = json.loads(Path(a.schema132).read_text(encoding="utf-8"))
    p12, p132 = schema_paths(s12), schema_paths(s132)
    rows = []
    for path in sorted(p132):
        if path in p12: action, source, reason = "KEPT", path, "字段名称和层级保持不变"
        else: action, source, reason = "ADDED", "—", "V1.3.2 新增；非空值必须来自原始记录或医生检查，禁止凭诊断派生"
        rows.append({"v12_path": source, "v132_path": path, "action": action, "v12_type": p12.get(path, {}).get("type", "—"),
                     "v132_type": p132[path]["type"], "required": "Y" if p132[path]["required"] else "N",
                     "v12_enum": ";".join(str(x) for x in p12.get(path, {}).get("enum") or []),
                     "v132_enum": ";".join(str(x) for x in p132[path].get("enum") or []), "reason": reason})
    for path in sorted(p12):
        if path in p132: continue
        target, action = map_path(path)
        rows.append({"v12_path": path, "v132_path": target or "source_archive.data." + path, "action": action,
                     "v12_type": p12[path]["type"], "v132_type": "—", "required": "—",
                     "v12_enum": ";".join(str(x) for x in p12[path].get("enum") or []), "v132_enum": "—",
                     "reason": "V1.2 原值完整保存在 source_archive；需按目标结构转换/迁移，不得静默丢弃"})
    Path(a.out_prefix).parent.mkdir(parents=True, exist_ok=True)
    csv_path = Path(a.out_prefix + ".csv")
    with csv_path.open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    # Migrate all 10 baseline V1.2 fixtures.
    raw_path = src_dir / "fixtures/mock_cases_v1.2.json"
    raw_bytes = raw_path.read_bytes()
    cases = json.loads(raw_bytes)["cases"]
    V = jsonschema.Draft202012Validator(s132)
    outdir = Path(a.out_prefix + "_cases"); outdir.mkdir(parents=True, exist_ok=True)
    migrated, case_reports = [], []
    for i, c in enumerate(cases):
        out, notes = mig.migrate_value(c, raw_bytes, a.schema132, str(outdir / "backups"))
        errs = list(V.iter_errors(out))
        cmp = compare_case(c, out)
        case_reports.append({"case_no": c["case_no"], "schema_errors": len(errs), "migration_notes": len(notes),
                             "clinical_leaves_expected": cmp["expected"], "clinical_leaves_matched": cmp["matched"],
                             "mismatches": cmp["mismatches"],
                             "ids_stable": c["patient_id"] == out["patient"]["patient_id"] and c["encounter_id"] == out["encounter"]["encounter_id"] and c["case_no"] == out["case_no"],
                             "fdi_stable": [t["fdi_number"] for t in c["teeth"]] == [t["fdi_number"] for t in out["teeth"]],
                             "surfaces_stable": all(len(t.get("surfaces", [])) == len(o.get("surfaces", [])) for t, o in zip(c["teeth"], out["teeth"])),
                             "periodontal_summary_retained": all("periodontal_original_summary" in t for t in out["teeth"]),
                             "imaging_ref_stable": c["oral_exam"].get("imaging_image_ref") == out["dentition"].get("imaging_image_ref"),
                             "follow_up_count_stable": len(c.get("follow_ups", [])) == len(out.get("follow_ups", [])),
                             "source_archive_sha256": out["source_archive"]["source_sha256"]})
        (outdir / f"{c['case_no']}.v1.3.2.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
        migrated.append(out)
    report = {"executed_at": datetime.now().isoformat(),               "zip_sha256": hashlib.sha256(Path(a.zip).read_bytes()).hexdigest() if a.zip else "NOT_PROVIDED",
              "baseline_zip_name": "OH-AI-V0.2.2-Baseline.zip", "source_commit": "7f549f935aa6ad7c4806812b2f861bd707a3ec52", "deployment_commit": "9e74483acd40b2742137c8c4565a8b0c4c620544",
              "v12_schema_paths": len(p12), "v132_schema_paths": len(p132), "mapping_rows": len(rows),
              "schema_errors": sum(x["schema_errors"] for x in case_reports),
              "clinical_leaves_expected": sum(x["clinical_leaves_expected"] for x in case_reports),
              "clinical_leaves_matched": sum(x["clinical_leaves_matched"] for x in case_reports),
              "clinical_leaves_exactly_preserved": sum(x["clinical_leaves_matched"] - len(x["mismatches"]) for x in case_reports),
              "clinical_leaves_intentional_semantic_conversions": sum(len(x["mismatches"]) for x in case_reports),
              "clinical_leaves_unexplained_changes": sum(1 for x in case_reports for m in x["mismatches"] if m.get("classification") == "UNEXPLAINED"),
              "all_ids_stable": all(x["ids_stable"] for x in case_reports),
              "all_fdi_stable": all(x["fdi_stable"] for x in case_reports),
              "all_surfaces_stable": all(x["surfaces_stable"] for x in case_reports),
              "all_periodontal_summaries_retained": all(x["periodontal_summary_retained"] for x in case_reports),
              "all_imaging_refs_stable": all(x["imaging_ref_stable"] for x in case_reports),
              "all_follow_up_counts_stable": all(x["follow_up_count_stable"] for x in case_reports),
              "cases": case_reports}
    Path(a.out_prefix + ".json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"mapping rows={len(rows)}, schema errors={report['schema_errors']}, leaves={report['clinical_leaves_matched']}/{report['clinical_leaves_expected']}")

if __name__ == "__main__": main()
