#!/usr/bin/env python3
"""Build web subsets from the official CN variable WOFF2s and retain their OFL notices."""
from pathlib import Path
import hashlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[2]
out = root / "public/fonts/cjk"
out.mkdir(parents=True, exist_ok=True)
samples = "安排本周任务 · Plan your week 整理会议记录 · Review meeting notes"
common = set(map(ord, samples))
for name in ("zh-CN.json", "en.json"):
    common |= set(map(ord, (root/"src/assets/languages"/name).read_text(encoding="utf-8")))
common |= set(range(0x20, 0x100)) | set(range(0x2000, 0x2070))
level1 = set()
for i in range(0xb0, 0xd8):
    for j in range(0xa1, 0xff):
        try:
            level1.add(ord(bytes((i, j)).decode("gb2312")))
        except UnicodeDecodeError:
            pass

def unicode_ranges(cps):
    intervals = []
    for cp in sorted(cps):
        if intervals and intervals[-1][1] == cp - 1:
            intervals[-1][1] = cp
        else:
            intervals.append([cp, cp])
    return ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in intervals)

def rename_font(font, family):
    # The upstream OFL reserves 'Source'. Replace identifying names in these derivatives.
    records=font["name"].names
    ps=family.replace(" ", "")
    explicit={1:family,3:ps,4:family,6:ps,16:family,18:family,20:ps,21:family,25:ps}
    for rec in records:
        if rec.nameID in explicit:
            rec.string=explicit[rec.nameID]
        elif rec.nameID not in (0,7,8,9,11,13,14):
            try: val=rec.toUnicode()
            except UnicodeError: continue
            if re.search(r"Source\s*Han\s*(Sans|Serif)(?:\s*CN)?",val,re.I):
                rec.string=re.sub(r"Source\s*Han\s*(Sans|Serif)(?:\s*CN)?",family,val,flags=re.I)

rules=["/* Optional fonts; browsers request only the ranges needed by the selected face. */"]
for path, family, stem in zip(sys.argv[1:], ("Planner Sans SC", "Planner Serif SC"), ("sans","serif"), strict=True):
    with TTFont(path, recalcTimestamp=False) as original:
        all_cps=set(original.getBestCmap())
        axes=[axis for axis in original["fvar"].axes if axis.axisTag=="wght"]
        weights=f"{axes[0].minValue:g} {axes[0].maxValue:g}"
    rest=sorted(all_cps-common-level1)
    packs=[common&all_cps, (level1-common)&all_cps]+[set(rest[i:i+3400]) for i in range(0,len(rest),3400)]
    for i, cps in enumerate(packs):
        if not cps: continue
        with TTFont(path, recalcTimestamp=False) as font:
            rename_font(font, family)
            options=subset.Options()
            options.name_IDs=["*"]; options.name_languages=["*"]
            cutter=subset.Subsetter(options=options)
            cutter.populate(unicodes=cps)
            cutter.subset(font)
            font.flavor="woff2"
            temp=out/f"{stem}-{i}.woff2"
            font.save(temp)
        stamp=hashlib.sha256(temp.read_bytes()).hexdigest()[:10]
        file=temp.with_name(f"{stem}-{i}-{stamp}.woff2")
        temp.rename(file)
        with TTFont(file) as check:
            assert set(check.getBestCmap())==cps, file
            assert all("Source" not in n.toUnicode() for n in check["name"].names if n.nameID in (1,4,6,16,25)), file
        rules.append(f'@font-face {{ font-family:"{family}";font-style:normal;font-weight:{weights};font-display:swap;src:url("cjk/{file.name}") format("woff2");unicode-range:{unicode_ranges(cps)}; }}')
        print(f"{file.name} {len(cps)} glyph codes {file.stat().st_size} bytes",flush=True)
(root/"public/fonts/planner-cjk.css").write_text("\n".join(rules)+"\n",encoding="utf-8")
