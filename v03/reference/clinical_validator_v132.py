# -*- coding: utf-8 -*-
"""OH-AI V1.3.2 application-layer clinical validator.
Implements MF-001..MF-017 and CR-001..CR-020. Pure Python; no workspace paths.
validate(case, schema=None) -> (must_fix, clinician_review), each a list of (rule_id, message).
"""
import re
from datetime import date

FDI_RE = re.compile(r"^[1-4][1-8]$")
ID_RE = re.compile(r"^P-OHAI-[A-Za-z0-9._-]+$")
EID_RE = re.compile(r"^E-OHAI-[A-Za-z0-9._-]+$")
PLACEHOLDERS = ("TODO", "TBD", "PLACEHOLDER", "LITERATURE_PENDING", "文献待补", "待补文献")


def valid_evidence(e):
    """A usable evidence item has non-placeholder provenance and a description."""
    if not isinstance(e, dict):
        return False
    ref = str(e.get("source_ref") or "").strip()
    desc = str(e.get("description") or "").strip()
    return bool(ref and desc) and not any(x in ref.upper() for x in PLACEHOLDERS)


def evidence_lists(node):
    """Yield (path, list) for every evidence collection without duplicates."""
    if isinstance(node, dict):
        for k, v in node.items():
            if k in ("evidence", "individual_evidence", "population_evidence") and isinstance(v, list):
                yield f"{k}", v
            else:
                yield from evidence_lists(v)
    elif isinstance(node, list):
        for v in node:
            yield from evidence_lists(v)


def all_evidence(case):
    out = []
    for _, items in evidence_lists(case):
        out.extend(x for x in items if isinstance(x, dict))
    return out


def adjacent(a, b):
    """Permanent-tooth interproximal neighbours: same quadrant, consecutive FDI."""
    if not (FDI_RE.match(a) and FDI_RE.match(b)) or a[0] != b[0]:
        return False
    return abs(int(a[1]) - int(b[1])) == 1


def target_exists(ref, case):
    teeth = {t.get("fdi_number"): t for t in case.get("teeth", [])}
    if ref in ("DENTITION", "PATIENT"):
        return ref == "DENTITION" or bool(case.get("patient"))
    if ref.startswith("tooth:"):
        return ref.split(":", 1)[1] in teeth
    m = re.match(r"^(surface|perio_site):([1-4][1-8])\.([A-Z]+)$", ref)
    if not m:
        return False
    kind, fdi, code = m.groups()
    t = teeth.get(fdi)
    if not t:
        return False
    key = "surfaces" if kind == "surface" else "periodontal_sites"
    field = "surface_code" if kind == "surface" else "site_code"
    return any(x.get(field) == code for x in t.get(key, []))


def finding_for(ref, case):
    """Return the finding status for a resolved clinical target."""
    if ref in ("DENTITION", "PATIENT"):
        return None
    if ref.startswith("tooth:"):
        fdi = ref.split(":", 1)[1]
    else:
        m = re.match(r"^(surface|perio_site):([1-4][1-8])\.", ref)
        if not m: return None
        fdi = m.group(2)
    return next((t for t in case.get("teeth", []) if t.get("fdi_number") == fdi), None)


def validate(case, schema=None):
    mf, cr = [], []
    def M(rule, msg): mf.append((rule, msg))
    def C(rule, msg): cr.append((rule, msg))
    if schema is not None:
        import jsonschema
        errors = list(jsonschema.Draft202012Validator(schema).iter_errors(case))
        if errors:
            M("MF-001", f"Schema 校验失败：{errors[0].message}")

    patient = case.get("patient") or {}
    enc = case.get("encounter") or {}
    teeth = case.get("teeth") or []
    # MF-002..005: tooth, site and surface uniqueness.
    seen = set()
    for t in teeth:
        fdi = t.get("fdi_number", "")
        if not FDI_RE.match(fdi): M("MF-002", f"牙位编号非法：{fdi}")
        if fdi in seen: M("MF-003", f"牙位重复：{fdi}")
        seen.add(fdi)
        for field, rule, label in (("periodontal_sites", "MF-004", "牙周位点"), ("surfaces", "MF-005", "牙面")):
            key = "site_code" if field == "periodontal_sites" else "surface_code"
            codes = [x.get(key) for x in t.get(field, [])]
            if len(codes) != len(set(codes)): M(rule, f"{fdi} {label}编码重复")

    # MF-006/007: tooth pair syntax, existence, and real adjacency.
    for gap in (case.get("dentition") or {}).get("interproximal_gaps", []):
        pair = gap.get("tooth_pair") or []
        if len(pair) != 2 or not all(FDI_RE.match(str(x)) for x in pair):
            M("MF-006", f"邻接牙位对非法：{pair}"); continue
        if any(x not in seen for x in pair):
            M("MF-007", f"邻接牙位不存在：{pair}")
        elif not adjacent(pair[0], pair[1]):
            M("MF-007", f"牙位对不是同牙弓相邻牙：{pair}")
    # MF-008/010
    if not ID_RE.match(str(patient.get("patient_id", ""))): M("MF-008", "patient_id 格式错误")
    if not EID_RE.match(str(enc.get("encounter_id", ""))): M("MF-008", "encounter_id 格式错误")
    if case.get("schema_version") != "1.3.2": M("MF-010", "schema_version 必须为 1.3.2")
    # MF-011/012
    fus = case.get("follow_ups", [])
    fnos = [x.get("follow_up_no") for x in fus]
    if len(fnos) != len(set(fnos)): M("MF-011", "随访序号重复")
    interventions = enc.get("interventions", [])
    iids = [x.get("intervention_id") for x in interventions]
    if len(iids) != len(set(iids)): M("MF-012", "干预 ID 重复")
    # MF-009/014/017 and all nested evidence-bearing nodes.
    nodes = []
    def collect(n):
        if isinstance(n, dict):
            if "verification_status" in n or "diagnostic_weight" in n: nodes.append(n)
            for v in n.values(): collect(v)
        elif isinstance(n, list):
            for v in n: collect(v)
    collect(case)
    for n in nodes:
        if n.get("diagnostic_weight") is not None:
            M("MF-009", "diagnostic_weight 全局锁定为 null")
            if n.get("verification_status") != "VERIFIED": C("CR-014", "diagnostic_weight 与验证状态不匹配（本版全局锁定）")
        if n.get("deterministic_causal_claim") is True:
            M("MF-017", "VERIFIED/危险因素/个体证据不得自动输出确定性个体病因")
    # MF-013: migration metadata and archive must be complete.
    notes = case.get("migration_notes", [])
    mig = case.get("migration")
    if notes and (not isinstance(mig, dict) or not mig.get("backup_ref") or mig.get("rollback_available") is not True):
        M("MF-013", "迁移记录存在但迁移元数据/备份引用不完整")
    if isinstance(mig, dict) and not case.get("source_archive"):
        M("MF-013", "迁移元数据存在但 source_archive 缺失")
    # MF-014
    reflux = patient.get("reflux") or {}
    if reflux.get("reflux_frequency") == "UNKNOWN" and "NONE" in (reflux.get("reflux_symptoms") or []):
        M("MF-014", "反流未记录不得记为 NONE")

    # Evidence catalogue and cross-level references (MF-015).
    evid = all_evidence(case)
    eids = [e.get("evidence_id") for e in evid if e.get("evidence_id")]
    if len(eids) != len(set(eids)): M("MF-015", "证据 ID 重复")
    for n in nodes:
        for e in n.get("evidence_refs", []) or []:
            if e not in eids: M("MF-015", f"证据引用不存在：{e}")
    for d in enc.get("diagnosis_records", []):
        for e in d.get("evidence_refs", []):
            if e not in eids: M("MF-015", f"诊断证据引用不存在：{e}")
    for fu in fus:
        for iid in fu.get("related_intervention_ids", []):
            if iid not in iids: M("MF-015", f"随访引用不存在的干预：{iid}")
    # MF-016: diagnosis targets and scope.
    for d in enc.get("diagnosis_records", []):
        for ref in d.get("target_refs", []):
            if not target_exists(ref, case): M("MF-016", f"诊断目标不存在：{ref}")
            elif d.get("scope") == "TOOTH" and not ref.startswith("tooth:"):
                M("MF-016", f"TOOTH 范围引用了非牙位目标：{ref}")
            elif d.get("scope") == "SURFACE" and not ref.startswith("surface:"):
                M("MF-016", f"SURFACE 范围引用了非牙面目标：{ref}")
            elif d.get("scope") == "PERIODONTAL_SITE" and not ref.startswith("perio_site:"):
                M("MF-016", f"PERIODONTAL_SITE 范围引用了非位点目标：{ref}")

    # Hypothesis/candidate evidence checks. Never infer from diagnosis.
    for n in nodes:
        status = n.get("verification_status")
        individual = [e for e in n.get("individual_evidence", []) if e.get("evidence_source") == "INDIVIDUAL_EVIDENCE" and valid_evidence(e)]
        supporting = [e for e in individual if e.get("evidence_type") == "SUPPORTING"]
        population = [e for e in n.get("population_evidence", []) if valid_evidence(e)]
        if not any(valid_evidence(e) for e in n.get("individual_evidence", [])):
            C("CR-002", "病因假设缺少可用个体证据")
        if status == "VERIFIED" and not supporting:
            C("CR-003", "VERIFIED 禁止升级：缺少可追溯的个体支持证据")
        if status in ("LIKELY", "VERIFIED") and population and not individual:
            C("CR-016", "群体研究证据不能替代患者个体证据")
    # Tooth-level checks.
    dx_codes = set(enc.get("clinical_diagnosis", []))
    records = enc.get("diagnosis_records", [])
    mapping = {"DENTAL_CARIES": "caries", "PERIODONTAL_DISEASE": "periodontal", "FOOD_IMPACTION": "food_impaction",
               "DENTIN_HYPERSENSITIVITY": "sensitivity", "TOOTH_WEAR": "tooth_wear", "TOOTH_LOSS": "tooth_loss", "MALOCCLUSION": "malocclusion"}
    for code in dx_codes:
        if not any(d.get("diagnosis") == code for d in records):
            C("CR-001", f"诊断 {code} 缺少明确牙位/牙面/位点/牙列关联，禁止自动套用到全部牙位")
    for d in records:
        for ref in d.get("target_refs", []):
            t = finding_for(ref, case)
            code = mapping.get(d.get("diagnosis"))
            if t and code:
                f = (t.get("findings") or {}).get(code) or {}
                if f.get("status") in ("NOT_TESTED", "UNKNOWN", "NOT_APPLICABLE", "NORMAL"):
                    C("CR-001", f"诊断 {d.get('diagnosis')} 与目标 {ref} 检查状态不一致")
                if f.get("status") == "NOT_TESTED" and d.get("diagnosis") != "NONE":
                    C("CR-004", f"诊断 {d.get('diagnosis')} 的目标 {ref} 尚未检查")
    for t in teeth:
        fdi = t.get("fdi_number")
        if t.get("furcation_anatomy") == "SINGLE_ROOT" and t.get("furcation_applicability") == "APPLICABLE":
            C("CR-018", f"{fdi} 单根牙根分叉适用性需结合解剖核实")
        tw = (t.get("findings") or {}).get("tooth_wear") or {}
        morphology = set(tw.get("morphology") or tw.get("wear_patterns") or [])
        for m in tw.get("mechanism_hypotheses", []) + tw.get("potential_mechanisms", []):
            mech = m.get("mechanism") or m.get("etiology_code")
            status = m.get("verification_status")
            ind = [e for e in m.get("individual_evidence", []) if e.get("evidence_source") == "INDIVIDUAL_EVIDENCE" and valid_evidence(e)]
            pop = [e for e in m.get("population_evidence", []) if valid_evidence(e)]
            if status in ("LIKELY", "VERIFIED") and not morphology:
                C("CR-008", f"{fdi} 磨损机制缺少对应客观形态")
            if mech == "ABFRACTION" and status in ("LIKELY", "VERIFIED") and not ind:
                C("CR-015", f"{fdi} 楔状缺损不得默认归因应力：无可用个体证据")
            if status == "VERIFIED" and not any(e.get("evidence_type") == "SUPPORTING" for e in ind):
                C("CR-003", f"{fdi} 磨损机制 VERIFIED 无个体支持证据")
            if status in ("LIKELY", "VERIFIED") and pop and not ind:
                C("CR-016", f"{fdi} 磨损机制不得以群体证据替代个体证据")
        # CR-009: GERD/reflux hypothesis is never a confirmed erosion cause.
        for n in tw.get("candidate_etiology", []):
            if n.get("etiology_code") == "GERD" and n.get("verification_status", "UNVERIFIED_HYPOTHESIS") == "UNVERIFIED_HYPOTHESIS" and "EROSION" in morphology:
                C("CR-009", f"{fdi} 反流与酸蚀关联仍为待验证假设")
        p = t.get("pulp") or {}
        if p.get("diagnosis") == "PULP_NECROSIS" and p.get("vitality_confirmed") in ("UNKNOWN", "NOT_TESTED"):
            C("CR-019", f"{fdi} 冷热/电感觉测试不能直接等同于牙髓血供活力")
        if p.get("diagnosis") == "PULP_NECROSIS" and p.get("thermal_test") == "NORMAL":
            C("CR-005", f"{fdi} 牙髓坏死与正常冷热感觉结果冲突")
        if t.get("tooth_status") == "MISSING":
            if any(s.get("surface_status") not in ("NOT_APPLICABLE", "NOT_TESTED", "UNKNOWN") for s in t.get("surfaces", [])):
                C("CR-006", f"{fdi} 缺失牙存在需核实的牙面记录")
            if t.get("periodontal_sites"): C("CR-007", f"{fdi} 缺失牙存在牙周位点记录")
    for gap in (case.get("dentition") or {}).get("interproximal_gaps", []):
        if gap.get("food_impaction_status") == "ABNORMAL" and gap.get("contact_quality") == "TIGHT":
            C("CR-010", "食物嵌塞与邻接紧密记录矛盾")
    saliva = patient.get("saliva") or {}
    u, st = saliva.get("unstimulated") or {}, saliva.get("stimulated") or {}
    if u.get("saliva_flow_rate") is not None and u.get("saliva_flow_rate") == st.get("saliva_flow_rate"):
        C("CR-011", "刺激性与非刺激性唾液流率相同，请确认采集条件")
    visit = enc.get("visit_date") or case.get("visit_date")
    for fu in fus:
        if fu.get("follow_up_status") == "COMPLETED" and visit and fu.get("follow_up_date", "9999") < visit:
            C("CR-012", "已完成随访日期早于就诊日期")
    for i in interventions:
        if visit and i.get("intervention_date", "9999") < visit: C("CR-013", "干预日期早于就诊日期")
    if mig and not case.get("patient_snapshots"): C("CR-017", "迁移患者缺历史快照")
    if any(n.get("requires_review") for n in notes): C("CR-020", "存在待医生复核的历史转换记录")
    # De-duplicate repeated messages while preserving order.
    return list(dict.fromkeys(mf)), list(dict.fromkeys(cr))
