"""Independent Draft 2020-12 checks for the original and upgraded fixture sets."""
import json
from copy import deepcopy
from pathlib import Path
from jsonschema import Draft202012Validator, FormatChecker

ROOT = Path(__file__).resolve().parents[1]

def read(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))

for version in ("1.1", "1.2"):
    schema = read(f"schemas/clinical_data_schema_v{version}.json")
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    cases = read(f"fixtures/mock_cases_v{version}.json")["cases"]
    assert len(cases) == 10
    for record in cases:
        validator.validate(record)
    print(f"V{version}: schema checked; 10/10 fictional records valid")

# Check that key cross-field constraints also work outside the browser validator.

schema = read("schemas/clinical_data_schema_v1.2.json")
validator = Draft202012Validator(schema, format_checker=FormatChecker())
sample = read("fixtures/mock_cases_v1.2.json")["cases"][0]

invalid = []
record = deepcopy(sample)
record["teeth"].append({**record["teeth"][0], "tooth_status": "NOT_TESTED"})
invalid.append(record)
record = deepcopy(sample)
record["teeth"][0]["tooth_status"] = "MISSING"
invalid.append(record)
record = deepcopy(sample)
record["oral_exam"]["interproximal_food_impaction"] = [{"space": "11-18", "status": "ABNORMAL"}]
invalid.append(record)
record = deepcopy(sample)
record["teeth"][0]["pulp_exam"] = {"status": "NOT_TESTED", "cold_response": "NORMAL"}
invalid.append(record)
record = deepcopy(sample)
record["visit_date"] = "2026-02-29"
invalid.append(record)
record = deepcopy(sample)
del record["encounter_id"]
invalid.append(record)
for status, fields in (
    ("MISSING", {"findings": {"caries": {"status": "ABNORMAL"}}}),
    ("MISSING", {"pulp_exam": {"status": "UNKNOWN", "cold_response": "UNKNOWN"}}),
    ("IMPLANT", {"pulp_exam": {"status": "ABNORMAL", "cold_response": "LINGERING"}}),
):
    record = deepcopy(sample)
    record["teeth"] = [{"fdi_number": "16", "tooth_status": status, "findings": {}, **fields}]
    invalid.append(record)

for status in ("NOT_TESTED", "UNKNOWN", "NOT_APPLICABLE", "NORMAL"):
    record = deepcopy(sample)
    record["oral_exam"]["interproximal_food_impaction"] = [
        {"space": "16-17", "status": status, "type": "VERTICAL"}
    ]
    invalid.append(record)

historical = deepcopy(sample)
historical["teeth"] = [{
    "fdi_number": "16",
    "tooth_status": "MISSING",
    "findings": {"caries": {"status": "NOT_APPLICABLE"}},
    "history": {"caries": {"status": "ABNORMAL"}, "pulp_exam": {
        "status": "ABNORMAL", "cold_response": "LINGERING"
    }},
}]
validator.validate(historical)
assert all(not validator.is_valid(record) for record in invalid)
print(f"V1.2: {len(invalid)} independent invalid records rejected")
