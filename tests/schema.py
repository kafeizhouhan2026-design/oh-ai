"""Independent Draft 2020-12 checks for the original and upgraded fixture sets."""
import json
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
