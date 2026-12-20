"""Detect faces in a folder of paintings and write <folder>/faces.json ({file: [[x, y, w, h], ...]}, largest first).
Needs an OpenCV build with Haar cascades (OpenCV 5 dropped them), e.g.:
    pip install --target /tmp/cv4 opencv-python-headless==4.10.0.84 "numpy<2.3"
    PYTHONPATH=/tmp/cv4 python faces.py ../../sources/hf_paintings4/life
"""
import glob, json, os, sys
import cv2

det = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
alt = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml")
for folder in sys.argv[1:]:
    out = {}
    for f in sorted(glob.glob(os.path.join(folder, "*.jpg"))):
        img = cv2.imread(f)
        g = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
        m = img.shape[1] // 16
        fs = list(det.detectMultiScale(g, 1.08, 6, minSize=(m, m))) or list(alt.detectMultiScale(g, 1.08, 4, minSize=(m, m)))
        out[os.path.basename(f)] = sorted([[int(v) for v in r] for r in fs], key=lambda r: -r[2])
    json.dump(out, open(os.path.join(folder, "faces.json"), "w"), indent=0)
    print(folder, sum(1 for v in out.values() if v), "/", len(out), "with faces")
