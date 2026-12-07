"""A10 fixture review, independent schema checks and filesystem rollback."""
import copy
import json
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

from jsonschema import Draft202012Validator, FormatChecker

v03 = Path(__file__).resolve().parents[1] / "v03"
sys.path.insert(0, str(v03))
import migrate

schema_path = v03 / "schema.json"
schema = json.loads(schema_path.read_bytes())
Draft202012Validator.check_schema(schema)
validator = Draft202012Validator(schema, format_checker=FormatChecker())
cases = json.loads((v03 / "fixtures/cases.json").read_bytes())
assert len(cases) == 20
for case in cases:
    validator.validate(case)

source_data = json.loads((v03.parent / "fixtures/mock_cases_v1.2.json").read_bytes())
with tempfile.TemporaryDirectory() as directory:
    paths = Path(directory)
    source = paths / "input.json"
    original = copy.deepcopy(source_data["cases"][0])
    original["follow_ups"] = [{"follow_up_no": 1, "follow_up_date":"2026-12-07", "follow_up_outcome":"NOT_RECORDED"}]
    raw = (" " + json.dumps(original, ensure_ascii=False) + "\n").encode()
    source.write_bytes(raw)
    output = paths / "out" / "migrated.json"
    backup = paths / "separate-backups"
    restored = paths / "restored" / "old.json"
    migrated = migrate.migrate_file(source, output, schema_path, backup)
    assert migrated["follow_ups"][0]["follow_up_status"] == "UNKNOWN"
    assert migrated["migration"]["coverage_status"] == "PENDING_BASELINE_DIFF"
    assert migrated["source_archive"]["data"] == original
    old = output.read_bytes()
    migrate.rollback(output, restored, backup)
    assert restored.read_bytes() == raw and output.read_bytes() == old
    assert migrate.migrate(old, schema_path, backup) == json.loads(old)
    for action in (
        lambda: migrate.migrate_file(source, output, schema_path, backup),
        lambda: migrate.rollback(output, restored, backup),
    ):
        try:
            action()
            raise AssertionError("existing destination overwritten")
        except FileExistsError:
            pass
    fail = paths / "out" / "failed.json"
    with patch("migrate.os.link", side_effect=OSError("simulated failure")):
        try:
            migrate.migrate_file(source, fail, schema_path, backup)
            raise AssertionError("failure not raised")
        except OSError:
            pass
    assert not fail.exists() and not list(fail.parent.glob(".ohai-*"))
    assert restored.read_bytes() == raw
print("20 independent schema checks; unknown follow-up, byte-identical separate-directory rollback, no overwrite and injected publication failure passed")
