"""Package finished exports, with a hash manifest. No external dependencies."""
import hashlib
import json
from pathlib import Path
import zipfile

OUT = Path(__file__).resolve().parents[1] / "exports"
ZIP_NAME = "introkind-brand-kit.zip"
MANIFEST = "manifest.json"


def main():
    files = sorted(p for p in OUT.rglob("*") if p.is_file()
                   and p.name not in (ZIP_NAME, MANIFEST))
    manifest = {"brand": "Introkind", "mark": "Common ground", "files": [
        {"path": p.relative_to(OUT).as_posix(), "bytes": p.stat().st_size,
         "sha256": hashlib.sha256(p.read_bytes()).hexdigest()} for p in files]}
    (OUT / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n")
    with zipfile.ZipFile(OUT / ZIP_NAME, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in sorted(files + [OUT / MANIFEST]):
            entry = zipfile.ZipInfo("introkind-brand-kit/" + p.relative_to(OUT).as_posix(),
                                    date_time=(2026, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            z.writestr(entry, p.read_bytes())
    print(f"Packaged {len(files) + 1} files ({(OUT / ZIP_NAME).stat().st_size:,} bytes).")


if __name__ == "__main__":
    main()
