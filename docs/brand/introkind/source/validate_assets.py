"""Check the complete brand delivery without a browser or Python packages."""
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import struct
import xml.etree.ElementTree as ET
import zipfile

BASE = Path(__file__).resolve().parents[1]
OUT = BASE / "exports"
NS = "{http://www.w3.org/2000/svg}"


def png_size(path):
    b = path.read_bytes()
    assert b[:8] == b"\x89PNG\r\n\x1a\n", path
    return struct.unpack(">II", b[16:24])


class GuideParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.references = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            assert a["id"] not in self.ids, ("duplicate HTML id", a["id"])
            self.ids.add(a["id"])
        if "aria-labelledby" in a:
            self.references.extend(a["aria-labelledby"].split())
        assert tag != "script", "Static guide must not need scripts"
        if tag in ("img", "link", "iframe"):
            url = a.get("src", a.get("href", ""))
            assert not url or url.startswith(("data:", "#")), (tag, url)


def main():
    approval = json.loads((BASE / "source/approval.json").read_text())
    assert approval["selectedMark"] == "Common ground"
    source = ET.parse(BASE / "source/marks/introkind-common-ground-flat.svg").getroot()
    original_paths = [p.attrib["d"] for p in source.iter(NS + "path")]
    svgs = list(OUT.rglob("*.svg"))
    for path in svgs:
        root = ET.parse(path).getroot()
        assert root.tag == NS + "svg", path
        assert root.get("viewBox") and root.get("role") == "img", path
        assert root.find(NS + "title") is not None, path
        assert root.find(NS + "title").text, path
        for el in root.iter():
            assert el.tag not in {NS + t for t in ("script", "image", "text", "foreignObject",
                                                   "linearGradient", "radialGradient")}, path
            assert not any(k.endswith("href") for k in el.attrib), path
        if "wordmark" not in path.name:
            paths = [p.attrib["d"] for p in root.iter(NS + "path")]
            assert all(d in paths for d in original_paths), ("approved geometry changed", path)
    assert len(list((OUT / "logos").glob("*.svg"))) == 13
    for variant in ("primary", "inverse", "black", "white"):
        expected = {"primary": "#173c3a", "inverse": "#f3f5ed",
                    "black": "#000000", "white": "#ffffff"}[variant]
        for kind in ("icon", "wordmark", "lockup"):
            p = OUT / f"logos/introkind-{kind}-{variant}.svg"
            root = ET.parse(p).getroot()
            fills = {el.get("fill") for el in root.iter() if el.get("fill")}
            assert fills == {expected}, (p, fills)
            for scale in (1, 2, 3):
                width, height = png_size(OUT / f"png/introkind-{kind}-{variant}@{scale}x.png")
                assert height == {"icon": 64, "wordmark": 40, "lockup": 56}[kind] * scale
                assert width > 0
    for size in (16, 32, 48):
        assert png_size(OUT / f"favicon/favicon-{size}.png") == (size, size)
    for name, size in [("apple-touch-icon", 180), ("icon-192", 192), ("icon-512", 512)]:
        assert png_size(OUT / f"favicon/{name}.png") == (size, size)
    for scale in (1, 2, 3):
        assert png_size(OUT / f"png/introkind-app-icon@{scale}x.png") == (128*scale, 128*scale)
    assert png_size(OUT / "social/introkind-social-1200x630.png") == (1200, 630)
    assert png_size(OUT / "brand-overview.png") == (1600, 1000)
    ico = (OUT / "favicon/favicon.ico").read_bytes()
    reserved, kind, count = struct.unpack("<HHH", ico[:6])
    assert (reserved, kind, count) == (0, 1, 3)
    assert {(ico[6+16*i], ico[7+16*i]) for i in range(count)} == {(16,16),(32,32),(48,48)}
    audit = json.loads((OUT / "tokens/contrast-audit.json").read_text())
    assert len(audit) == 26 and all(p["pass"] and p["ratio"] >= p["minimum"] for p in audit)
    guide = (OUT / "brand-guide.html").read_text()
    parser = GuideParser()
    parser.feed(guide)
    assert all(ref in parser.ids for ref in parser.references)
    assert "data:font/ttf;base64," in guide
    assert "@font-face" in guide and "prefers-reduced-motion" in guide
    manifest = json.loads((OUT / "manifest.json").read_text())
    expected = {entry["path"] for entry in manifest["files"]}
    actual = {p.relative_to(OUT).as_posix() for p in OUT.rglob("*") if p.is_file()
              and p.name not in ("manifest.json", "introkind-brand-kit.zip")}
    assert expected == actual, "Manifest file list differs"
    for entry in manifest["files"]:
        data = (OUT / entry["path"]).read_bytes()
        assert len(data) == entry["bytes"]
        assert hashlib.sha256(data).hexdigest() == entry["sha256"]
    with zipfile.ZipFile(OUT / "introkind-brand-kit.zip") as z:
        assert z.testzip() is None
        assert set(z.namelist()) == {"introkind-brand-kit/" + p for p in expected | {"manifest.json"}}
        for name in z.namelist():
            assert ".." not in Path(name).parts and not name.startswith("/")
            assert z.read(name) == (OUT / name.removeprefix("introkind-brand-kit/")).read_bytes()
    print(f"PASS: {len(svgs)} outlined SVGs preserve approved geometry; PNG/ICO sizes, "
          f"26 contrast pairs, self-contained guide, {len(expected)} file hashes and ZIP verified.")


if __name__ == "__main__":
    main()
