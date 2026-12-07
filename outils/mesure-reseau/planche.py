#!/usr/bin/env python3
"""Pour chaque réglage : retrouve, parmi les images reçues par la tablette, celle qui correspond à la même image de la
vidéo d'origine (même instant), calcule la netteté (PSNR, en dB : plus c'est haut, plus c'est fidèle) et fabrique
des planches avant/après : écran entier de la tablette et gros plan sur le visage, à la même image pour tous."""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

src_y4m, dossier = sys.argv[1], sys.argv[2]
reglages = [int(x) for x in os.environ.get('REGLAGES', '500,350,250').split(',')]

def lire_y4m(f, n_max=400):
    data = open(f, 'rb').read()
    tete, reste = data.split(b'\n', 1)
    w = int([t for t in tete.split() if t.startswith(b'W')][0][1:]); h = int([t for t in tete.split() if t.startswith(b'H')][0][1:])
    taille = w * h * 3 // 2; images = []; i = 0
    while i < len(reste) and len(images) < n_max:
        j = reste.index(b'\n', i) + 1
        y = np.frombuffer(reste[j:j + w * h], np.uint8).reshape(h, w)
        images.append(y); i = j + taille
    return images

sources = [np.asarray(Image.fromarray(y).resize((640, 360), Image.BICUBIC), dtype=np.float32) for y in lire_y4m(src_y4m)]
def luma(p):
    return np.asarray(Image.open(p).convert('L').resize((640, 360), Image.BICUBIC), dtype=np.float32)
def psnr(a, b):
    m = np.mean((a - b) ** 2); return 99 if m == 0 else 10 * np.log10(255 ** 2 / m)

# Une image de référence commune : la plus fréquemment retrouvée dans le premier réglage.
resultats = {}
for k in reglages:
    meilleurs = []
    for p in sorted(glob.glob(f'{dossier}/images-{k}/*.png')):
        y = luma(p)
        scores = [psnr(y, s) for s in sources]
        i = int(np.argmax(scores)); meilleurs.append((p, i, scores[i]))
    resultats[k] = meilleurs
moy = {k: round(float(np.mean([m[2] for m in v])), 1) for k, v in resultats.items() if v}
# Image de la source vue par tous les réglages (à ±1 image près).
communs = None
for k, v in resultats.items():
    s = set(i for _, i, _ in v); s |= set(i + 1 for i in s) | set(i - 1 for i in s)
    communs = s if communs is None else communs & s
cible = sorted(communs)[len(communs) // 2] if communs else resultats[reglages[0]][0][1]
choix = {}
for k, v in resultats.items():
    p, i, sc = min(v, key=lambda m: abs(m[1] - cible) * 100 - m[2])
    choix[k] = p

try:
    police = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 30)
except Exception:
    police = ImageFont.load_default()
mesures = {m['reception_kbps']: m for m in json.load(open(f'{dossier}/visio.json'))}
def etiquette(im, texte):
    d = ImageDraw.Draw(im); d.rectangle([0, 0, im.width, 46], fill=(255, 255, 255)); d.text((14, 8), texte, fill=(20, 20, 60), font=police)
    return im

# Écran de la tablette (1340x800, image du proche en plein écran, comme #call-remote : object-fit cover).
ecrans, visages = [], []
for k in reglages:
    im = Image.open(choix[k]).convert('RGB')
    W, H = 1340, 800; e = max(W / im.width, H / im.height)
    grand = im.resize((round(im.width * e), round(im.height * e)), Image.BICUBIC)
    x = (grand.width - W) // 2; y = (grand.height - H) // 2
    ecran = grand.crop((x, y, x + W, y + H))
    txt = f"{k} kbit/s : {mesures[k]['mo_par_minute_total']} Mo par minute"
    ecrans.append(etiquette(ecran.copy(), txt))
    # Gros plan : le tiers central, grossi 2 fois comme sur l'écran.
    cx, cy = ecran.width // 2, ecran.height // 2
    visages.append(etiquette(ecran.crop((cx - 335, cy - 300, cx + 335, cy + 200)).resize((670, 500)), txt))

def planche(ims, f, colonnes):
    w, h = ims[0].size; lignes = (len(ims) + colonnes - 1) // colonnes
    c = Image.new('RGB', (w * colonnes + 10 * (colonnes - 1), h * lignes + 10 * (lignes - 1)), 'white')
    for n, im in enumerate(ims): c.paste(im, ((n % colonnes) * (w + 10), (n // colonnes) * (h + 10)))
    c.save(f, quality=90)
planche(ecrans, f'{dossier}/planche-ecran.jpg', 1)
planche(visages, f'{dossier}/planche-visage.jpg', len(visages))
for k, e in zip(reglages, ecrans): e.save(f'{dossier}/ecran-{k}.jpg', quality=92)
json.dump({'psnr_moyen_db': moy, 'image_source_comparee': cible, 'images_choisies': {k: os.path.basename(v) for k, v in choix.items()}},
          open(f'{dossier}/netteté.json', 'w'), indent=2)
print(moy)
