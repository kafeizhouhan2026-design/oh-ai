# -*- coding: utf-8 -*-
"""Upgrade the 10 retained V1.3.1 synthetic cases to V1.3.2 without changing
clinical facts. Adds explicit diagnosis targets and mechanism/evidence locks.
Usage: python prepare_cases_v132.py --input-dir DIR --output-dir DIR
"""
import argparse, copy, glob, json, os
from pathlib import Path

DIAG_TO_FINDING = {"DENTAL_CARIES": "caries", "PERIODONTAL_DISEASE": "periodontal", "FOOD_IMPACTION": "food_impaction",
                   "DENTIN_HYPERSENSITIVITY": "sensitivity", "TOOTH_WEAR": "tooth_wear", "TOOTH_LOSS": "tooth_loss", "MALOCCLUSION": "malocclusion"}


def upgrade(case):
    c = copy.deepcopy(case)
    c["schema_version"] = "1.3.2"
    enc = c["encounter"]
    # Ensure every evidence item is traceable; literals are not literature evidence.
    serial = 0
    def walk(n):
        nonlocal serial
        if isinstance(n, dict):
            if "evidence_source" in n:
                serial += 1
                n.setdefault("evidence_id", f"EV-{c['case_no']}-{serial:03d}")
                n.setdefault("recorded_by", "CLINICIAN")
                n.setdefault("recorded_at", "2026-12-07T00:00:00+00:00")
                ref = str(n.get("source_ref") or "")
                if not ref.strip() or any(x in ref.upper() for x in ("TODO", "TBD", "PLACEHOLDER", "LITERATURE_PENDING", "文献待补")):
                    n["source_ref"] = f"SYNTHETIC:{c['case_no']}:{n['evidence_id']}"
                    n["description"] = n.get("description") or "虚构测试记录；非真实患者、非真实文献"
            for v in n.values(): walk(v)
        elif isinstance(n, list):
            for v in n: walk(v)
    walk(c)
    # Explicit clinical diagnosis records: no implicit whole-mouth expansion.
    records = []
    for i, dx in enumerate(enc.get("clinical_diagnosis", [])):
        key = DIAG_TO_FINDING.get(dx)
        refs = []
        if key:
            for t in c["teeth"]:
                f = (t.get("findings") or {}).get(key, {})
                if f.get("status") == "ABNORMAL":
                    if key == "caries" and any(s.get("surface_findings") for s in t.get("surfaces", [])):
                        for s in t["surfaces"]:
                            for finding in s.get("surface_findings", []):
                                if finding == "CARIES" and f"surface:{t['fdi_number']}.{s['surface_code']}" not in refs:
                                    refs.append(f"surface:{t['fdi_number']}.{s['surface_code']}")
                    if f"tooth:{t['fdi_number']}" not in refs: refs.append(f"tooth:{t['fdi_number']}")
        if not refs: refs = ["DENTITION"]
        records.append({"diagnosis_id": f"DX-{c['case_no']}-{i+1:02d}", "diagnosis": dx,
                        "scope": "DENTITION" if refs == ["DENTITION"] else ("SURFACE" if refs[0].startswith("surface:") else "TOOTH"),
                        "target_refs": refs[:10], "evidence_refs": [], "note": "V1.3.2 显式关联；虚构测试数据"})
    enc["diagnosis_records"] = records
    # Mechanism terms no longer masquerade as objective morphology.
    for t in c["teeth"]:
        tw = (t.get("findings") or {}).get("tooth_wear")
        if not tw: continue
        old = [x for x in tw.get("wear_patterns", []) if x in ("ATTRITION", "ABRASION", "EROSION")]
        tw["wear_patterns"] = ["WEDGE_DEFECT" if x == "WEDGE" else x for x in tw.get("wear_patterns", []) if x not in old]
        tw.setdefault("morphology", [])
        for mech in old:
            tw.setdefault("mechanism_hypotheses", []).append({"etiology_code": mech, "etiology_label_zh": mech, "verification_status": "UNVERIFIED_HYPOTHESIS", "diagnostic_weight": None, "attachment": "UNKNOWN", "individual_evidence": [], "population_evidence": []})
        tw.setdefault("potential_mechanisms", [])
        tw.setdefault("risk_factors", []); tw.setdefault("biological_responses", [])
        f = t["findings"]
        f.setdefault("dentin_exposure", {"status": "NOT_TESTED", "surface_refs": [], "note": ""})
        f["tooth_loss"].setdefault("loss_category", "UNKNOWN" if f["tooth_loss"].get("status") != "ABNORMAL" else "DISEASE_RELATED_LOSS")
    return c


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--input-dir", required=True); ap.add_argument("--output-dir", required=True)
    a = ap.parse_args()
    out = Path(a.output_dir); out.mkdir(parents=True, exist_ok=True)
    files = sorted(glob.glob(str(Path(a.input_dir) / "*.json")))
    for f in files:
        c = upgrade(json.loads(Path(f).read_text(encoding="utf-8")))
        (out / Path(f).name.replace(".v1.3.1", ".v1.3.2")).write_text(json.dumps(c, ensure_ascii=False, indent=2), encoding="utf-8")
    print("prepared", len(files), "cases")

if __name__ == "__main__": main()
