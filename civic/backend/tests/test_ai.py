"""AI orchestration logic, tested with fake models (no PyTorch needed)."""
from PIL import Image

from app import ai

IMG = Image.new("RGB", (200, 100))
BOX = {"label": "Pothole", "conf": 0.9, "box": [0.1, 0.1, 0.6, 0.9]}  # covers 40% of the photo


def patch(monkeypatch, detect, classify):
    monkeypatch.setattr(ai, "_detect", lambda im: detect)
    monkeypatch.setattr(ai, "_classify", lambda im: classify)


def test_stub_without_weights(monkeypatch):
    patch(monkeypatch, None, None)
    r = ai.analyse(IMG)
    assert (r["damage_type"], r["severity"], r["confidence"], r["model"]) == ("Unclassified", "Medium", 0.0, "stub")


def test_classifier_only(monkeypatch):
    patch(monkeypatch, None, ("High", 0.8))
    r = ai.analyse(IMG)
    assert r["severity"] == "High" and r["model"] == "efficientnet_b0"


def test_nothing_detected(monkeypatch):
    patch(monkeypatch, [], None)
    assert ai.analyse(IMG)["damage_type"] == "None detected"


def test_yolo_with_area_rule(monkeypatch):
    patch(monkeypatch, [BOX, {**BOX, "conf": 0.4, "label": "Longitudinal crack"}], None)
    r = ai.analyse(IMG)
    assert r["damage_type"] == "Pothole" and r["severity"] == "High" and r["model"] == "yolo11s"
    small = {"label": "Pothole", "conf": 0.7, "box": [0.4, 0.4, 0.5, 0.5]}  # 1% of the photo
    patch(monkeypatch, [small], None)
    assert ai.analyse(IMG)["severity"] == "Low"


def test_yolo_plus_effnet(monkeypatch):
    seen = {}
    monkeypatch.setattr(ai, "_detect", lambda im: [BOX])

    def fake_classify(im):
        seen["size"] = im.size
        return "Medium", 0.77

    monkeypatch.setattr(ai, "_classify", fake_classify)
    r = ai.analyse(IMG)
    assert r["severity"] == "Medium" and r["model"] == "yolo11s+efficientnet_b0"
    assert seen["size"] == (120, 96)  # box 0.1-0.6 x 0.1-0.9 plus a 10% margin, in pixels


def test_crop_stays_inside_image():
    assert ai._crop(IMG, [0.0, 0.0, 1.0, 1.0]).size == (200, 100)
