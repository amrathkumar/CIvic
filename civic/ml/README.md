# ML: model development (Python + PyTorch + Ultralytics)

| Step | Script | Notebook |
|---|---|---|
| Convert RDD2022 (Pascal VOC) to YOLO format | `prepare_rdd2022.py` | `notebooks/01_train_yolo11s.ipynb` |
| Train YOLO11s detector | `train_yolo11s.py` | `notebooks/01_train_yolo11s.ipynb` |
| Crop damage boxes into provisional severity classes | `make_severity_dataset.py` | `notebooks/02_train_efficientnet_b0.ipynb` |
| Train EfficientNet-B0 severity classifier | `train_severity_effnet_b0.py` | `notebooks/02_train_efficientnet_b0.ipynb` |

Outputs go to `../backend/models/` (`yolo11s_road.pt`, `severity_effnet_b0.pt`); the API loads them on start.
Run the notebooks on a Colab or Kaggle GPU. The data-conversion scripts were tested on synthetic data; the training scripts were syntax-checked only, so expect to tune epochs, batch size and the severity thresholds on your real data.
