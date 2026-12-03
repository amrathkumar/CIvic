"""Build a starter dataset for the EfficientNet-B0 severity classifier from YOLO-labelled damage boxes.

Each box is cropped (with a 10% margin) and given a PROVISIONAL severity from how much of the photo it covers.
RDD2022 has no severity labels, so these are bootstrap labels: REVIEW AND CORRECT THEM (move the crops between
the low/medium/high folders, ideally with an engineer or ward official) before training. The cut-offs below
are guesses, not standards; adjust them with `--thresholds` or replace them with human labels.

Usage:
    python make_severity_dataset.py --yolo datasets/rdd --out datasets/severity
Output: <out>/{train,val}/{low,medium,high}/*.jpg and <out>/provisional_labels.csv
"""
import argparse
import csv
from pathlib import Path

from PIL import Image

NAMES = ["longitudinal_crack", "transverse_crack", "alligator_crack", "pothole"]  # same order as prepare_rdd2022.py
# (high >= , medium >=) as a share of the whole photo covered by the box
DEFAULT = {"pothole": (0.02, 0.005), "alligator_crack": (0.08, 0.02),
           "longitudinal_crack": (0.10, 0.03), "transverse_crack": (0.10, 0.03)}


def severity(cls_name: str, share: float, th: dict) -> str:
    high, med = th[cls_name]
    return "high" if share >= high else "medium" if share >= med else "low"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--yolo", required=True, help="output folder of prepare_rdd2022.py")
    ap.add_argument("--out", default="datasets/severity")
    ap.add_argument("--min-px", type=int, default=32, help="skip crops smaller than this (width or height)")
    args = ap.parse_args()

    yolo, out = Path(args.yolo), Path(args.out)
    rows, counts = [], {}
    for split in ("train", "val"):
        for sev in ("low", "medium", "high"):
            (out / split / sev).mkdir(parents=True, exist_ok=True)
        for label in sorted((yolo / "labels" / split).glob("*.txt")):
            img_path = next((p for p in (yolo / "images" / split).glob(f"{label.stem}.*")), None)
            if img_path is None or not label.read_text().strip():
                continue
            with Image.open(img_path) as im:
                im = im.convert("RGB")
                w, h = im.size
                for k, line in enumerate(label.read_text().splitlines()):
                    c, cx, cy, bw, bh = line.split()
                    cx, cy, bw, bh = (float(v) for v in (cx, cy, bw, bh))
                    share = bw * bh
                    mx, my = bw * 0.1, bh * 0.1
                    box = (max(cx - bw / 2 - mx, 0) * w, max(cy - bh / 2 - my, 0) * h,
                           min(cx + bw / 2 + mx, 1) * w, min(cy + bh / 2 + my, 1) * h)
                    if box[2] - box[0] < args.min_px or box[3] - box[1] < args.min_px:
                        continue
                    sev = severity(NAMES[int(c)], share, DEFAULT)
                    dst = out / split / sev / f"{label.stem}_{k}.jpg"
                    im.crop(tuple(round(v) for v in box)).save(dst, quality=92)
                    rows.append([split, str(dst.relative_to(out)), NAMES[int(c)], f"{share:.5f}", sev])
                    counts[(split, sev)] = counts.get((split, sev), 0) + 1
    with open(out / "provisional_labels.csv", "w", newline="") as f:
        csv.writer(f).writerows([["split", "file", "damage_class", "area_share", "provisional_severity"], *rows])
    print("Crops:", {f"{s}/{v}": n for (s, v), n in sorted(counts.items())})
    print("These severity labels are provisional. Review them before training.")


if __name__ == "__main__":
    main()
