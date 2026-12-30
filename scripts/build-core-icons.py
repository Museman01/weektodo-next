"""Regenerate the small Bootstrap Icons face; requires optional fontTools."""
from pathlib import Path
import json
import re
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = ROOT / "node_modules/bootstrap-icons"
SOURCE = ROOT / "src"
extensions = {".vue", ".js", ".mjs", ".scss", ".css", ".html"}
icons = set()
for file in SOURCE.rglob("*"):
    if file.suffix in extensions:
        icons.update(re.findall(r"\bbi-[a-z0-9-]+\b", file.read_text(encoding="utf-8")))
mapping = dict(re.findall(r'\.(bi-[a-z0-9-]+)::before\s*\{\s*content:\s*"\\([a-f0-9]+)"',
                          (PACKAGE / "font/bootstrap-icons.css").read_text()))
missing = icons - mapping.keys()
if missing:
    raise ValueError("Unknown icon names: " + ", ".join(sorted(missing)))
codepoints = sorted({int(mapping[name], 16) for name in icons})
manifest = {name: int(mapping[name], 16) for name in sorted(icons)}
font = TTFont(PACKAGE / "font/fonts/bootstrap-icons.woff", recalcTimestamp=False)
options = subset.Options()
options.flavor = "woff"
options.recalc_bounds = True
selector = subset.Subsetter(options=options)
selector.populate(unicodes=codepoints)
selector.subset(font)
font.flavor = "woff"
out = SOURCE / "assets/fonts/weektodo-core-icons.woff"
out.parent.mkdir(parents=True, exist_ok=True)
font.save(out)
with TTFont(out) as result:
    if set(result.getBestCmap()) != set(codepoints):
        raise ValueError("Generated face is missing glyphs")
ranges = ", ".join(f"U+{codepoint:04X}" for codepoint in codepoints)
css = f'''/*!
 * Bootstrap Icons (https://icons.getbootstrap.com/).
 * Copyright The Bootstrap Authors, licensed under MIT.
 * Subset of the original font; the full unmodified face remains a fallback.
 */
@font-face {{
  font-family: "bootstrap-icons";
  font-display: block;
  src: url("../fonts/weektodo-core-icons.woff") format("woff");
  unicode-range: {ranges};
}}
'''
(SOURCE / "assets/style/coreIcons.css").write_text(css, encoding="utf-8")
(ROOT / "scripts/core-icons.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
(ROOT / "public/fonts/Bootstrap-Icons-MIT.txt").write_bytes((PACKAGE / "LICENSE").read_bytes())
print(f"{len(icons)} icons, {out.stat().st_size} bytes")
