"""A10 adapter for the preserved R4 migrator. All paths are supplied by the caller."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

from reference.migrate_clinical_data import migrate_value
from jsonschema import Draft202012Validator


def verified_view(record):
    """Canonicalize R4's duplicate representations without discarding distinct evidence."""
    for item in record["encounter"].get("etiology_hypothesis", []):
        individual = item.get("individual_evidence", [])
        if isinstance(item.get("evidence"), list):
            item["evidence"] = [row for row in item["evidence"] if row not in individual]
    return record


def migrate(raw, schema_path, backup_dir):
    src = json.loads(raw)
    record, _notes = migrate_value(src, raw, schema_path, backup_dir)
    if src.get("schema_version") == "1.3.2":
        return record
    history = src.get("follow_ups") or ([src["follow_up"]] if isinstance(src.get("follow_up"), dict) else [])
    for old, new in zip(history, record["follow_ups"]):
        if "follow_up_status" not in old:
            number = new["follow_up_no"]
            new["follow_up_status"] = "UNKNOWN"
            for note in record["migration_notes"]:
                if note["field_path"] == f"follow_ups[{number}].follow_up_status":
                    note.update(new_value="UNKNOWN", reason="历史无明确随访状态，保持未知", category="SEMANTIC_UNCLEAR")
    return verified_view(record)


def publish_once(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(dir=path.parent, prefix=".ohai-")
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.link(temporary, path)  # atomic publication, fails if another writer won
    finally:
        os.unlink(temporary)


def migrate_file(input_path, output, schema_path, backup_dir):
    if output.exists():
        raise FileExistsError(output)
    raw = input_path.read_bytes()
    result = migrate(raw, schema_path, backup_dir)
    Draft202012Validator(json.loads(schema_path.read_bytes())).validate(result)
    if result.get("source_archive") and json.loads(raw).get("schema_version") != "1.3.2":
        backup = backup_dir / result["migration"]["backup_ref"]
        try:
            publish_once(backup, raw)
        except FileExistsError:
            if backup.read_bytes() != raw:
                raise ValueError("已有备份与源字节不一致")
    publish_once(output, (json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())
    return result


def rollback(input_path, output, backup_dir):
    record = json.loads(input_path.read_bytes())
    name = record["migration"]["backup_ref"]
    if Path(name).name != name or name in (".", ".."):
        raise ValueError("备份文件名无效")
    raw = (backup_dir / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != record["source_archive"]["source_sha256"]:
        raise ValueError("备份摘要不符")
    publish_once(output, raw)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input", required=True, type=Path)
    ap.add_argument("--output", required=True, type=Path)
    ap.add_argument("--backup-dir", required=True, type=Path)
    ap.add_argument("--schema", type=Path, default=Path(__file__).with_name("schema.json"))
    ap.add_argument("--rollback", action="store_true")
    args = ap.parse_args()
    if args.rollback:
        rollback(args.input, args.output, args.backup_dir)
    else:
        migrate_file(args.input, args.output, args.schema, args.backup_dir)


if __name__ == "__main__":
    main()
