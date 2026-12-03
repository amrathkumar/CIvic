"""Fine-tune EfficientNet-B0 to grade the severity (low / medium / high) of a cropped damage photo.

    python train_severity_effnet_b0.py --data datasets/severity --epochs 25
Expects <data>/train/<class>/*.jpg and <data>/val/<class>/*.jpg (see make_severity_dataset.py).
Saves ../backend/models/severity_effnet_b0.pt with the class order inside, which the API reads.
"""
import argparse
import copy
from pathlib import Path

import torch
import torch.nn as nn
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]


def evaluate(model, loader, device):
    model.eval()
    ys, ps = [], []
    with torch.no_grad():
        for x, y in loader:
            ps += model(x.to(device)).argmax(1).cpu().tolist()
            ys += y.tolist()
    return ys, ps


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--epochs", type=int, default=25)
    ap.add_argument("--batch", type=int, default=64)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--out", default="../backend/models/severity_effnet_b0.pt")
    args = ap.parse_args()
    device = "cuda" if torch.cuda.is_available() else "cpu"

    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.7, 1.0)), transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(0.2, 0.2, 0.2), transforms.ToTensor(), transforms.Normalize(MEAN, STD)])
    val_tf = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(), transforms.Normalize(MEAN, STD)])
    train_ds = datasets.ImageFolder(Path(args.data) / "train", train_tf)
    val_ds = datasets.ImageFolder(Path(args.data) / "val", val_tf)
    classes = train_ds.classes  # alphabetical: ['high', 'low', 'medium']; saved with the weights
    train_dl = DataLoader(train_ds, args.batch, shuffle=True, num_workers=args.workers)
    val_dl = DataLoader(val_ds, args.batch, num_workers=args.workers)

    counts = torch.bincount(torch.tensor(train_ds.targets), minlength=len(classes)).float()
    weights = (counts.sum() / (len(classes) * counts.clamp(min=1))).to(device)  # rarer classes count more
    print("train images per class:", dict(zip(classes, counts.int().tolist())))

    model = models.efficientnet_b0(weights=models.EfficientNet_B0_Weights.IMAGENET1K_V1)
    model.classifier[1] = nn.Linear(model.classifier[1].in_features, len(classes))
    model.to(device)
    loss_fn = nn.CrossEntropyLoss(weight=weights, label_smoothing=0.1)
    opt = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=args.epochs)

    best_f1, best_state = -1.0, None
    for epoch in range(1, args.epochs + 1):
        model.train()
        total = 0.0
        for x, y in train_dl:
            x, y = x.to(device), y.to(device)
            opt.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward()
            opt.step()
            total += loss.item() * len(y)
        sched.step()
        ys, ps = evaluate(model, val_dl, device)
        f1 = f1_score(ys, ps, average="macro")
        acc = sum(a == b for a, b in zip(ys, ps)) / len(ys)
        print(f"epoch {epoch:02d}  loss {total / len(train_ds):.4f}  val acc {acc:.3f}  macro-F1 {f1:.3f}")
        if f1 > best_f1:
            best_f1, best_state = f1, copy.deepcopy(model.state_dict())

    model.load_state_dict(best_state)
    ys, ps = evaluate(model, val_dl, device)
    print(classification_report(ys, ps, target_names=classes, digits=3))
    print("confusion matrix (rows = true, cols = predicted):", classes)
    print(confusion_matrix(ys, ps))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    torch.save({"state_dict": best_state, "classes": classes, "arch": "efficientnet_b0", "val_macro_f1": best_f1}, out)
    print(f"Saved best model (macro-F1 {best_f1:.3f}) to {out}")


if __name__ == "__main__":
    main()
