"""Prepare A10 synthetic fixtures from original, preserved R4 inputs."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from migrate import migrate_file, rollback

ROOT = Path(__file__).resolve().parent
SCHEMA = ROOT / "schema.json"


def main():
    baseline = json.loads((ROOT.parent / "fixtures/mock_cases_v1.2.json").read_bytes())["cases"]
    fixtures = {}
    corrections = []
    with TemporaryDirectory() as tmp:
        root = Path(tmp)
        for case in baseline:
            n = case["case_no"]
            source = root / "sources" / f"{n}.json"
            output = root / "outputs" / f"{n}.json"
            source.parent.mkdir(exist_ok=True)
            source.write_text(json.dumps(case, ensure_ascii=False) + "\n")
            r = migrate_file(source, output, SCHEMA, root / "backups")
            restored = root / "restored" / source.name
            rollback(output, restored, root / "backups")
            assert restored.read_bytes() == source.read_bytes()
            original = json.loads((ROOT / f"fixtures/r4-migrated/{n}.v1.3.2.json").read_bytes())
            assert original["migration"]["coverage_status"] == "VERIFIED"
            assert original["source_archive"]["data"] == case
            r["migration"]["coverage_status"] = "VERIFIED"
            fixtures[n] = r
    for path in sorted((ROOT / "fixtures/new").glob("*.json")):
        case = json.loads(path.read_bytes())
        for row in case["encounter"].get("diagnosis_records", []):
            if row["scope"] == "SURFACE":
                old = row["target_refs"][:]
                sub = [r for r in old if r.startswith("surface:")]
                # Remove only a redundant parent of an already-recorded surface.
                row["target_refs"] = [r for r in old if not (r.startswith("tooth:") and
                    any(s.startswith("surface:" + r[6:] + ".") for s in sub))]
                if old != row["target_refs"]:
                    corrections.append({"case_no": case["case_no"], "diagnosis_id": row["diagnosis_id"],
                                        "before": old, "after": row["target_refs"]})
        fixtures[case["case_no"]] = case
    assert len(fixtures) == 20
    (ROOT / "fixtures/cases.json").write_text(json.dumps(list(fixtures.values()), ensure_ascii=False) + "\n")
    (ROOT / "fixtures/corrections.json").write_text(json.dumps(corrections, ensure_ascii=False, indent=2) + "\n")
    print("20 fixtures; 10 migrations and byte-for-byte restores in separate backup and restore directories")


if __name__ == "__main__":
    main()
