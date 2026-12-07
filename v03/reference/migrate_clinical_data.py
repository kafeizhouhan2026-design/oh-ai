# -*- coding: utf-8 -*-
"""Generic OH-AI legacy -> V1.3.2 migration CLI (A09.5-B).
Examples:
  python migrate_clinical_data.py --input old.json --output new.json --schema schema.json --backup-dir backups
  python migrate_clinical_data.py --rollback new.json
Rules: no fixed paths; refuse output overwrite; preserve full source_archive; never infer
positives from missing/ambiguous records; retain old periodontal summaries without six-site copying.
"""
import argparse, copy, hashlib, json, os, re, shutil, sys, tempfile
from datetime import datetime, timezone
from pathlib import Path

UNKNOWN_MODULES = {
    "sleep": {"sleep_duration_hours": None, "sleep_quality": "UNKNOWN", "bruxism": "UNKNOWN", "sleep_bruxism": "NOT_TESTED", "daytime_clenching": "NOT_TESTED", "mouth_breathing": "UNKNOWN", "snoring": "UNKNOWN", "sleep_apnea_risk": "UNKNOWN"},
    "psychology": {"stress_level": "UNKNOWN", "anxiety": "UNKNOWN", "depression_screen": "UNKNOWN", "oral_health_quality_of_life": "UNKNOWN", "screening_tool": "NOT_PERFORMED", "screening_result": "NOT_TESTED"},
    "patient_preferences": {"treatment_expectation": "UNKNOWN", "time_preference": "UNKNOWN", "cost_sensitivity": "UNKNOWN", "communication_style": "UNKNOWN", "tooth_preservation_wish": "UNKNOWN", "chief_complaint_priority": [], "treatment_burden_tolerance": "UNKNOWN"},
    "reflux": {"reflux_symptoms": [], "reflux_frequency": "UNKNOWN", "reflux_timing": "UNKNOWN", "reflux_duration": "UNKNOWN", "reflux_management": "UNKNOWN"}
}


def merge_missing(dst, src):
    """Existing destination values always win; only absent keys are filled."""
    for k, v in src.items():
        if k not in dst: dst[k] = copy.deepcopy(v)
        elif isinstance(dst[k], dict) and isinstance(v, dict): merge_missing(dst[k], v)
    return dst


def normalize_legacy(src):
    """Normalize V1.0/V1.1 shapes to a V1.2-like intermediate, recording no facts."""
    src = copy.deepcopy(src)
    ver = str(src.get("schema_version", "1.1" if "teeth" in src else "1.0"))
    case_no = src.get("case_no", "OHAI-LEGACY-001")
    token = re.sub(r"[^A-Za-z0-9._-]", "-", case_no)
    p = copy.deepcopy(src.get("patient") or {k: src[k] for k in ("patient_pseudonym", "age_group", "sex", "systemic", "diet", "saliva") if k in src})
    p.setdefault("patient_id", src.get("patient_id", "P-OHAI-" + token))
    oe = copy.deepcopy(src.get("oral_exam") or {})
    if not oe:
        oe = {"chief_complaint": src.get("chief_complaint", []), "objective_findings": "", "final_diagnosis": [src["primary_diagnosis"]] if src.get("primary_diagnosis") else [], "etiology_hypothesis": []}
        for k in ("occlusion", "imaging"):
            if isinstance(src.get(k), dict): oe.update(src[k])
        if src.get("follow_up"): oe["follow_up"] = src["follow_up"]
    for k, default in (("dentition_overview", ""), ("present_teeth_count", None), ("occlusal_relationship", "NOT_TESTED"), ("premature_contact", "NOT_TESTED"), ("occlusal_interference", "NOT_TESTED"), ("masticatory_function", "NOT_TESTED"), ("imaging_type", "NOT_TESTED"), ("periodontal_bone_loss", "NOT_TESTED"), ("periapical_lesion", "NOT_TESTED")):
        oe.setdefault(k, default)
    return {"schema_version": ver, "case_no": case_no, "patient_id": p["patient_id"], "encounter_id": src.get("encounter_id", "E-OHAI-" + token),
            "visit_date": src.get("visit_date", "1970-01-01"), "case_status": src.get("case_status", "DRAFT"), "patient": p, "oral_exam": oe,
            "teeth": copy.deepcopy(src.get("teeth") or []), "follow_ups": copy.deepcopy(src.get("follow_ups") or ([src["follow_up"]] if isinstance(src.get("follow_up"), dict) else []))}


def migrate_value(src, raw_bytes, schema_path, backup_dir):
    src = copy.deepcopy(src)
    source_version = str(src.get("schema_version", "1.1" if "teeth" in src else "1.0"))
    if source_version == "1.3.2":
        return src, []  # idempotent: do not append notes or alter timestamps
    base = normalize_legacy(src)
    notes = []
    def note(path, action, reason, original=None, new=None, review=False, category="STRUCTURAL"):
        notes.append({"note_id": f"MN-{len(notes)+1:03d}", "field_path": path, "action": action, "category": category,
                      "original_value": original, "new_value": new, "reason": reason, "requires_review": review})
    p = copy.deepcopy(base["patient"])
    p["patient_id"] = base["patient_id"]
    sysmod = p.setdefault("systemic", {})
    if sysmod.get("hypertension") not in ("NO", "CONTROLLED", "UNCONTROLLED", "UNKNOWN"):
        note("patient.systemic.hypertension", "NOT_MIGRATED_SEMANTIC_UNCLEAR", "历史值不符合新枚举，保守映射 UNKNOWN", sysmod.get("hypertension"), "UNKNOWN", True, "SEMANTIC_UNCLEAR")
        sysmod["hypertension"] = "UNKNOWN"
    note("patient_id", "MOVED", "稳定患者标识移入患者级，值不变", base["patient_id"], base["patient_id"])
    for k, v in UNKNOWN_MODULES.items():
        if k not in p:
            p[k] = copy.deepcopy(v)
            note("patient." + k, "ADDED", "历史无记录：UNKNOWN/NOT_TESTED，禁止推定无异常", category="HISTORICAL_MISSING", review=True)
    # Historical positive values are kept, missing/ambiguous are not upgraded.
    saliva = p.setdefault("saliva", {})
    xer = saliva.get("xerostomia")
    if xer in (False, "false"):
        saliva["xerostomia"] = "UNKNOWN"
        note("patient.saliva.xerostomia", "NOT_MIGRATED_SEMANTIC_UNCLEAR", "false 采集语义不明，未报告口干不等于检查正常", xer, "UNKNOWN", True, "SEMANTIC_UNCLEAR")
    elif xer in (True, "true"):
        saliva["xerostomia"] = "ABNORMAL"
        note("patient.saliva.xerostomia", "CONVERTED", "历史阳性症状保留为 ABNORMAL", xer, "ABNORMAL", False, "HISTORICAL_POSITIVE")
    elif xer in ("NORMAL", "ABNORMAL", "NOT_TESTED", "UNKNOWN", "NOT_APPLICABLE"):
        note("patient.saliva.xerostomia", "KEPT", "保留明确状态", xer, xer, category="HISTORICAL_POSITIVE" if xer == "ABNORMAL" else "STRUCTURAL")
    else:
        saliva["xerostomia"] = "UNKNOWN"
        note("patient.saliva.xerostomia", "NOT_MIGRATED_SEMANTIC_UNCLEAR", "缺失或语义不明，保守映射 UNKNOWN", xer, "UNKNOWN", True, "SEMANTIC_UNCLEAR")
    for sub in ("unstimulated", "stimulated"):
        s = saliva.setdefault(sub, {"saliva_flow_rate": None, "saliva_ph": None, "buffering_capacity": "NOT_TESTED"})
        for k, v in (("collection_condition", "UNKNOWN"), ("collection_method", "UNKNOWN"), ("collection_duration_min", None), ("assay_delay_min", None)):
            if k not in s: s[k] = v
    oe = base["oral_exam"]
    encounter = {"encounter_id": base["encounter_id"], "visit_date": base["visit_date"], "case_status": base["case_status"],
                 "chief_complaint": copy.deepcopy(oe.get("chief_complaint", [])), "objective_findings": oe.get("objective_findings", ""),
                 "clinical_diagnosis": copy.deepcopy(oe.get("final_diagnosis", [])), "potential_etiology": [], "etiology_hypothesis": [], "interventions": [], "diagnosis_records": []}
    note("oral_exam.final_diagnosis", "RENAMED", "迁移为临床诊断；不自动建立牙位关联", encounter["clinical_diagnosis"], encounter["clinical_diagnosis"], True)
    note("encounter.potential_etiology", "ADDED", "禁止由诊断自动派生病因", [], [], True)
    for i, h in enumerate(oe.get("etiology_hypothesis", [])):
        basis = h.get("basis", "")
        ev = {"evidence_id": f"EV-{base['case_no']}-H{i}", "evidence_type": "SUPPORTING", "evidence_source": "INDIVIDUAL_EVIDENCE", "source_ref": f"v1.2:oral_exam.etiology_hypothesis[{i}].basis", "description": basis or "原始依据为空，待医生补充", "recorded_by": "MIGRATION", "recorded_at": "1970-01-01T00:00:00+00:00"}
        encounter["etiology_hypothesis"].append({"hypothesis": h.get("hypothesis", ""), "basis": basis, "verification_status": "UNVERIFIED_HYPOTHESIS", "diagnostic_weight": None, "etiology_category": "INDIVIDUAL_HYPOTHESIS", "evidence": [ev], "individual_evidence": [copy.deepcopy(ev)], "population_evidence": []})
    dent_keys = ("dentition_overview", "present_teeth_count", "occlusal_relationship", "occlusal_contact_count", "premature_contact", "occlusal_interference", "masticatory_function", "tmj_symptoms", "imaging_type", "imaging_findings", "imaging_image_ref", "periodontal_bone_loss", "periapical_lesion")
    dentition = {k: copy.deepcopy(oe[k]) for k in dent_keys if k in oe}
    dentition.update({"bruxism": "UNKNOWN", "interproximal_gaps": [], "crowding_by_arch": []})
    FIVE = ("NOT_TESTED", "UNKNOWN", "NOT_APPLICABLE", "NORMAL", "ABNORMAL")
    for key in ("premature_contact", "occlusal_interference", "periapical_lesion"):
        if dentition.get(key) not in FIVE:
            note("dentition." + key, "NOT_MIGRATED_SEMANTIC_UNCLEAR", "历史布尔/非标准值语义不明，保守映射 UNKNOWN", dentition.get(key), "UNKNOWN", True, "SEMANTIC_UNCLEAR")
            dentition[key] = "UNKNOWN"
    if "periapical_lesion" in oe: note("oral_exam.periapical_lesion", "RESTORED", "保持口腔整体/牙列级原始检查层级", oe["periapical_lesion"], oe["periapical_lesion"])
    teeth = []
    for t in base["teeth"]:
        f = copy.deepcopy(t.get("findings", {}))
        per = f.get("periodontal", {})
        to = {"fdi_number": t["fdi_number"], "tooth_status": t.get("tooth_status", "NOT_TESTED"), "tooth_mobility": t.get("tooth_mobility", "NOT_TESTED"),
              "furcation_involvement": t.get("furcation_involvement", "NOT_TESTED"), "furcation_anatomy": "UNKNOWN", "furcation_applicability": "UNKNOWN",
              "tooth_displacement": "NOT_TESTED", "tooth_rotation": "NOT_TESTED", "tooth_tilting": "NOT_TESTED", "findings": f,
              "surfaces": copy.deepcopy(t.get("surfaces", [])), "periodontal_sites": [],
              "periodontal_original_summary": {"status": per.get("status", "NOT_TESTED"), "raw_record": json.dumps(per, ensure_ascii=False), "source_note": "历史牙级汇总原值；未复制为六位点"},
              "pulp": {"status": "NOT_TESTED", "thermal_test": "NOT_TESTED", "electric_test": "NOT_TESTED", "percussion": "NOT_TESTED", "palpation": "NOT_TESTED", "spontaneous_pain": "NOT_TESTED", "diagnosis": "NOT_TESTED", "vitality_confirmed": "NOT_TESTED", "periapical_diagnosis": "NOT_TESTED"}}
        note(f"teeth.{t['fdi_number']}.periodontal", "MOVED", "原始汇总单独保留，不复制六位点", per, per, True)
        for name in ("caries", "periodontal", "food_impaction", "sensitivity", "tooth_wear", "tooth_loss", "malocclusion"):
            finding = f.setdefault(name, {"status": "NOT_TESTED"})
            finding.setdefault("candidate_etiology", [])
        tw = f["tooth_wear"]
        old_type = tw.pop("type", None)
        if old_type in ("ATTRITION", "ABRASION", "EROSION"):
            tw["mechanism_hypotheses"] = [{"etiology_code": old_type, "etiology_label_zh": old_type, "verification_status": "UNVERIFIED_HYPOTHESIS", "diagnostic_weight": None, "attachment": "UNKNOWN", "individual_evidence": [], "population_evidence": []}]
            note(f"teeth.{t['fdi_number']}.tooth_wear.type", "SPLIT", "旧 type 为机制而非客观形态，迁入 mechanism_hypotheses；不新增形态事实", old_type, tw["mechanism_hypotheses"], True, "SEMANTIC_UNCLEAR")
        for mh in tw.get("mechanism_hypotheses", []):
            if isinstance(mh, dict) and "mechanism" in mh and "etiology_code" not in mh:
                original = copy.deepcopy(mh)
                mh["etiology_code"] = mh.pop("mechanism")
                mh["etiology_label_zh"] = mh["etiology_code"]
                mh["verification_status"] = "UNVERIFIED_HYPOTHESIS"
                mh["diagnostic_weight"] = None
                mh["attachment"] = "UNKNOWN"
                mh["individual_evidence"] = []
                mh["population_evidence"] = []
                note(f"teeth.{t['fdi_number']}.tooth_wear.mechanism_hypotheses", "CONVERTED", "V1.2 mechanism/basis 转为机制假设结构；basis 原值保留于 source_archive，不作为个体证据", original, mh, True, "SEMANTIC_UNCLEAR")
        tw.setdefault("wear_patterns", []); tw.setdefault("morphology", []); tw.setdefault("mechanism_hypotheses", []); tw.setdefault("potential_mechanisms", []); tw.setdefault("risk_factors", []); tw.setdefault("biological_responses", [])
        f.setdefault("dentin_exposure", {"status": "NOT_TESTED", "surface_refs": [], "note": ""})
        f["tooth_loss"].setdefault("loss_category", "UNKNOWN")
        teeth.append(to)
    fus = []
    for idx, fu in enumerate(base["follow_ups"]):
        f2 = copy.deepcopy(fu)
        if "follow_up_no" not in f2:
            f2["follow_up_no"] = idx + 1
            note(f"follow_ups[{idx}].follow_up_no", "ADDED", "历史随访缺序号，按原顺序补号；原值保留在 source_archive", None, idx + 1)
        if "follow_up_status" not in f2: f2["follow_up_status"] = "PLANNED" if f2.get("follow_up_outcome") in (None, "NOT_RECORDED") else "COMPLETED"
        note(f"follow_ups[{f2.get('follow_up_no')}].follow_up_status", "ADDED", "按历史结果推断计划/完成状态；无法确认时保守记为 PLANNED", None, f2["follow_up_status"], True)
        for k, v in (("follow_up_type", "UNKNOWN"), ("symptom_change", "NOT_RECORDED"), ("related_intervention_ids", []), ("objective_changes", [])): f2.setdefault(k, v)
        fus.append(f2)
    stamp = datetime.now(timezone.utc).isoformat()
    backup_name = Path(backup_dir) / (base["case_no"] + f".v{source_version}.backup.json")
    out = {"schema_version": "1.3.2", "case_no": base["case_no"], "visit_date": base["visit_date"], "patient": p, "encounter": encounter,
           "dentition": dentition, "teeth": teeth, "follow_ups": fus,
           "source_archive": {"source_schema_version": source_version, "source_sha256": hashlib.sha256(raw_bytes).hexdigest(), "data": src},
           "migration": {"source_schema_version": source_version, "migrated_at": stamp, "backup_ref": backup_name.name, "rollback_available": True, "migration_tool": "migrate_clinical_data.py", "coverage_status": "PENDING_BASELINE_DIFF"},
           "migration_notes": notes, "validation_warnings": [], "patient_snapshots": [{"snapshot_id": "PS-" + base["case_no"] + "-001", "encounter_ref": base["encounter_id"], "captured_at": stamp, "variable_fields": {"source": "首次迁移快照", "diet": p.get("diet", {}), "saliva": p.get("saliva", {}), "systemic": p.get("systemic", {})}}]}
    if schema_path:
        prune_to_schema(out, json.loads(Path(schema_path).read_text(encoding="utf-8")), "$", notes)
    return out, notes


def prune_to_schema(node, schema, path, notes, source_archive=False):
    """Remove only legacy keys not accepted by the new schema. Every removed
    key remains in source_archive and is recorded in migration_notes."""
    if isinstance(node, dict):
        props = schema.get("properties") or {}
        if props and schema.get("additionalProperties") is False:
            for k in list(node):
                if k not in props:
                    notes.append({"note_id": f"MN-PRUNE-{len(notes)+1:03d}", "field_path": path + "." + k,
                        "action": "NOT_MIGRATED_UNMAPPED", "category": "STRUCTURAL", "original_value": node[k],
                        "new_value": None, "reason": "V1.3.2 Schema 不接受该历史键；完整原值保留于 source_archive，待基线差集核对", "requires_review": True})
                    del node[k]
        for k, v in list(node.items()):
            child = props.get(k) if k in props else {}
            if k == "source_archive": continue
            prune_to_schema(v, child, path + "." + k, notes)
    elif isinstance(node, list):
        items = schema.get("items") or {}
        for i, v in enumerate(node): prune_to_schema(v, items, f"{path}[{i}]", notes)


def migrate_file(input_path, output_path, schema_path, backup_dir):
    input_path, output_path = Path(input_path), Path(output_path)
    if output_path.exists(): raise FileExistsError(f"拒绝覆盖已有输出：{output_path}；请使用新文件名")
    raw = input_path.read_bytes()
    src = json.loads(raw.decode("utf-8"))
    out, notes = migrate_value(src, raw, schema_path, backup_dir)
    schema = json.loads(Path(schema_path).read_text(encoding="utf-8"))
    import jsonschema
    errors = list(jsonschema.Draft202012Validator(schema).iter_errors(out))
    if errors: raise ValueError("迁移结果 Schema 校验失败：" + errors[0].message)
    backup_dir = Path(backup_dir); backup_dir.mkdir(parents=True, exist_ok=True)
    backup = backup_dir / (out["case_no"] + ".v" + out["migration"]["source_schema_version"] + ".backup.json")
    if not backup.exists(): backup.write_bytes(raw)  # byte-faithful; never overwrite
    if hashlib.sha256(backup.read_bytes()).hexdigest() != hashlib.sha256(raw).hexdigest(): raise ValueError("备份哈希不一致，迁移终止")
    out["migration"]["backup_ref"] = backup.name
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=output_path.parent, prefix=".migrate-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh: json.dump(out, fh, ensure_ascii=False, indent=2)
        os.replace(tmp, output_path)  # atomic commit; tests inject failure here
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
    return out


def rollback(output_path):
    p = Path(output_path); data = json.loads(p.read_text(encoding="utf-8"))
    backup = p.parent / data["migration"]["backup_ref"]
    if not backup.exists(): raise FileNotFoundError(backup)
    raw = backup.read_bytes()
    if hashlib.sha256(raw).hexdigest() != data["source_archive"]["source_sha256"]: raise ValueError("备份哈希与 source_archive 不一致，回滚终止")
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix=".rollback-", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as fh: fh.write(raw)
        os.replace(tmp, p)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
    return p


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input"); ap.add_argument("--output"); ap.add_argument("--schema"); ap.add_argument("--backup-dir", default="backups"); ap.add_argument("--rollback")
    a = ap.parse_args()
    if a.rollback: rollback(a.rollback); print("rolled back", a.rollback); return
    if not all((a.input, a.output, a.schema)): ap.error("--input/--output/--schema required unless --rollback")
    out = migrate_file(a.input, a.output, a.schema, a.backup_dir)
    print("migrated", out["case_no"], "notes=", len(out["migration_notes"]), "coverage=", out["migration"]["coverage_status"])

if __name__ == "__main__": main()
