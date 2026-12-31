"""Rifa cadenza/pacchetti.json: i pacchetti Python dell'addestramento a versione e impronta fisse, indirette comprese. Torch e numpy restano quelli
   della macchina. Si lancia a mano, solo per cambiare versioni: python cadenza/pacchetti.py"""
import os, sys
QUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(QUI, '..', 'avatar'))
import pacchetti as P
RADICI = ['transformers==5.2.0', 'diffusers==0.29.0', 'conformer==0.3.2', 's3tokenizer', 'omegaconf', 'pyloudnorm', 'speechbrain', 'librosa', 'soundfile', 'einops', 'safetensors', 'praat-parselmouth', 'huggingface_hub']
P.PY = ('3.13',)   # solo Colab; con Kaggle collegato servirebbero anche gli altri
if __name__ == '__main__': P.scrivi(RADICI, os.path.join(QUI, 'pacchetti.json'), 'chatterbox', 'cc812d31d4a9b05452a1b906b086f5417a4cbd4a')
