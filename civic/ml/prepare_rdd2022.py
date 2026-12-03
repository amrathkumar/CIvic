"""Convert the RDD2022 road-damage dataset (Pascal VOC XML) to the YOLO format Ultralytics trains on.

Expected input layout (as downloaded from the RDD2022 / CRDDC2022 release):
    RDD2022/<Country>/train/images/*.jpg
    RDD2022/<Country>/train/annotations/xmls/*.xml        (the "test" splits have no labels, so they are not used)

Usage:
    python prepare_rdd2022.py --src RDD2022 --out datasets/rdd --countries India
    python prepare_rdd2022.py --src RDD2022 --out datasets/rdd --countries India Japan Czech --val-pct 10

Output: <out>/images/{train,val}, <out>/labels/{train,val}, <out>/data.yaml
"""
import argparse
import hashlib
import shutil
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

from PIL import Image

# RDD2022 codes -> class ids. Other codes (e.g. D01, D11, D43, D44, D50) are counted and skipped.
CLASSES = {"D00": "longitudinal_crack", "D10": "transverse_crack", "D20": "alligator_crack", "D40": "pothole"}
IDS = {code: i for i, code in enumerate(CLASSES)}


def is_val(stem: str, pct: int) -> bool:
    """Deterministic split: the same image always lands in the same set, however often you re-run."""
    return int(hashlib.md5(stem.encode()).hexdigest()[:8], 16) % 100 < pct


def convert_xml(xml_path: Path, img_path: Path, skipped: Counter) -> list[str]:
    root = ET.parse(xml_path).getroot()
    size = root.find("size")
    w = int(size.findtext("width", "0")) if size is not None else 0
    h = int(size.findtext("height", "0")) if size is not None else 0
    if not w or not h:
        with Image.open(img_path) as im:
            w, h = im.size
    lines = []
    for obj in root.iter("object"):
        code = (obj.findtext("name") or "").strip()
        if code not in IDS:
            skipped[code] += 1
            continue
        b = obj.find("bndbox")
        x1, y1, x2, y2 = (float(b.findtext(k)) for k in ("xmin", "ymin", "xmax", "ymax"))
        x1, x2 = max(0.0, min(x1, w)), max(0.0, min(x2, w))
        y1, y2 = max(0.0, min(y1, h)), max(0.0, min(y2, h))
        if x2 - x1 < 2 or y2 - y1 < 2:
            continue
        lines.append(f"{IDS[code]} {(x1 + x2) / 2 / w:.6f} {(y1 + y2) / 2 / h:.6f} {(x2 - x1) / w:.6f} {(y2 - y1) / h:.6f}")
    return lines


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True, help="RDD2022 root folder")
    ap.add_argument("--out", default="datasets/rdd")
    ap.add_argument("--countries", nargs="+", default=["India"])
    ap.add_argument("--val-pct", type=int, default=10, help="percent of images held out for validation")
    ap.add_argument("--symlink", action="store_true", help="link instead of copy images (saves disk)")
    ap.add_argument("--drop-empty", action="store_true", help="skip images with no kept boxes (default keeps them as negatives)")
    args = ap.parse_args()

    src, out = Path(args.src), Path(args.out).resolve()
    skipped, counts, n_img = Counter(), Counter(), Counter()
    for split in ("train", "val"):
        (out / "images" / split).mkdir(parents=True, exist_ok=True)
        (out / "labels" / split).mkdir(parents=True, exist_ok=True)

    for country in args.countries:
        imgs, xmls = src / country / "train" / "images", src / country / "train" / "annotations" / "xmls"
        if not imgs.is_dir() or not xmls.is_dir():
            raise SystemExit(f"Expected {imgs} and {xmls}. Check --src and --countries against the dataset folders.")
        for xml in sorted(xmls.glob("*.xml")):
            img = next((p for e in (".jpg", ".jpeg", ".png") if (p := imgs / f"{xml.stem}{e}").exists()), None)
            if img is None:
                continue
            lines = convert_xml(xml, img, skipped)
            if not lines and args.drop_empty:
                continue
            split = "val" if is_val(f"{country}_{xml.stem}", args.val_pct) else "train"
            name = f"{country}_{img.name}"
            dst = out / "images" / split / name
            if not dst.exists():
                (dst.symlink_to(img.resolve()) if args.symlink else shutil.copy2(img, dst))
            (out / "labels" / split / f"{Path(name).stem}.txt").write_text("\n".join(lines) + ("\n" if lines else ""))
            n_img[split] += 1
            counts.update(int(l.split()[0]) for l in lines)

    names = "\n".join(f"  {i}: {n}" for i, n in enumerate(CLASSES.values()))
    (out / "data.yaml").write_text(f"path: {out}\ntrain: images/train\nval: images/val\nnames:\n{names}\n")
    print(f"Images: train={n_img['train']} val={n_img['val']}")
    print("Boxes per class:", {n: counts[i] for i, n in enumerate(CLASSES.values())})
    if skipped:
        print("Skipped other damage codes:", dict(skipped))
    print(f"Wrote {out / 'data.yaml'}")


if __name__ == "__main__":
    main()
