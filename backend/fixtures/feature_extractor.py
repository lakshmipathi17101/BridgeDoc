"""
feature_extractor.py
A tiny, non-NDA Python example mimicking research code: extracts a 128-D
embedding from a face image using a pretrained model. Uses positional args,
prints to stdout, no logging, no docstrings, no input validation.
"""

import sys
import numpy as np
import cv2
import torch
from torchvision import transforms


_MODEL = None
_DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

_TRANSFORM = transforms.Compose([
    transforms.ToPILImage(),
    transforms.Resize((160, 160)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5]),
])


def _load_model(weights_path):
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    _MODEL = torch.jit.load(weights_path, map_location=_DEVICE)
    _MODEL.eval()
    return _MODEL


def extract(image_path, weights_path):
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(image_path)
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    tensor = _TRANSFORM(img).unsqueeze(0).to(_DEVICE)
    model = _load_model(weights_path)
    with torch.no_grad():
        emb = model(tensor).cpu().numpy().flatten()
    # L2 normalise
    emb = emb / (np.linalg.norm(emb) + 1e-9)
    return emb


if __name__ == "__main__":
    image_path = sys.argv[1]
    weights_path = sys.argv[2]
    emb = extract(image_path, weights_path)
    print(",".join(f"{x:.6f}" for x in emb))
