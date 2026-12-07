# -*- coding: utf-8 -*-
"""OH-AI A09.6 final test runner. Re-runs the 50 A09.5-B tests and adds
baseline-integrity, diff and migration-specific tests. CLI paths only.
Usage: python test_suite_final.py --previous-suite PATH --python PATH \
  --schema PATH --cases-dir PATH --migrated PATH --raw-dir PATH \
  --baseline PATH --audit PATH --zip-sha EXPECTED --out-prefix PATH
"""
import argparse, copy, hashlib, json, subprocess, sys
from datetime import datetime
from pathlib import Path
import jsonschema
sys.path.insert(0, str(Path(__file__).resolve().parent))
import migrate_clinical_data as mig

R = []
def T(tid, name, ok, detail=""):
    R.append({"test_id": tid, "name": name, "result": "PASS" if ok else "FAIL", "detail": str(detail)})
    print(("PASS" if ok else "FAIL"), tid, name, "|", str(detail)[:120])

def load(p): return json.loads(Path(p).read_text(encoding="utf-8"))

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--previous-suite", required=True); ap.add_argument("--python", default=sys.executable)
    ap.add_argument("--schema", required=True); ap.add_argument("--cases-dir", required=True); ap.add_argument("--migrated", required=True)
    ap.add_argument("--raw-dir", required=True); ap.add_argument("--baseline", required=True); ap.add_argument("--audit", required=True)
    ap.add_argument("--zip-sha", required=True); ap.add_argument("--out-prefix", required=True)
    a = ap.parse_args()
    # 1. Re-run the exact 50-test suite and re-read the freshly written report.
    previous_report = str(Path(a.out_prefix + "_previous.json"))
    p = subprocess.run([a.python, a.previous_suite, "--schema", a.schema, "--cases-dir", a.cases_dir,
                        "--migrated", a.migrated, "--raw-dir", a.raw_dir, "--out-prefix", previous_report],
                       capture_output=True, text=True)
    ok = p.returncode == 0 and Path(previous_report + ".json").exists()
    prev = load(previous_report + ".json") if ok else {"summary": {"total": 0, "passed": 0}, "tests": []}
    T("P50", "重新执行 A09.5-B 原 50 项自动化测试", ok and prev["summary"]["total"] == 50 and prev["summary"]["failed"] == 0,
      f"{prev['summary']}")
    # 2. Baseline and field diff tests.
    audit = load(a.audit)
    T("F01", "基线 ZIP SHA-256 与提交材料一致", audit["zip_sha256"].lower() == a.zip_sha.lower(), audit["zip_sha256"])
    baseline_abs = str(Path(a.baseline).resolve())
    sums = Path(baseline_abs) / "SHA256SUMS.txt"
    p2 = subprocess.run(["sha256sum", "-c", str(sums)], cwd=baseline_abs, capture_output=True, text=True)
    T("F02", "基线包 SHA256SUMS 逐文件校验", p2.returncode == 0 and "FAILED" not in p2.stdout,
      f"rc={p2.returncode}; {p2.stdout.strip().splitlines()[-1] if p2.stdout.strip() else p2.stderr[:80]}")
    T("F03", "源码提交与部署提交、部署版本一致", audit["source_commit"].startswith("7f549f9") and audit["deployment_commit"].startswith("9e74483"))
    T("F04", "V1.2/V1.3.2 全字段差集已覆盖", audit["v12_schema_paths"] == 171 and audit["v132_schema_paths"] == 573 and audit["mapping_rows"] == 664)
    T("F05", "10 例基线病例迁移 0 Schema 错误", len(audit["cases"]) == 10 and audit["schema_errors"] == 0)
    T("F06", "412 个临床叶子字段逐字段比较无遗漏", audit["clinical_leaves_matched"] == audit["clinical_leaves_expected"] == 412)
    T("F07", "无无法解释的字段值变化", audit["clinical_leaves_unexplained_changes"] == 0,
      f"有意语义转换 {audit['clinical_leaves_intentional_semantic_conversions']} 项（xerostomia，原值保留）")
    T("F08", "患者ID/就诊ID/病例号稳定", audit["all_ids_stable"])
    T("F09", "牙位、牙面、牙周汇总与影像引用完整", audit["all_fdi_stable"] and audit["all_surfaces_stable"] and audit["all_periodontal_summaries_retained"] and audit["all_imaging_refs_stable"])
    T("F10", "随访历史数量保持", audit["all_follow_up_counts_stable"])
    cases_dir = Path(a.audit + "_cases")
    migrated_files = sorted(cases_dir.glob("*.v1.3.2.json"))
    no_positives = all(c["encounter"]["potential_etiology"] == [] and c["encounter"]["diagnosis_records"] == [] for c in (load(f) for f in migrated_files))
    T("F11", "无依据病因/诊断关联未被自动派生", no_positives)
    no_reflex_none = all(c["patient"]["reflux"].get("reflux_frequency") == "UNKNOWN" and "NONE" not in c["patient"]["reflux"].get("reflux_symptoms", []) for c in (load(f) for f in migrated_files))
    T("F12", "历史无反流记录未被默认迁移为 NONE", no_reflex_none)
    # diagnostic_weight globally null, recursive.
    def scan_weights(n):
        if isinstance(n, dict):
            if n.get("diagnostic_weight") is not None: return False
            return all(scan_weights(v) for v in n.values())
        if isinstance(n, list): return all(scan_weights(x) for x in n)
        return True
    schema_cases = [load(f) for f in Path(a.cases_dir).glob("*.json")]
    T("F13", "diagnostic_weight 全局 null；未生成确定性病因", all(scan_weights(c) for c in schema_cases + [load(f) for f in migrated_files]))
    # Re-run migration idempotency and transactional rollback against the real baseline.
    src_case = load(Path(a.baseline) / "source-7f549f9/fixtures/mock_cases_v1.2.json")["cases"][0]
    raw = (Path(a.baseline) / "source-7f549f9/fixtures/mock_cases_v1.2.json").read_bytes()
    one, _ = mig.migrate_value(src_case, raw, a.schema, str(cases_dir / "backups"))
    two, notes = mig.migrate_value(one, json.dumps(one).encode(), a.schema, str(cases_dir / "backups"))
    T("F14", "真实基线重复迁移幂等", one == two and notes == [])
    # Illegal data and cross-document consistency are covered by the 50-test suite; add explicit doc checks here.
    docs = [Path(a.baseline).parent.parent / "OH-AI" / "数据字典" / "OH-AI_Clinical_Data_Dictionary_V1.3.2.md"]
    # Fall back to schema sibling directory for portability when extracted package differs.
    docs = [p for p in docs if p.exists()] or [Path(a.schema).parent / "OH-AI_Clinical_Data_Dictionary_V1.3.2.md"]
    text = docs[0].read_text(encoding="utf-8") if docs and docs[0].exists() else ""
    T("F15", "字典/Schema/规则/Codex 一致性关键约束存在", all(k in text for k in ("diagnostic_weight", "source_archive", "PENDING_BASELINE_DIFF", "deterministic_causal_claim")))
    passed = sum(x["result"] == "PASS" for x in R)
    report = {"executed_at": datetime.now().isoformat(), "summary": {"test_rows": len(R), "passed": passed, "failed": len(R) - passed,
              "underlying_tests": prev["summary"]["total"] + len(R) - 1},
              "previous_50_summary": prev["summary"], "tests": R,
              "not_verified": ["三端实机 UI 测试未执行", "Codex V0.3 APP 开发未启动", "标准冻结须临床负责人最终审核"]}
    Path(a.out_prefix).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out_prefix + ".json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = ["# OH-AI A09.6 最终实际测试报告", "", f"> {report['executed_at']} ｜ 原 50 项：{prev['summary']} ｜ 总计：{passed}/{len(R)}", "",
             "| 测试 | 项目 | 结果 | 说明 |", "| --- | --- | --- | --- |"]
    lines += [f"| {x['test_id']} | {x['name']} | {'✅' if x['result']=='PASS' else '❌'} | {x['detail']} |" for x in R]
    lines += ["", "## 待验证/限制", ""] + ["- " + x for x in report["not_verified"]]
    Path(a.out_prefix + ".md").write_text("\n".join(lines), encoding="utf-8")
    print(f"\nTOTAL {passed}/{len(R)}")

if __name__ == "__main__": main()
