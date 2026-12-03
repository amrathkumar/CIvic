"""Train YOLO11s for road-damage detection (run on a Colab / Kaggle GPU).

    python train_yolo11s.py --data datasets/rdd/data.yaml --epochs 100
Copies the best weights to ../backend/models/yolo11s_road.pt, which the API loads automatically.
"""
import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True, help="data.yaml from prepare_rdd2022.py")
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--device", default="0", help="GPU id, or 'cpu'")
    ap.add_argument("--project", default="runs")
    ap.add_argument("--name", default="yolo11s_road")
    ap.add_argument("--out", default="../backend/models/yolo11s_road.pt")
    args = ap.parse_args()

    model = YOLO("yolo11s.pt")  # COCO-pretrained YOLO11s
    model.train(data=args.data, epochs=args.epochs, imgsz=args.imgsz, batch=args.batch, device=args.device,
                project=args.project, name=args.name, patience=20, cos_lr=True, exist_ok=True)
    metrics = model.val()
    print(f"Validation: mAP50={metrics.box.map50:.3f}  mAP50-95={metrics.box.map:.3f}")
    for name, ap50 in zip(model.names.values(), metrics.box.ap50):
        print(f"  {name}: AP50={ap50:.3f}")

    best = Path(model.trainer.best)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(best, out)
    print(f"Saved {best} -> {out}")


if __name__ == "__main__":
    main()
