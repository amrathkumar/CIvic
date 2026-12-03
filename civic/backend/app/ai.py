"""AI pipeline: YOLO11s finds road damage, EfficientNet-B0 grades severity of the main detection.

Both models are optional at runtime so the API works before training finishes:
  * no weights             -> stub result (Unclassified / Medium / confidence 0)
  * YOLO11s only           -> severity from how much of the photo the damage covers
  * YOLO11s + EfficientNet -> severity from the classifier looking at the cropped damage
"""
from pathlib import Path

from PIL import Image

from .config import settings

_yolo = None
_effnet = None  # (model, classes, transform)


def _yolo_model():
    global _yolo
    if _yolo is None and Path(settings.model_path).is_file():
        from ultralytics import YOLO  # lazy: the API starts without PyTorch installed

        _yolo = YOLO(settings.model_path)
    return _yolo


def _effnet_model():
    global _effnet
    if _effnet is None and Path(settings.severity_model_path).is_file():
        import torch
        from torchvision import models, transforms

        ckpt = torch.load(settings.severity_model_path, map_location="cpu")
        net = models.efficientnet_b0(weights=None)
        net.classifier[1] = torch.nn.Linear(net.classifier[1].in_features, len(ckpt["classes"]))
        net.load_state_dict(ckpt["state_dict"])
        net.eval()
        tf = transforms.Compose([
            transforms.Resize((224, 224)), transforms.ToTensor(),
            transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
        ])
        _effnet = (net, [c.capitalize() for c in ckpt["classes"]], tf)
    return _effnet


def _detect(image: Image.Image) -> list[dict] | None:
    """Return detections (box = normalised x1,y1,x2,y2), or None when no YOLO weights are installed."""
    model = _yolo_model()
    if model is None:
        return None
    r = model.predict(image, conf=settings.ai_conf, verbose=False)[0]
    w, h = image.size
    return [{
        "label": model.names[int(c)].replace("_", " ").capitalize(),
        "conf": round(float(p), 3),
        "box": [round(b[0] / w, 4), round(b[1] / h, 4), round(b[2] / w, 4), round(b[3] / h, 4)],
    } for b, c, p in zip(r.boxes.xyxy.tolist(), r.boxes.cls.tolist(), r.boxes.conf.tolist())]


def _classify(image: Image.Image) -> tuple[str, float] | None:
    """Severity from EfficientNet-B0, or None when no classifier weights are installed."""
    bundle = _effnet_model()
    if bundle is None:
        return None
    import torch

    net, classes, tf = bundle
    with torch.no_grad():
        probs = torch.softmax(net(tf(image).unsqueeze(0)), dim=1)[0]
    i = int(probs.argmax())
    return classes[i], round(float(probs[i]), 3)


def _area_severity(boxes: list[dict]) -> str:
    share = min(sum((b["box"][2] - b["box"][0]) * (b["box"][3] - b["box"][1]) for b in boxes), 1.0)
    return "High" if share >= 0.15 else "Medium" if share >= 0.04 else "Low"


def _crop(image: Image.Image, box: list[float], margin: float = 0.1) -> Image.Image:
    w, h = image.size
    x1, y1, x2, y2 = box
    mx, my = (x2 - x1) * margin, (y2 - y1) * margin
    return image.crop((round(max(x1 - mx, 0) * w), round(max(y1 - my, 0) * h),
                       round(min(x2 + mx, 1) * w), round(min(y2 + my, 1) * h)))


def analyse(image: Image.Image) -> dict:
    boxes = _detect(image)
    if boxes is None:
        sev = _classify(image)  # the classifier alone can still grade the whole photo
        return {"damage_type": "Unclassified", "severity": sev[0] if sev else "Medium",
                "confidence": sev[1] if sev else 0.0, "detections": [],
                "model": "efficientnet_b0" if sev else "stub"}
    if not boxes:
        return {"damage_type": "None detected", "severity": "Low", "confidence": 0.0,
                "detections": [], "model": "yolo11s"}
    top = max(boxes, key=lambda b: b["conf"])
    sev = _classify(_crop(image, top["box"]))
    return {"damage_type": top["label"], "severity": sev[0] if sev else _area_severity(boxes),
            "confidence": top["conf"], "detections": boxes,
            "model": "yolo11s+efficientnet_b0" if sev else "yolo11s"}
