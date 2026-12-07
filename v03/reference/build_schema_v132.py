# -*- coding: utf-8 -*-
"""Build Schema V1.3.2 from the preserved V1.3.1 schema.
Usage: python build_schema_v132.py --input PATH --output PATH
No fixed workspace path. Requires no third-party package.
"""
import argparse, copy, json
from pathlib import Path


def build(source):
    s = copy.deepcopy(source)
    s["$id"] = "https://oh-ai.local/schemas/clinical_data_schema_v1.3.2.json"
    s["title"] = "OH-AI Clinical Data Schema V1.3.2"
    s["description"] = "A09.5-B revision. diagnostic_weight is globally locked to null. VERIFIED never authorizes deterministic causal output."
    s["properties"]["schema_version"] = {"const": "1.3.2"}
    # Preserve every source record, including fields not yet mapped. This is the
    # structural guarantee against silent loss while baseline coverage is pending.
    s["properties"]["source_archive"] = {
        "type": "object", "description": "Byte-faithful JSON value of the pre-migration source case; never overwritten by later updates.",
        "required": ["source_schema_version", "source_sha256", "data"],
        "additionalProperties": False,
        "properties": {
            "source_schema_version": {"type": "string"},
            "source_sha256": {"type": "string", "pattern": "^[0-9a-f]{64}$"},
            "data": {"description": "Complete original JSON value retained for lossless recovery and pending field-diff review."}
        }
    }
    mig = s["properties"]["migration"]
    mig["properties"]["source_schema_version"] = {"type": "string", "pattern": "^[0-9]+\\.[0-9]+(\\.[0-9]+)?$"}
    mig["properties"]["migration_tool"] = {"type": "string"}
    mig["properties"]["status"] = {"enum": ["SUCCEEDED", "FAILED", "ROLLED_BACK"]}
    mig["properties"]["coverage_status"] = {"enum": ["VERIFIED", "PENDING_BASELINE_DIFF"]}
    mig["properties"]["failure_reason"] = {"type": ["string", "null"]}
    s["properties"]["migration_notes"]["items"]["properties"]["action"]["enum"] = [
        "KEPT", "RENAMED", "MOVED", "SPLIT", "CONVERTED", "ADDED", "RESTORED",
        "NOT_MIGRATED_SEMANTIC_UNCLEAR", "NOT_MIGRATED_UNMAPPED"]
    s["properties"]["migration_notes"]["items"]["properties"]["category"] = {
        "enum": ["HISTORICAL_POSITIVE", "HISTORICAL_MISSING", "SEMANTIC_UNCLEAR", "STRUCTURAL"]
    }
    tooth = s["properties"]["teeth"]["items"]["properties"]
    findings = tooth["findings"]["properties"]
    wear = findings["tooth_wear"]["properties"]
    wear["wear_patterns"]["items"]["enum"] = ["WEAR_FACET", "CUPPING", "WEDGE_DEFECT", "FLATTENING", "CRACK", "OTHER"]
    wear["wear_patterns"]["description"] = "Objective morphology only. ATTRITION/ABRASION/EROSION are mechanisms and must not appear here."
    mh = wear["mechanism_hypotheses"]["items"]
    mh["required"] = ["etiology_code", "verification_status", "diagnostic_weight"]
    mh["properties"]["individual_evidence"] = copy.deepcopy(ep_evidence := {
        "type": "array", "items": {"type": "object", "additionalProperties": True}})
    mh["properties"]["population_evidence"] = copy.deepcopy(ep_evidence)
    wear["morphology"] = copy.deepcopy(wear["wear_patterns"])
    wear["morphology"]["description"] = "Objective findings: wear facet, cupping, wedge defect, flattening, crack or other."
    wear["mechanism_hypotheses"]["items"]["properties"]["mechanism"] = {
        "type": "string", "enum": ["ATTRITION", "ABRASION", "EROSION", "BIOCORROSION", "ABFRACTION", "OCCLUSAL_OVERLOAD", "UNKNOWN"],
        "description": "Potential mechanism, not an objective morphology."
    }
    # Add dentin exposure as a separate objective condition; not a mechanism or diagnosis.
    findings["dentin_exposure"] = {
        "type": "object", "additionalProperties": False,
        "required": ["status"], "properties": {
            "status": {"enum": ["NOT_TESTED", "UNKNOWN", "NOT_APPLICABLE", "NORMAL", "ABNORMAL"]},
            "surface_refs": {"type": "array", "items": {"type": "string", "enum": ["O", "M", "D", "B", "L", "I"]}, "uniqueItems": True},
            "note": {"type": "string"}
        }
    }
    # Tooth-loss categories: developmental absence, disease-related loss, treatment-related extraction.
    findings["tooth_loss"]["properties"]["loss_category"] = {
        "enum": ["DEVELOPMENTAL_ABSENCE", "DISEASE_RELATED_LOSS", "THERAPEUTIC_EXTRACTION", "OTHER", "UNKNOWN", "NOT_APPLICABLE"]
    }
    findings["tooth_loss"]["properties"]["reason"]["enum"] = ["CARIES", "PERIODONTAL", "TRAUMA", "DEVELOPMENTAL", "THERAPEUTIC_EXTRACTION", "OTHER", "UNKNOWN", "NOT_APPLICABLE"]
    # Clinical diagnoses must carry explicit scope and targets. The legacy string
    # list remains for compatibility but is never expanded to every tooth.
    ep = s["properties"]["encounter"]["properties"]
    ep["diagnosis_records"] = {
        "type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["diagnosis_id", "diagnosis", "scope", "target_refs", "evidence_refs"],
            "properties": {
                "diagnosis_id": {"type": "string", "minLength": 1},
                "diagnosis": {"type": "string", "minLength": 1},
                "scope": {"enum": ["TOOTH", "SURFACE", "PERIODONTAL_SITE", "DENTITION", "PATIENT"]},
                "target_refs": {"type": "array", "minItems": 1, "uniqueItems": True, "items": {"type": "string"}},
                "evidence_refs": {"type": "array", "uniqueItems": True, "items": {"type": "string"}},
                "note": {"type": "string"}
            }
        }
    }
    def add_causal_lock(node):
        if isinstance(node, dict):
            props = node.get("properties", {})
            if "verification_status" in props and ("hypothesis" in props or "etiology_code" in props):
                props["deterministic_causal_claim"] = {"type": "boolean", "const": False,
                    "description": "Even VERIFIED evidence never authorizes deterministic individual causal output."}
            for v in node.values(): add_causal_lock(v)
        elif isinstance(node, list):
            for v in node: add_causal_lock(v)
    add_causal_lock(s)
    # Stable IDs use full token patterns, not only prefixes.
    s["properties"]["patient"]["properties"]["patient_id"] = {"type": "string", "pattern": "^P-OHAI-[A-Za-z0-9._-]+$"}
    s["properties"]["encounter"]["properties"]["encounter_id"] = {"type": "string", "pattern": "^E-OHAI-[A-Za-z0-9._-]+$"}
    # Enforce all defined diagnostic_weight locations, including nested mechanism hypotheses.
    def lock(node):
        if isinstance(node, dict):
            if "diagnostic_weight" in node.get("properties", {}):
                node["properties"]["diagnostic_weight"] = {"type": "null", "const": None}
            for v in node.values():
                lock(v)
        elif isinstance(node, list):
            for v in node:
                lock(v)
    lock(s)
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--output", required=True)
    a = ap.parse_args()
    src = json.loads(Path(a.input).read_text(encoding="utf-8"))
    out = build(src)
    Path(a.output).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print("wrote", a.output)

if __name__ == "__main__":
    main()
