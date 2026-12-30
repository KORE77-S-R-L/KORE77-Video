#!/bin/bash
# Modelli dei controlli, a versione e impronta fisse: YuNet (MIT), SFace (Apache 2.0), punti del volto di MediaPipe (Apache 2.0).
set -euo pipefail
mkdir -p "$1"; cd "$1"; H=https://huggingface.co/opencv
curl -fsSL --retry 4 -o yunet.onnx "$H/face_detection_yunet/resolve/3cc26e7f1014a5ee5d74a42acee58bafc9d0a310/face_detection_yunet_2023mar.onnx"
curl -fsSL --retry 4 -o sface.onnx "$H/face_recognition_sface/resolve/3d7082438a6e4551e840c9b2bb60b71e8da4b524/face_recognition_sface_2021dec.onnx"
curl -fsSL --retry 4 -o punti.task https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
echo '8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4  yunet.onnx
0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79  sface.onnx
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  punti.task' | sha256sum -c --quiet
