#!/usr/bin/env python3
"""Cartes françaises de sets fan-made du Marvel Champions Custom Project (par Nugget) : les scénarios Vermine
(set « Vermin »), Scorpion et Le Lézard (« The Lizard », cycle 1), Le Vautour (« Vulture », cycle 2), les sets modulaires Instincts Sauvages (« Feral
Instincts »), Esclaves du Lézard (« Lizard Thralls ») et Vautour Rouge (« Red Vulture »), les environnements du Mode Chasseur de la campagne (« Campaign - Hunter Mode ») et les cartes de la
campagne elle-même, Le Pavillon de Chasse (« The Lodge », PDF « Hunting Season »), avec sa feuille de campagne.

Lit les scans anglais d'un set (1500 × 2150 px, 2150 × 1500 pour les manigances), efface leurs textes (titre,
bandeaux noirs, encadré de texte, pied) et y écrit la traduction (docs/vermine.md, docs/scorpion.md, docs/lezard.md,
docs/vautour.md, docs/instincts-sauvages.md, docs/esclaves-du-lezard.md, docs/vautour-rouge.md, docs/mode-chasseur.md, docs/pavillon-de-chasse.md). Un scan d'une autre résolution, aux
mêmes proportions, est d'abord remis à cette taille (1453 × 2081 px pour deux cartes du Mode Chasseur et pour tout le
Lézard). L'illustration, le cadre, les
statistiques, les icônes et la ligne des crédits restent
ceux de la carte d'origine, comme le titre et le pied quand ils ne changent pas en français (une carte sans `title`
ou sans `footer` les garde : « Scorpion », « SCORPION (7/24) »…).

    python scripts/fan-made-cards.py <set> <dossier des scans anglais> <dossier de sortie> [identifiant…]

<set> : vermine, scorpion, lezard, vautour, instincts-sauvages, esclaves-du-lezard, vautour-rouge, mode-chasseur ou pavillon-de-chasse (clés de
SETS). Les scans
portent le numéro de la carte dans le set (1.png, 2.png…, colonne `src` des cartes ; 4b.png pour un verso de Scorpion
du Lézard ou du Vautour, 1b.png pour la face Lézard de son méchant ; pour Vermine et le Mode Chasseur, le numéro sous lequel ils
ont été fournis ; pour le Pavillon de Chasse, la place de la carte dans le PDF, 1 à 46 ; pour le Vautour Rouge, extraits
de son PDF « PrintFiles », la manigance remise à l'horizontale). La sortie suit les
identifiants de la table : vrm-NN.png, scp-NN.png, lez-NN.png, vtr-NN.png, ins-NN.png, esl-NN.png, vro-NN.png, chs-NN.png, pdc-NN.png (NN = numéro du
premier exemplaire dans le set, ou place dans le PDF), .b.png pour le verso des manigances principales et des méchants
à deux faces. Une seule image par carte, comme
pour Kraven : les exemplaires d'une même carte ne diffèrent que par leur numéro (« 7/29 », « 8/29 »…), sauf les quatre
Esclaves du Lézard, qui ont chacun leur illustration (une image par exemplaire).
Le Pavillon de Chasse a aussi une feuille, journal.png (`sheets` de SETS) : identifiant `journal`.

Effacement : dans chaque zone, les pixels gris foncé (le texte : sombre et sans couleur, contrairement au cadre)
sont grossis de quelques pixels, puis remplacés par la moyenne de leur voisinage sans texte, à plusieurs échelles ;
le fond (papier et rayons) reste ainsi continu. Le texte blanc des bandeaux noirs est recouvert de noir ; quand le
français est plus long, le bandeau noir en biais du pied est prolongé avec la même pente. Sur la feuille de
campagne, le texte blanc à contour est recouvert de la couleur unie de son bandeau, et ce qui en déborde est refait
avec l'illustration située juste au-dessus (décalage choisi pour que les traits continuent) ou avec le papier.

Polices : celles des cartes Marvel Champions (liste de Hall of Heroes LCG, hallofheroeslcg.com/custom-content),
ou des équivalents gratuits pour les payantes. Elles sont cherchées dans le premier dossier `polices` trouvé en
remontant depuis le dossier des scans, puis dans les polices de Windows et du profil de l'utilisateur :
- titre : Exo 2 Bold, en petites capitales (Google Fonts, la police d'origine) ;
- texte : Nunito Sans Regular, Bold, Italic, Bold Italic (Google Fonts, à la place d'Avenir Next LT Pro, payante ;
  le gras italique est une instance de la version variable, wght 700, opsz 12, celle des trois autres) ;
  feuille de campagne : Nunito Sans SemiBold pour les libellés, Bold Italic épaissi pour les titres ;
- traits : Komika Title Axis ; citations : Komika Text Italic (Apostrophic Labs, gratuites, celles d'origine) ;
- MNG, ATQ : Jost Black (Google Fonts, à la place de Futura ExtraBlack, payante) ;
- bandeaux et pied : Barlow Condensed Medium (Windows, à la place de Futura Condensed Medium, payante) ;
- ★ et → : Segoe UI Symbol (Windows).
Les icônes du texte ({RAT}, {JOUEUR}, {ENERGIE}, {PHYSIQUE}, {MENTAL}, {BOOST}) et l'icône « par joueur » du pied des méchants
sont reprises des cartes d'origine (`icons` et `player` de SETS). Dans le texte, **…** est en gras, __…__ en italique,
***…*** en gras italique (« Mode Chasseur uniquement. ») et ^^…^^ dans la police des traits (« un attachement
^^QUEUE^^ »).

Demande Pillow et numpy (pip install pillow numpy).
"""
import math
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# --- polices -----------------------------------------------------------------------------------------------------

FONT_DIRS = [r'C:\Windows\Fonts', os.path.join(os.environ.get('LOCALAPPDATA', ''), r'Microsoft\Windows\Fonts')]
FONT_FILES = {
    'r': 'NunitoSans-Regular.ttf',       # texte
    'b': 'NunitoSans-Bold.ttf',          # mots-clés (Réponse forcée, Boost…)
    'i': 'NunitoSans-Italic.ttf',        # parenthèses de la manigance 1A
    'bi': 'NunitoSans-BoldItalic.ttf',   # « Mode Chasseur uniquement. » ; titres de la feuille de campagne (épaissis)
    'sb': 'NunitoSans-SemiBold.ttf',     # libellés de la feuille de campagne
    'title': 'Exo2-Bold.ttf',            # titre (capitales et petites capitales)
    'flavor': 'KomikaText-Italic.ttf',   # citations et textes d'ambiance
    'trait': 'KomikaTitle-Axis.ttf',     # ligne des traits
    'label': 'BarlowCondensed-Medium.ttf',  # bandeaux noirs (type, pied)
    'stat': 'Jost-Black.ttf',            # MNG, ATQ
    'sym': 'seguisym.ttf',               # ★, →
}
_fonts = {}


def font(style, size):
    key = (style, round(size * 4) / 4)
    if key not in _fonts:
        for folder in FONT_DIRS:
            path = os.path.join(folder, FONT_FILES[style])
            if os.path.exists(path):
                _fonts[key] = ImageFont.truetype(path, key[1])
                break
        else:
            raise SystemExit(f'Police introuvable : {FONT_FILES[style]}')
    return _fonts[key]


def cap_height(style, size):
    """Hauteur des capitales (celle de « H »), en pixels."""
    return -font(style, size).getbbox('H', anchor='ls')[1]


def size_for_cap(style, cap):
    return cap * 100 / cap_height(style, 100)


# --- effacement ----------------------------------------------------------------------------------------------------

def box_blur(a, r):
    """Moyenne glissante de côté 2r+1 sur les deux premiers axes, bords répétés."""
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis)
        n = a.shape[axis]
        a = (np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, np.arange(n), axis=axis)) / (2 * r + 1)
    return a


def smooth(a, r):
    for _ in range(3):
        a = box_blur(a, r)
    return a


def grow(mask, r):
    return np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(2 * r + 1))) > 127


def fill_holes(sub, holes, samples):
    """Remplace les pixels `holes` par la moyenne pondérée des pixels `samples` voisins, du plus proche au plus loin."""
    weight = (samples & ~holes).astype(np.float32)
    out = sub.copy()
    todo = holes.copy()
    for r in (3, 8, 20, 50, 120):
        num = smooth(sub * weight[..., None], r)
        den = smooth(weight, r)
        ok = todo & (den > (0.2 if r < 120 else 1e-4))   # au dernier passage, tout papier, même lointain, convient
        out[ok] = num[ok] / den[ok][:, None]
        todo &= ~ok
    return out


def fill_rays(sub, holes, samples, center, reach=500):
    """Remplit `holes` le long des rayons d'un fond qui partent de `center` (coordonnées de `sub`) : chaque pixel prend
    l'interpolation du premier pixel de fond trouvé de part et d'autre sur son rayon. Les rayons du fond restent
    nets là où une moyenne les noierait. Les pixels sans fond sur leur rayon passent par `fill_holes`."""
    ys, xs = np.nonzero(holes)
    dx, dy = xs - center[0], ys - center[1]
    d = np.hypot(dx, dy) + 1e-6
    ux, uy = dx / d, dy / d
    h, w = holes.shape
    ok = samples & ~holes
    num = np.zeros((len(xs), 3), np.float32)
    den = np.zeros(len(xs), np.float32)
    for sign in (1, -1):
        todo = np.arange(len(xs))
        for k in range(1, reach):
            px = np.rint(xs[todo] + sign * k * ux[todo]).astype(int)
            py = np.rint(ys[todo] + sign * k * uy[todo]).astype(int)
            inside = (px >= 0) & (px < w) & (py >= 0) & (py < h)
            if sign < 0:
                inside &= k < d[todo]           # vers le centre, sans passer sur le rayon opposé
            hit = np.zeros(len(todo), bool)
            hit[inside] = ok[py[inside], px[inside]]
            i = todo[hit]
            num[i] += sub[py[hit], px[hit]] / k
            den[i] += 1 / k
            todo = todo[~hit & inside]
            if not len(todo):
                break
    out = fill_holes(sub, holes, samples)
    found = den > 0
    out[ys[found], xs[found]] = num[found] / den[found][:, None]
    return out


def fill_along_y(sub, holes, samples):
    """Remplit `holes` colonne par colonne, entre les pixels de fond trouvés au-dessus et au-dessous : exact pour un
    dégradé qui ne varie qu'en x (la bande du titre vertical des améliorations)."""
    out = sub.copy()
    ok = samples & ~holes
    for x in np.nonzero(holes.any(axis=0))[0]:
        ys = np.nonzero(ok[:, x])[0]
        if len(ys) < 2:
            continue
        hy = np.nonzero(holes[:, x])[0]
        for c in range(3):
            out[hy, x, c] = np.interp(hy, ys, sub[ys, x, c])
    return out


def erase_dark(arr, rects, thr=150, chroma=40, spread=3, paper_chroma=75, rays=None, along=None):
    """Efface le texte gris foncé des rectangles (x0, y0, x1, y1) en le remplaçant par le papier voisin.

    Seul le papier (clair et peu coloré, moins de `paper_chroma` d'écart entre canaux ; plus pour un fond doré) sert
    de fond : les filets du cadre et l'illustration ne déteignent pas. Un second passage reprend les bords
    d'antialiasing restés un peu plus sombres que le fond reconstitué. Avec `rays` (point de la carte d'où partent les
    rayons du fond), le remplissage suit ces rayons au lieu de les noyer dans une moyenne ; avec `along='y'`, il
    interpole chaque colonne (fond qui ne varie qu'en x)."""
    m = 90
    h, w = arr.shape[:2]
    x0 = max(0, min(r[0] for r in rects) - m)
    y0 = max(0, min(r[1] for r in rects) - m)
    x1 = min(w, max(r[2] for r in rects) + m)
    y1 = min(h, max(r[3] for r in rects) + m)
    sub = arr[y0:y1, x0:x1].astype(np.float32)
    region = np.zeros(sub.shape[:2], bool)
    for rx0, ry0, rx1, ry1 in rects:
        region[ry0 - y0:ry1 - y0, rx0 - x0:rx1 - x0] = True
    lum = sub.mean(axis=2)
    col = sub.max(axis=2) - sub.min(axis=2)
    paper = (lum > 110) & (col < paper_chroma)
    text = grow(region & (lum < thr) & (col < chroma), spread)
    if along == 'y':
        fill = lambda holes, samples: fill_along_y(sub, holes, samples)
    elif rays:     # fond à rayons contrastés (doré) : remplissage le long des rayons, issus du point `rays` de la carte
        fill = lambda holes, samples: fill_rays(sub, holes, samples, (rays[0] - x0, rays[1] - y0))
    else:
        fill = lambda holes, samples: fill_holes(sub, holes, samples)
    out = fill(text, paper)
    fringe = region & ~text & (out.mean(axis=2) - lum > 18) & (col < chroma)
    if fringe.any():
        out = fill(text | grow(fringe, 2), paper)
    arr[y0:y1, x0:x1] = out.clip(0, 255).astype(np.uint8)


def fill(arr, rect, color=(0, 0, 0)):
    x0, y0, x1, y1 = rect
    arr[y0:y1, x0:x1] = color


def fill_polygon(img, points, color=(0, 0, 0), ss=4):
    """Peint un polygone aux bords lissés (dessiné `ss` fois plus grand, puis réduit)."""
    x0, y0 = int(min(p[0] for p in points)) - 1, int(min(p[1] for p in points)) - 1
    x1, y1 = math.ceil(max(p[0] for p in points)) + 1, math.ceil(max(p[1] for p in points)) + 1
    mask = Image.new('L', ((x1 - x0) * ss, (y1 - y0) * ss), 0)
    ImageDraw.Draw(mask).polygon([((x - x0) * ss, (y - y0) * ss) for x, y in points], fill=255)
    mask = mask.resize((x1 - x0, y1 - y0), Image.BOX)
    img.paste(Image.new('RGB', mask.size, color), (x0, y0), mask)


def fill_rounded(img, rect, radius, color, ss=4):
    """Peint un rectangle aux coins arrondis, bords lissés (dessiné `ss` fois plus grand, puis réduit)."""
    x0, y0, x1, y1 = rect
    ox, oy = int(x0) - 1, int(y0) - 1
    w, h = int(x1) + 2 - ox, int(y1) + 2 - oy
    mask = Image.new('L', (w * ss, h * ss), 0)
    ImageDraw.Draw(mask).rounded_rectangle([(x0 - ox) * ss, (y0 - oy) * ss, (x1 - ox) * ss, (y1 - oy) * ss],
                                           radius=radius * ss, fill=255)
    mask = mask.resize((w, h), Image.BOX)
    img.paste(Image.new('RGB', mask.size, color), (ox, oy), mask)


# --- éléments repris des cartes d'origine --------------------------------------------------------------------------

def sprite(img, rect, light=False, color=(22, 20, 18), paper=215):
    """Découpe un motif (texte sombre sur papier, ou blanc sur noir) en image RGBA de couleur unie, rognée à l'encre ;
    renvoie aussi le haut de l'encre dans la carte. `paper` : luminosité à partir de laquelle le fond reste vide."""
    a = np.asarray(img.crop(rect).convert('RGB')).astype(np.float32).mean(axis=2)
    alpha = (a / 255) if light else (paper - a) / (paper - 40)    # le papier et ses rayons (plus de 215) restent vides
    alpha = (alpha.clip(0, 1) * 255).astype(np.uint8)
    ys, xs = np.nonzero(alpha > 40)
    alpha = alpha[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    out = Image.new('RGBA', (alpha.shape[1], alpha.shape[0]), color + (0,))
    out.putalpha(Image.fromarray(alpha))
    return out, rect[1] + ys.min()


ICON_CAP = 46   # hauteur des capitales du texte des cartes d'origine (px) : l'échelle des icônes du texte


def text_icon(img, rect, baseline, pad=(2, 2), cap=ICON_CAP):
    """Icône du texte : motif, hauteur au-dessus de la ligne de base et marges, en pixels de la carte d'origine, et
    hauteur des capitales du texte qui l'entoure sur cette carte (son échelle)."""
    pic, top = sprite(img, rect)
    return dict(img=pic, rise=baseline - top, pad=pad, cap=cap)


# --- texte sur une ligne ---------------------------------------------------------------------------------------------

def paste_layer(img, layer, color, at, anchor, angle=0.0):
    """Colle un calque (L : couverture) de couleur `color`, le point `anchor` du calque sur le point `at` de la carte,
    après une rotation de `angle` degrés (sens inverse des aiguilles d'une montre) autour de ce point."""
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, center=anchor)
    img.paste(Image.new('RGB', layer.size, color), (round(at[0] - anchor[0]), round(at[1] - anchor[1])), layer)


def text_layer(parts, size_h, margin=None, stroke=0):
    """Calque L d'une suite de (police, texte) sur une même ligne de base ; renvoie (calque, point de départ)."""
    width = sum(f.getlength(t) for f, t in parts)
    m = margin if margin is not None else int(size_h * 0.6)
    layer = Image.new('L', (int(width) + 2 * m, int(size_h * 2) + 2 * m), 0)
    d = ImageDraw.Draw(layer)
    x, base = m, m + int(size_h * 1.3)
    for f, t in parts:
        d.text((x, base), t, font=f, fill=255, anchor='ls', stroke_width=stroke, stroke_fill=255)
        x += f.getlength(t)
    return layer, (m, base), width


def draw_title(img, text, x, base, cap, max_w, slope=0.0, color=(18, 16, 15), sx=0.94, sc=0.70, track=0.0,
               vertical=False, align='left', star=None):
    """Titre en petites capitales (capitale pleine pour les majuscules du texte, petite pour les minuscules).

    `align='center'` : x est le milieu du titre (pour un titre vertical, le milieu de sa hauteur sur la carte).
    `star` : étoile d'unicité reprise de la carte d'origine (dict img, rise, gap), collée devant le titre."""
    lead = star['img'].width + star['gap'] if star else 0
    size = size_for_cap('title', cap)
    while True:
        big, small = font('title', size), font('title', size * sc)
        parts = [(big if (ch.isupper() or not ch.isalpha()) else small, ch.upper()) for ch in text]
        width = (sum(f.getlength(t) for f, t in parts) + track * size * len(parts)) * sx
        if width + lead <= max_w or size < 20:
            break
        size *= 0.98
    if align == 'center':
        x = x + (width + lead) / 2 if vertical else x - (width + lead) / 2
    if star:
        img.paste(Image.new('RGB', star['img'].size, color), (round(x), round(base - star['rise'])),
                  star['img'].getchannel('A'))
        x += lead
    m = int(size * 0.6)
    layer = Image.new('L', (int(width / sx + track * size * len(parts)) + 2 * m, int(size * 2) + 2 * m), 0)
    d = ImageDraw.Draw(layer)
    px, pb = m, m + int(size * 1.3)
    for f, t in parts:
        d.text((px, pb), t, font=f, fill=255, anchor='ls')
        px += f.getlength(t) + track * size
    layer = layer.resize((round(layer.width * sx), layer.height), Image.LANCZOS)
    anchor = (m * sx, pb)
    if vertical:   # se lit de bas en haut : (x, base) = début du texte et ligne de base
        layer = layer.rotate(90, expand=True)
        anchor = (pb, layer.height - anchor[0])
        paste_layer(img, layer, color, (base, x), anchor)
    else:
        paste_layer(img, layer, color, (x, base), anchor, math.degrees(math.atan(slope)))


def draw_label(img, text, x, base, cap, max_w=10_000, style='label', color=(255, 255, 255), slope=0.0, align='left',
               vertical=False, after=None, sx=1.0, stroke=0):
    """Texte d'une ligne (bandeau noir, trait, statistique). `after` : motif RGBA collé à la suite, sur la ligne de base."""
    size = size_for_cap(style, cap)
    while True:
        f = font(style, size)
        width = f.getlength(text) * sx + (after.width * cap / after.height * 1.05 + cap * 0.25 if after else 0)
        if width <= max_w or size < 12:
            break
        size *= 0.98
    layer, (ax, ay), tw = text_layer([(f, text)], size, stroke=stroke)
    if sx != 1.0:
        layer = layer.resize((round(layer.width * sx), layer.height), Image.LANCZOS)
        ax, tw = ax * sx, tw * sx
    if after is not None:
        h = cap * 1.02
        icon = after.resize((round(after.width * h / after.height), round(h)), Image.LANCZOS)
        wide = Image.new('L', (layer.width + icon.width + int(cap * 0.3), layer.height), 0)
        wide.paste(layer, (0, 0))
        ix = int(ax + tw + cap * 0.22)
        wide.paste(icon.getchannel('A'), (ix, int(ay - icon.height)), icon.getchannel('A'))
        layer = wide
    if align == 'center':
        x = x - width / 2
    elif align == 'right':
        x = x - width
    if vertical:
        layer = layer.rotate(90, expand=True)
        paste_layer(img, layer, color, (base, x), (ay, layer.height - ax))
    else:
        paste_layer(img, layer, color, (x, base), (ax, ay), math.degrees(math.atan(slope)))


# --- encadré de texte ------------------------------------------------------------------------------------------------

TOKEN = re.compile(r'(\*\*\*.+?\*\*\*|\*\*.+?\*\*|__.+?__|\^\^.+?\^\^|\{[A-Z]+\}|★|→)')
NBSP, THIN = '\u00a0', '\u202f'


def typography(text):
    """Espaces insécables à la française : fine avant : ; ? !, normale à l'intérieur des guillemets, entre un
    nombre et le mot qui le suit ou le précède (« 2 menaces », « l’étape 1 ») et devant une icône."""
    text = re.sub(r' ([:;?!])', THIN + r'\1', text)
    text = re.sub(r'\b(\d+) ', r'\1' + NBSP, text)
    text = re.sub(r'\b(étape|stade) (?=\d)', r'\1' + NBSP, text)
    text = re.sub(r' (?=\{[A-Z]+\})', NBSP, text)      # une icône reste avec le mot qui la précède
    text = text.replace('« ', '«' + NBSP).replace(' »', NBSP + '»').replace(' – ', NBSP + '–' + NBSP)
    return text


def atoms_of(paragraph, base_style):
    """Découpe un paragraphe balisé en mots ; un mot est une liste d'atomes (style, texte), ('icon', nom) ou
    ('sym', caractère)."""
    words, current = [], []
    for chunk in TOKEN.split(typography(paragraph)):
        if not chunk:
            continue
        if re.fullmatch(r'\{[A-Z]+\}', chunk):
            current.append(('icon', chunk[1:-1]))
            continue
        if chunk in ('★', '→'):
            current.append(('sym', chunk))
            continue
        style = base_style
        if chunk.startswith('***'):
            style, chunk = 'bi', chunk[3:-3]
        elif chunk.startswith('**'):
            style, chunk = 'b', chunk[2:-2]
        elif chunk.startswith('__'):
            style, chunk = 'i', chunk[2:-2]
        elif chunk.startswith('^^'):
            style, chunk = 'trait', chunk[2:-2]
        pieces = chunk.split(' ')
        for i, piece in enumerate(pieces):
            if i > 0:
                if current:
                    words.append(current)
                current = []
            if piece:
                current.append((style, piece))
    if current:
        words.append(current)
    return words


class Body:
    """Mise en page d'un encadré : paragraphes ('p', texte), lignes collées au paragraphe précédent, sans écart
    ('l', texte), citations ('f', texte), séparateur du boost ('sep',). La taille diminue jusqu'à ce que tout tienne."""

    def __init__(self, icons, trait_cap=1.0):
        self.icons = icons
        self.trait_cap = trait_cap

    def icon_scale(self, name):
        return cap_height('r', self.size) / self.icons[name]['cap']

    def font_of(self, kind, fsize):
        """Police d'un atome de texte ; un mot-trait (^^…^^) a les capitales du texte qui l'entoure (fois `trait_cap` :
        0,91 sur les cartes du Mode Chasseur)."""
        if kind == 'trait':
            return font('trait', size_for_cap('trait', cap_height('r', fsize) * self.trait_cap))
        return font(kind, fsize)

    def lead(self, kind, text, fsize):
        """Ce dont l'encre d'un mot-trait déborde à gauche de son point de départ (l'italique de Komika : le pied d'un
        A) : décalé d'autant, il garde toute l'espace qui le précède."""
        if kind != 'trait':
            return 0.0
        return max(0.0, -self.font_of(kind, fsize).getbbox(text, anchor='ls')[0])

    def measure(self, atom, fsize):
        kind, text = atom
        if kind == 'icon':
            ic = self.icons[text]
            return (ic['img'].width + ic['pad'][0] + ic['pad'][1]) * self.icon_scale(text)
        if kind == 'sym':
            return font('sym', self.size * 1.05).getlength(text) + self.size * 0.08
        f = self.font_of(kind, fsize)
        return (self.lead(kind, text, fsize) + f.getlength(text.replace(THIN, ''))
                + f.getlength(NBSP) * 0.45 * text.count(THIN))

    def lay(self, paras, width, size):
        self.size = size
        lines, y = [], 0.0
        lh = size * 1.2
        for n, para in enumerate(paras):
            kind = para[0]
            if kind == 'sep':
                y += size * 0.32
                lines.append(('sep', y))
                y += size * 0.42
                continue
            if kind == 'f':   # capitales des citations à 0,87 de celles du texte, comme sur les cartes d'origine
                style, fsize, flh = 'flavor', size_for_cap('flavor', cap_height('r', size) * 0.87), size * 1.2
                if n:
                    y += size * 0.42
            else:
                style, fsize, flh = 'r', size, lh
                if n and paras[n - 1][0] != 'sep' and kind != 'l':
                    y += size * 0.42
            space = font(style, fsize).getlength(' ')
            line, lw = [], 0.0
            for word in atoms_of(para[1], style):
                ww = sum(self.measure(a, fsize) for a in word)
                if line and lw + space + ww > width:
                    lines.append(('text', y, line, style, fsize, space))
                    y += flh
                    line, lw = [], 0.0
                line.append((word, ww))
                lw += (space if len(line) > 1 else 0) + ww
            if line:
                lines.append(('text', y, line, style, fsize, space))
                y += flh
        return lines, y + size * 0.3

    def draw(self, img, box, paras, size, min_size=34, sx=1.0):
        """Compose le texte sur un calque, éventuellement resserré horizontalement de `sx`, puis le colle dans
        l'encadré. Renvoie la taille retenue."""
        x0, y0, x1, y1 = box
        width = (x1 - x0) / sx
        while True:
            lines, height = self.lay(paras, width, size)
            if height <= y1 - y0 or size <= min_size:
                break
            size -= 0.5
        px, py = 20, 60
        layer = Image.new('L', (math.ceil(width) + 2 * px, math.ceil(max(height, y1 - y0)) + 2 * py), 0)
        d = ImageDraw.Draw(layer)
        for entry in lines:
            if entry[0] == 'sep':
                t = max(4, round(size * 0.085))
                yy = round(py + entry[1])
                d.rectangle([px, yy, px + width * 0.92, yy + t], fill=255)
                continue
            _, y, line, style, fsize, space = entry
            base = py + y + size * 0.95
            x = px
            for word, ww in line:
                for kind, text in word:
                    if kind == 'icon':
                        ic, k = self.icons[text], self.icon_scale(text)
                        pic = ic['img'].getchannel('A')
                        a = pic.resize((round(pic.width * k), round(pic.height * k)), Image.LANCZOS)
                        layer.paste(a, (round(x + ic['pad'][0] * k), round(base - ic['rise'] * k)), a)
                        x += self.measure(('icon', text), fsize)
                    elif kind == 'sym':
                        f = font('sym', size * 1.05)
                        d.text((x, base + size * 0.03), text, font=f, fill=255, anchor='ls')
                        x += self.measure(('sym', text), fsize)
                    else:
                        f = self.font_of(kind, fsize)
                        x += self.lead(kind, text, fsize)
                        for part in re.split(f'({THIN})', text):
                            if part == THIN:
                                x += f.getlength(NBSP) * 0.45
                            elif part:
                                d.text((x, base), part, font=f, fill=255, anchor='ls')
                                x += f.getlength(part)
                x += space
        layer = layer.resize((round(layer.width * sx), layer.height), Image.LANCZOS)
        paste_layer(img, layer, (20, 18, 17), (x0, y0), (px * sx, py))
        return size


# --- modèles de cartes ---------------------------------------------------------------------------------------------

PORTRAIT = {
    'title': dict(erase=(60, 78, 985, 176), x=73, base=168, cap=82, max_w=890),
    'type': dict(fill=(55, 233, 398, 290), x=70, base=282, cap=41, max_w=330),
    'stats': [dict(fill=(70, 540, 216, 594), text='MNG', cx=141, base=588, cap=43),
              dict(fill=(70, 810, 218, 864), text='ATQ', cx=143, base=857, cap=41)],
    'footer': dict(fill=(56, 2014, 560, 2082), x=63, base=2065, cap=41),
}
ATTACHMENT = {   # titre vertical : `vtitle` de la carte
    'vtype': dict(fill=(250, 700, 312, 985), start=972, base=297, cap=41, max_w=560),
    'footer': dict(fill=(56, 2014, 560, 2082), x=60, base=2065, cap=41),
}
SIDE_SCHEME = {
    'type': dict(fill=(1040, 288, 1330, 341), x=1047, base=335, cap=41, max_w=600),
    'footer': dict(fill=(1060, 1368, 1400, 1432), x=1066, base=1416, cap=41),
}
MAIN_A = {
    'title': dict(erase=(88, 105, 1900, 228), x=96, base=207, cap=81, max_w=1800, slope=0.0105),
    'type': dict(fill=(84, 272, 378, 334), x=89, base=328, cap=43, max_w=560, slope=0.029),
    'footer': dict(fill=(1300, 1350, 1625, 1418), x=1310, base=1399, cap=41),
}
MAIN_B = {
    'type': dict(fill=(270, 285, 562, 344), x=276, base=339, cap=43, max_w=400, slope=0.029),
    'footer': dict(fill=(422, 1362, 735, 1428), x=428, base=1411, cap=41),
}


def villain(n, hp, src, effect, quote, size=64):
    return dict(src=src, tpl=PORTRAIT, title='Vermine', title_box=dict(erase=(124, 80, 478, 178), x=128, base=170, cap=79, max_w=350),
                type='MÉCHANT', stats=True, trait='ALTÉRÉ. RAT.', trait_box=dict(erase=(540, 1262, 940, 1322), cx=732, base=1312, cap=41),
                erase=[(108, 1325, 1400, 1996)], box=(155, 1340, 1372, 1985), size=size,
                body=[('p', effect), ('f', quote)], footer=f'VERMINE ({n}/29) / POINTS DE VIE {hp}', hp=True)


FR = 'après que Vermine s’est activé contre vous, défaussez'
SPECIAL = 'Résolvez l’effet « **Spécial** » d’Encore Plus de Rats.'
VERMINE = {
    'vrm-01': villain(1, 12, 25, f'★ **Réponse forcée** : {FR} la carte du dessus du deck Rencontre. Si un sbire {{RAT}} est défaussé par cet effet, mettez-le en jeu, engagé avec vous.',
                      '« Tu viens faire du mal à Vermine ?! Tu viens nous faire peur ? »'),
    'vrm-02': villain(2, 14, 26, f'★ **Réponse forcée** : {FR} les 2 cartes du dessus du deck Rencontre. Mettez en jeu le premier sbire {{RAT}} ainsi défaussé, engagé avec vous.',
                      '« C’est moi qui vais te faire peur ! »'),
    'vrm-03': villain(3, 20, 27, f'★ **Réponse forcée** : {FR} les 2 cartes du dessus du deck Rencontre. Mettez en jeu chaque sbire {{RAT}} ainsi défaussé, engagé avec vous. {SPECIAL}',
                      '« Voilà comment tu vas mourir. »'),
    'vrm-04': dict(src=28, tpl=MAIN_A, title='Des Rats et Encore des Rats', type='MANIGANCE PRINCIPALE',
                   erase=[(95, 385, 1082, 1356)], box=(105, 398, 1078, 1352), size=64,
                   body=[('p', '**Contenu** : Vermine (I) et Vermine (II). __(Vermine (II) et Vermine (III) à la place en mode expert.)__ '
                               'Les sets de rencontre Vermine et Standard. Un set de rencontre modulaire __(recommandé : Instincts Sauvages).__'),
                         ('p', '**Mise en place** : mettez en jeu l’environnement Encore Plus de Rats. Mettez en jeu un sbire Rats Ordinaires '
                               'engagé avec chaque joueur. Mélangez le deck Rencontre. Avancez au stade 1B.')],
                   footer='VERMINE (4/29)'),
    'vrm-04.b': dict(src=29, tpl=MAIN_B, title='Des Rats et Encore des Rats',
                     title_box=dict(erase=(288, 118, 1580, 236), x=296, base=218, cap=81, max_w=1275, slope=0.0105),
                     type='MANIGANCE PRINCIPALE', erase=[(95, 388, 1145, 1000), (95, 1000, 1075, 1335)],
                     box=(105, 400, 1070, 1330), size=64,
                     body=[('f', 'Vermine est sorti des égouts. Derrière lui, une nuée de rats menace d’envahir la ville.'),
                           ('p', f'★ **Réponse forcée** : après l’étape 1 de la phase du Méchant, placez 1 menace sur chaque sbire {{RAT}}. {SPECIAL}')],
                     footer='VERMINE (4/29)'),
    'vrm-05': dict(src=30, tpl=MAIN_A, title='Des Rats, des Rats et Encore des Rats', type='MANIGANCE PRINCIPALE',
                   erase=[(95, 385, 1082, 1356)], box=(110, 400, 1078, 1352), size=64,
                   body=[('f', 'En plus des rats qui sortent des égouts, d’autres se mettent à déferler de chaque immeuble de la ville.'),
                         ('p', '**Une fois révélée** : cherchez la manigance annexe Porteur de Peste dans le deck Rencontre ou la pile de défausse '
                               'Rencontre et révélez-la. Avancez au stade 2B.')],
                   footer='VERMINE (5/29)'),
    'vrm-05.b': dict(src=31, tpl=MAIN_B, title='Des Rats, des Rats et Encore des Rats',
                     title_box=dict(erase=(288, 118, 1915, 240), x=296, base=218, cap=81, max_w=1610, slope=0.0105),
                     type='MANIGANCE PRINCIPALE', erase=[(95, 388, 1145, 1000), (95, 1000, 1075, 1335)],
                     box=(105, 400, 1068, 1330), size=64,
                     body=[('f', 'Si vous n’arrêtez pas Vermine maintenant, qui sait ce que les rats feront de la ville…'),
                           ('p', f'★ **Réponse forcée** : après l’étape 1 de la phase du Méchant, placez 1 menace sur chaque sbire {{RAT}}. {SPECIAL}'),
                           ('p', '**Si cette manigance est achevée, les rats ont envahi la ville et les joueurs perdent la partie.**')],
                     footer='VERMINE (5/29)'),
    'vrm-06': dict(src=1, tpl=PORTRAIT, title='Encore Plus de Rats', type='ENVIRONNEMENT',
                   erase=[(112, 1300, 1400, 1996)], box=(147, 1318, 1365, 1975), size=64,
                   body=[('p', 'La menace sur les sbires {RAT} ne peut pas être contrée.'),
                         ('p', '**Spécial** : si le total des menaces sur les sbires {RAT} et sur la manigance principale est supérieur ou égal '
                               'au seuil de menace de la manigance principale, le stade actuel de la manigance principale est achevé.')],
                   footer='VERMINE (6/29)'),
    'vrm-07': dict(src=2, tpl=PORTRAIT, title='Rats Ordinaires', type='SBIRE', stats=True,
                   erase=[(108, 1322, 1400, 1996)], box=(125, 1338, 1370, 1975), size=64,
                   body=[('p', 'Renfort.'), ('p', 'X est égal au nombre de sbires {RAT} engagés avec vous (3 maximum).'), ('sep',),
                         ('p', '★ **Boost** : mettez en jeu les Rats Ordinaires, engagés avec vous.')],
                   footer='VERMINE (7/29)'),
    'vrm-11': dict(src=6, tpl=PORTRAIT, title='Rats Sauvages', type='SBIRE', stats=True,
                   erase=[(108, 1322, 1400, 1996)], box=(125, 1338, 1370, 1975), size=64,
                   body=[('p', 'Renfort. Coup Rapide.'), ('p', 'X est égal au nombre de sbires {RAT} engagés avec vous (3 maximum).'), ('sep',),
                         ('p', '★ **Boost** : mettez en jeu les Rats Sauvages, engagés avec vous.')],
                   footer='VERMINE (11/29)'),
    'vrm-15': dict(src=10, tpl=PORTRAIT, title='Clone de Vermine', type='SBIRE', stats=True,
                   title_box=dict(erase=(60, 78, 960, 176), x=73, base=168, cap=82, max_w=870),
                   trait='ALTÉRÉ. RAT.', trait_box=dict(erase=(540, 1258, 950, 1320), cx=741, base=1309, cap=41),
                   erase=[(108, 1322, 1400, 1996)], box=(136, 1340, 1370, 1982), size=64,
                   body=[('p', 'Garde.'), ('p', 'Tant que le Clone de Vermine est engagé avec vous, les personnages que vous contrôlez ne peuvent pas '
                                                 'attaquer les Rats Ordinaires ni les Rats Sauvages.'), ('sep',),
                         ('p', '★ **Boost** : donnez 1 carte de boost supplémentaire à l’ennemi attaquant pour cette activation.'),
                         ('f', '« SKRIIIIII !! »')],
                   footer='VERMINE (15/29)'),
    'vrm-18': dict(src=13, tpl=ATTACHMENT, title='Submergé par les Rats', type='ATTACHEMENT',
                   vtitle=dict(erase=(90, 1130, 196, 1952), start=1939, base=182, cap=82, max_w=1500),
                   erase=[(274, 1140, 1405, 1996)], box=(290, 1150, 1385, 1982), size=64,
                   body=[('p', 'Attachez cette carte à votre identité.'), ('p', 'Chaque sbire {RAT} engagé avec vous gagne Garde.'),
                         ('p', '**Interruption** : après que vous avez vaincu un sbire {RAT} engagé avec vous, défaussez 2 cartes de votre main '
                               '→ défaussez cette carte.'),
                         ('f', '« À MANGER… POUR VERMINE. » – Vermine')],
                   footer='VERMINE (18/29)'),
    'vrm-20': dict(src=15, tpl=SIDE_SCHEME, title='Clonage de Vermine',
                   title_box=dict(erase=(828, 130, 1900, 238), x=835, base=228, cap=80, max_w=1080, slope=0.0125),
                   type='MANIGANCE ANNEXE', erase=[(1025, 385, 2050, 1095)], box=(1058, 398, 2030, 1085), size=66,
                   body=[('f', 'Vermine a été cloné il y a longtemps. Aujourd’hui, ses clones le suivent, avec tous les autres rats.'),
                         ('p', '**Une fois révélée** : cherchez un exemplaire du Clone de Vermine dans le deck Rencontre ou la pile de défausse '
                               'Rencontre et mettez-le en jeu, engagé avec le premier joueur.')],
                   footer='VERMINE (20/29)'),
    'vrm-21': dict(src=16, tpl=SIDE_SCHEME, title='Porteur de Peste',
                   title_box=dict(erase=(1055, 125, 1900, 226), x=1061, base=217, cap=81, max_w=835, slope=0.013),
                   type='MANIGANCE ANNEXE', erase=[(1025, 385, 2050, 935)], box=(1058, 398, 2030, 930), size=66,
                   body=[('f', 'La nuée de rats qui suit Vermine est féroce et répand la maladie partout où il passe.'),
                         ('p', '**Une fois révélée** : placez sur cette carte un nombre de menaces égal au total des menaces sur les sbires {RAT} en jeu.')],
                   footer='VERMINE (21/29)'),
    'vrm-22': dict(src=17, tpl=PORTRAIT, title='Une Nuée de Rats', type='TRAÎTRISE',
                   erase=[(108, 1290, 1398, 1996)], box=(141, 1320, 1370, 1980), size=64,
                   body=[('p', '**Une fois révélée** : défaussez X cartes du deck Rencontre, X étant égal au double du numéro du stade du méchant. '
                               'Pour chaque sbire {RAT} défaussé par cet effet, choisissez : soit vous placez 2 menaces sur la manigance principale, '
                               'soit vous mettez en jeu ce sbire, engagé avec vous.'),
                         ('f', '« tchk… tchk… » – Un rat quelconque')],
                   footer='VERMINE (22/29)'),
    'vrm-24': dict(src=19, tpl=PORTRAIT, title='Assaut Enragé', type='TRAÎTRISE',
                   erase=[(108, 1290, 1398, 1996)], box=(124, 1315, 1375, 1985), size=64,
                   body=[('p', '**Une fois révélée (alter ego)** : Vermine manigance. S’il n’y a aucun sbire {RAT} engagé avec vous, '
                               'cette carte gagne Renfort.'),
                         ('p', '**Une fois révélée (héros)** : Vermine vous attaque. S’il n’y a aucun sbire {RAT} engagé avec vous, '
                               'cette carte gagne Renfort.')],
                   footer='VERMINE (24/29)'),
    'vrm-26': dict(src=21, tpl=PORTRAIT, title='Mille Morsures', type='TRAÎTRISE',
                   erase=[(108, 1290, 1398, 1996)], box=(112, 1315, 1375, 1980), size=64,
                   body=[('p', '**Une fois révélée** : pour chaque sbire {RAT} engagé avec vous, choisissez : soit vous placez 1 menace sur ce sbire, '
                               'soit vous subissez 1 dégât indirect. ' + SPECIAL + ' S’il y a au plus 1 sbire {RAT} engagé avec vous, '
                               'cette carte gagne Renfort.')],
                   footer='VERMINE (26/29)'),
}


INS_MNG = dict(fill=(70, 1642, 232, 1699), text='MNG', cx=149, base=1689, cap=42)
INS_ATQ = dict(fill=(70, 1909, 232, 1961), text='ATQ', cx=149, base=1956, cap=41)
INSTINCTS = {
    'ins-01': dict(src=1, tpl=ATTACHMENT, title='Instincts Sauvages', type='ATTACHEMENT', stats=[INS_MNG, INS_ATQ],
                   vtitle=dict(erase=(85, 640, 195, 1395), start=1384, base=177, cap=82, max_w=950),
                   erase=[(309, 1140, 1398, 1990)], box=(322, 1155, 1380, 1980), size=64,
                   body=[('p', 'Attachez cette carte au méchant.'),
                         ('p', '★ **Interruption forcée** : quand le méchant est censé manigancer contre vous, il vous attaque à la place. '
                               'Cette attaque gagne Déferlement. Ne donnez pas de carte de boost au méchant pour cette activation. '
                               'Ensuite, défaussez Instincts Sauvages.')],
                   footer='INSTINCTS SAUVAGES (1/5)'),
    'ins-02': dict(src=2, tpl=ATTACHMENT, title='Force Primitive', type='ATTACHEMENT', stats=[INS_ATQ],
                   vtitle=dict(erase=(85, 820, 195, 1640), start=1627, base=177, cap=82, max_w=1180),
                   trait='COMPÉTENCE.', trait_box=dict(erase=(700, 1070, 950, 1132), cx=821, base=1122, cap=42),
                   erase=[(305, 1140, 1398, 1990)], box=(313, 1155, 1380, 1980), size=64,
                   body=[('p', 'Attachez cette carte au méchant.'),
                         ('p', 'X est égal au numéro du stade du méchant.'),
                         ('p', '**Interruption** : quand le méchant vous attaque, choisissez : soit vous dépensez les ressources '
                               '{PHYSIQUE}\u00a0{PHYSIQUE}, soit vous inclinez votre identité → défaussez Force Primitive.')],
                   footer='INSTINCTS SAUVAGES (2/5)'),
    'ins-03': dict(src=3, tpl=PORTRAIT, title='Bête Déchaînée', type='TRAÎTRISE',
                   erase=[(90, 1245, 1398, 1990)], box=(108, 1305, 1372, 1985), size=64,
                   body=[('p', '**Une fois révélée** : le méchant vous attaque. Si vous êtes sous forme d’alter ego, ne donnez pas de carte '
                               'de boost au méchant pour cette activation.'), ('sep',),
                         ('p', '★ **Boost** : cette carte gagne +1 icône de boost ({BOOST}) si cette activation est une attaque.'),
                         ('f', '« GRRAARRGGHH !!! »')],
                   footer='INSTINCTS SAUVAGES (3/5)'),
    'ins-04': dict(src=4, tpl=PORTRAIT, title='Animal Acculé', type='TRAÎTRISE',
                   erase=[(90, 1245, 1398, 1990)], box=(103, 1300, 1372, 1985), size=64,
                   body=[('p', '**Une fois révélée** : vous subissez 1 dégât. Si le méchant a subi au moins 6{JOUEUR} dégâts, choisissez : '
                               'soit vous dépensez une ressource {ENERGIE}, soit vous subissez 2 dégâts indirects. Si le méchant a subi '
                               'au moins 12{JOUEUR} dégâts, choisissez : soit vous défaussez 1 carte prise au hasard dans votre main, '
                               'soit vous placez 2 menaces sur la manigance principale.')],
                   footer='INSTINCTS SAUVAGES (4/5)'),
}

SUPPORT = {   # J. Jonah Jameson : bandeau du type plus bas que sur les autres cartes
    'type': dict(fill=(40, 296, 330, 366), x=61, base=350, cap=42, max_w=265),
}
CTR = dict(fill=(72, 1409, 246, 1460), text='CTR', cx=160, base=1454, cap=41)   # Enserré : CTR, ATQ, DÉF
ATQ = dict(fill=(72, 1676, 228, 1727), text='ATQ', cx=149, base=1721, cap=41)
DEF = dict(fill=(90, 1931, 236, 1982), text='DÉF', cx=162, base=1976, cap=41)


def scorpion(n, hp, body):
    return dict(src=n, tpl=PORTRAIT, type='MÉCHANT', stats=True,
                trait='CRIMINEL.', trait_box=dict(erase=(590, 1262, 875, 1322), cx=732, base=1311, cap=41),
                erase=[(108, 1325, 1400, 1996)], box=(145, 1340, 1380, 1988), size=64, body=body,
                footer=f'SCORPION ({n}/24) / POINTS DE VIE {hp}', hp=True, hp_fill=(56, 2014, 830, 2082))


def treachery(n, title, title_end, body, box=(108, 1305, 1375, 1978)):
    return dict(src=n, tpl=PORTRAIT, title=title, type='TRAÎTRISE',
                title_box=dict(erase=(60, 78, title_end + 15, 176), x=73, base=168, cap=82, max_w=1150),
                erase=[(95, 1290, 1385, 1982), (95, 1982, 1300, 1996)], box=box, size=64, body=body)


def tail_attachment(n, title, top, trait, trait_x, body):
    """Attachement QUEUE, sans statistiques : le titre vertical part du bas du bandeau."""
    return dict(src=n, tpl=ATTACHMENT, title=title, type='ATTACHEMENT',
                vtitle=dict(erase=(90, top - 10, 196, 1952), start=1945, base=182, cap=82, max_w=1500),
                trait=trait, trait_box=dict(erase=(trait_x[0] - 20, 1070, trait_x[1] + 20, 1132), cx=823, base=1121, cap=41),
                erase=[(300, 1140, 1405, 1982)], box=(312, 1150, 1372, 1978), size=64, body=body)


JJJ = 'J. Jonah Jameson'
TAIL = 'la Queue du Scorpion'
RETOUR = (f'★ **Interruption forcée** : quand la phase du Méchant se termine, si {TAIL} n’est pas attachée à Scorpion, '
          'mettez-la en jeu et attachez-la à Scorpion.')
DEPLACER = f'Déplacez 5 dégâts de {TAIL} vers Scorpion.'
SUR_QUEUE = f' Attachez cette carte à {TAIL}. Si vous ne pouvez pas, cette carte gagne Renfort.'
MELANGER = '★ **Boost** : mélangez cette carte dans le deck Rencontre.'
SCORPION = {
    'scp-01': scorpion(1, 15, [('p', RETOUR), ('f', '« Je ne suis pas obligé de te faire mal. J’en ai envie. »')]),
    'scp-02': scorpion(2, 16, [('p', 'Scorpion ne peut pas être sonné.'), ('p', RETOUR),
                               ('f', '« Maintenant, le Scorpion est obligé de te faire mal. »')]),
    'scp-03': scorpion(3, 18, [('p', 'Scorpion ne peut pas être sonné.'),
                               ('p', '**Une fois révélée** : cherchez le Laser Caudal dans le deck Rencontre ou la pile de défausse '
                                     'Rencontre et révélez-le.'),
                               ('p', RETOUR)]),
    'scp-04': dict(src=4, tpl=MAIN_A, title='Soif de Vengeance', type='MANIGANCE PRINCIPALE',
                   # le filet noir sous le bandeau reste ; le fond beige du bord compte comme papier (écart jusqu'à 95)
                   # et le remplissage suit les rayons du bandeau, issus de (1225, 340)
                   title_box=dict(MAIN_A['title'], erase=(86, 108, 995, 219), erase_opts=dict(paper_chroma=95, rays=(1225, 340))),
                   erase=[(95, 385, 1105, 1356)], box=(108, 398, 1080, 1350), size=64,
                   body=[('p', '**Contenu** : Scorpion (I) et Scorpion (II). __(Scorpion (II) et Scorpion (III) à la place en mode expert.)__ '
                               'Les sets de rencontre Scorpion et Standard. Un set de rencontre modulaire __(recommandé : Instincts Sauvages).__'),
                         ('p', f'**Mise en place** : mettez en jeu le soutien {JJJ} sous le contrôle du premier joueur. Mettez en jeu '
                               f'{TAIL} et attachez-la à Scorpion. Avancez au stade 1B.')]),
    'scp-04.b': dict(src='4b', tpl=MAIN_B, title='Soif de Vengeance',
                     title_box=dict(erase=(288, 118, 1580, 236), x=296, base=218, cap=81, max_w=1560, slope=0.0105),
                     type='MANIGANCE PRINCIPALE', erase=[(95, 380, 1140, 990)], box=(105, 395, 1065, 985), size=64,
                     body=[('f', f'Scorpion veut se venger de {JJJ}, qui a fait de lui le monstre qu’il est aujourd’hui.'),
                           ('p', f'**Une fois achevé** : placez 1 jeton Blessure sur le soutien {JJJ}.')]),
    'scp-05': dict(src=5, tpl=MAIN_A, title='Traque Vengeresse', type='MANIGANCE PRINCIPALE',
                   title_box=dict(MAIN_A['title'], erase=(86, 108, 920, 219), erase_opts=dict(paper_chroma=95, rays=(1225, 340))),
                   erase=[(95, 385, 1000, 810)], box=(110, 400, 1000, 1350), size=64,
                   body=[('f', 'Scorpion a retrouvé la trace de JJJ et ne le lâchera pas tant qu’il ne l’aura pas éliminé.'),
                         ('p', '**Une fois révélée** : avancez au stade 2B.')]),
    'scp-05.b': dict(src='5b', tpl=MAIN_B, title='Traque Vengeresse',
                     title_box=dict(erase=(288, 118, 1580, 236), x=296, base=218, cap=81, max_w=1560, slope=0.0105),
                     type='MANIGANCE PRINCIPALE', erase=[(95, 380, 1140, 990), (95, 990, 1075, 1335)],
                     box=(105, 395, 1065, 1330), size=64,
                     body=[('f', 'Protégez JJJ de toutes vos forces, même si vous ne le portez pas dans votre cœur !'),
                           ('p', f'**Interruption forcée** : quand cette manigance est censée être achevée, placez 1 jeton Blessure '
                                 f'sur le soutien {JJJ} à la place. Ensuite, retirez toutes les menaces de cette manigance et des '
                                 'améliorations et attachements qui y sont attachés.')]),
    'scp-06': dict(src=6, type='SOUTIEN', type_box=SUPPORT['type'],
                   trait='INDIVIDU.', trait_box=dict(erase=(590, 1298, 885, 1360), cx=736, base=1350, cap=44),
                   # encadré penché : effacement en escalier, à distance de ses bords noirs ; sur ce fond doré, les bords
                   # lissés du texte sont colorés, d'où une détection plus large (chroma) et un papier plus coloré
                   erase=[(100, 1372, 1405, 1455), (112, 1455, 1395, 1580), (120, 1580, 1383, 1712),
                          (135, 1712, 1372, 1830), (150, 1830, 1362, 1950)],
                   erase_opts=dict(paper_chroma=170, chroma=90, spread=4, rays=(766, 1582)),
                   box=(150, 1378, 1350, 1945), size=60,
                   body=[('p', 'Permanent.'),
                         ('p', '**Interruption** : quand un personnage ami est censé subir n’importe quelle quantité de dégâts, placez '
                               '1 jeton Blessure sur cette carte → prévenez tous ces dégâts.'),
                         ('p', '**Interruption forcée** : quand il y a au moins 3 + 1{JOUEUR} jetons Blessure sur cette carte, '
                               '**les joueurs perdent la partie.**')]),
    'scp-07': dict(src=7, tpl=ATTACHMENT, title='Queue du Scorpion', type='ATTACHEMENT', stats=[INS_ATQ],
                   vtitle=dict(erase=(90, 920, 196, 1640), start=1632, base=182, cap=82, max_w=1220),
                   trait='TECH. ARME.', trait_box=dict(erase=(616, 1070, 1031, 1132), cx=823, base=1121, cap=41),
                   erase=[(300, 1140, 1405, 1730), (316, 1730, 1405, 1982)], box=(320, 1150, 1372, 1978), size=64,
                   body=[('p', '★ **Réponse forcée** : après que Scorpion a attaqué et blessé un personnage, sonnez ce personnage. '
                               'S’il est déjà sonné, infligez-lui 1 dégât.'),
                         ('p', '**Interruption** : quand Scorpion est censé subir n’importe quelle quantité de dégâts, ces dégâts peuvent '
                               'être placés sur cette carte à la place. Ensuite, s’il y a au moins 10{JOUEUR} dégâts sur cette carte, '
                               f'mettez de côté {TAIL}, hors jeu. Ensuite, Scorpion subit 8{{JOUEUR}} dégâts.')]),
    'scp-08': tail_attachment(8, 'Armure Caudale', 1421, 'ARMURE. QUEUE. TECH.', (575, 1069), [
        ('p', DEPLACER + SUR_QUEUE),
        ('p', f'**Interruption forcée** : quand des dégâts sont censés être placés sur {TAIL}, placez-les sur cette carte à la place. '
              'S’il y a au moins 8 dégâts sur cette carte, défaussez l’Armure Caudale.')]),
    'scp-09': tail_attachment(9, 'Dard Affûté', 1255, 'QUEUE. TECH.', (687, 960), [
        ('p', DEPLACER + SUR_QUEUE),
        ('p', '**Interruption forcée** : quand Scorpion attaque, il gagne +1 ATQ pour cette attaque et cette attaque gagne Perçant.'),
        ('sep',), ('p', MELANGER)]),
    'scp-10': tail_attachment(10, 'Laser Caudal', 1467, 'QUEUE. TECH.', (687, 960), [
        ('p', DEPLACER + SUR_QUEUE),
        ('p', '**Interruption forcée** : quand Scorpion attaque, cette attaque gagne À Distance et Déferlement.'),
        ('sep',), ('p', MELANGER)]),
    'scp-11': dict(src=11, tpl=ATTACHMENT, title='Enserré', type='ATTACHEMENT', stats=[CTR, ATQ, DEF],
                   vtitle=dict(erase=(90, 705, 196, 1172), start=1165, base=182, cap=82, max_w=760),
                   trait='CONDITION.', trait_box=dict(erase=(666, 1070, 979, 1132), cx=823, base=1121, cap=41),
                   erase=[(318, 1140, 1405, 1982)], box=(325, 1150, 1372, 1978), size=64,
                   body=[('p', DEPLACER + f' Si {TAIL} est attachée à Scorpion, attachez Enserré à votre identité. '
                                          'Si vous ne pouvez pas, cette carte gagne Renfort.'),
                         ('p', f'**Interruption forcée** : quand {TAIL} est mise de côté, défaussez Enserré.'),
                         ('f', '« Du travail d’amateur ! » – Scorpion')]),
    'scp-13': dict(src=13, tpl=PORTRAIT, title='Mouche Humaine', type='SBIRE', stats=True,
                   title_box=dict(erase=(60, 78, 590, 176), x=73, base=168, cap=82, max_w=1050),
                   trait='AÉRIEN. ALTÉRÉ.', trait_box=dict(erase=(509, 1262, 972, 1322), cx=740, base=1308, cap=41),
                   erase=[(108, 1330, 1398, 1980)], box=(135, 1345, 1375, 1975), size=64,
                   body=[('p', '**Interruption forcée** : quand la Mouche Humaine est censée subir n’importe quelle quantité de dégâts '
                               'd’une attaque, prévenez tous ces dégâts. (Limite d’une fois par round.)'), ('sep',),
                         ('p', '★ **Boost** : après la fin de cette activation, attribuez-vous cette carte comme carte Rencontre '
                               'face cachée.')]),
    'scp-15': dict(src=15, tpl=PORTRAIT, type='SBIRE', stats=True,
                   trait='CRIMINEL. ALTÉRÉ.', trait_box=dict(erase=(480, 1262, 1003, 1322), cx=741, base=1308, cap=41),
                   erase=[(108, 1330, 1398, 1980)], box=(135, 1345, 1375, 1975), size=64,
                   body=[('p', '★ **Interruption forcée** : quand Grizzly attaque, cette attaque gagne Perçant.'), ('sep',),
                         ('p', '★ **Boost** : cette attaque gagne Perçant.'),
                         ('f', '« Qu’est-ce que t’as à me regarder ?! »')]),
    'scp-16': dict(src=16, tpl=PORTRAIT, type='SBIRE', stats=True,
                   trait='CRIMINEL. ALTÉRÉ.', trait_box=dict(erase=(480, 1262, 1003, 1322), cx=741, base=1308, cap=41),
                   erase=[(108, 1330, 1398, 1980)], box=(135, 1345, 1375, 1975), size=64,
                   body=[('p', 'Ténacité.'), ('sep',), ('p', '★ **Boost** : cette attaque gagne Déferlement.'),
                         ('f', '« Pousse-toi de là ! »')]),
    'scp-17': dict(src=17, tpl=SIDE_SCHEME, title='Attirer la Proie',
                   title_box=dict(erase=(640, 120, 1440, 227), x=654, base=217, cap=80, max_w=1280, slope=0.0165),
                   type='MANIGANCE ANNEXE', erase=[(1030, 390, 2045, 830)], box=(1052, 398, 2030, 862), size=66,
                   body=[('f', f'Scorpion a provoqué un accident de voiture pour attirer votre attention et se rapprocher de {JJJ}.'),
                         ('p', '**Une fois révélée** : placez 1{JOUEUR} menace supplémentaire sur cette carte.')]),
    'scp-18': dict(src=18, tpl=SIDE_SCHEME, title='Un Immense Gâchis',
                   title_box=dict(erase=(705, 128, 1545, 232), x=720, base=226, cap=80, max_w=1220, slope=0.0161),
                   type='MANIGANCE ANNEXE', erase=[(1030, 390, 2045, 830)], box=(1052, 398, 2030, 862), size=66,
                   body=[('f', 'Scorpion sème autant de chaos que possible.'),
                         ('p', '**Une fois révélée** : placez 2 menaces supplémentaires sur cette carte pour chaque personnage ami sonné.')]),
    'scp-19': treachery(19, 'Modifications de la Queue', 954, [
        ('p', '**Une fois révélée** : défaussez des cartes du deck Rencontre jusqu’à ce qu’un attachement ^^QUEUE^^ soit défaussé. '
              'Révélez cet attachement.'), ('sep',),
        ('p', '★ **Boost** : cette carte gagne +1 icône de boost ({BOOST}) pour chaque attachement ^^QUEUE^^ attaché à Scorpion.'),
        ('f', '« Tu te crois bien plus malin que moi, hein ? » – Scorpion')]),
    'scp-21': treachery(21, 'Coup de Dard', 664, [
        ('p', '**Une fois révélée (alter ego)** : Scorpion manigance. Si vous êtes sonné, Scorpion gagne +2 MNG pour cette activation.'),
        ('p', '**Une fois révélée (héros)** : Scorpion vous attaque. Après cette activation, si vous êtes sonné, vous êtes désorienté.'),
        ('f', '« AHAHA ! » – Scorpion')]),
    'scp-23': treachery(23, 'Pinces Entravantes', 989, [
        ('p', '**Une fois révélée** : choisissez : soit vous dépensez les ressources {PHYSIQUE} {PHYSIQUE}, soit vous sonnez '
              'votre identité. Si vous ne pouvez pas, cette carte gagne Renfort.'), ('sep',),
        ('p', '★ **Boost** : si cette activation vous inflige des dégâts, inclinez votre héros.'),
        ('f', '« T’as peur ? » – Scorpion')]),
}

# Le Lézard (« The Lizard », cycle 1) : scans de 1453 × 2081, remis à 1500 × 2150 (la mise en page B du Mode Chasseur),
# capitales du texte de 46 px. Méchant à deux faces, Curtis Connors (face A, dont le titre reste) et le Lézard (face B).
LZ_FOOTER = dict(fill=(40, 2014, 795, 2086), x=56, base=2067, cap=42, max_w=730)
LZ_PORTRAIT = {
    'type': dict(fill=(48, 226, 395, 283), x=58, base=274, cap=42, max_w=330),
    'stats': [dict(fill=(55, 528, 228, 588), text='MNG', cx=131, base=579, cap=44),
              dict(fill=(60, 805, 225, 870), text='ATQ', cx=140, base=857, cap=42)],
    'footer': LZ_FOOTER,
}
LZ_ATTACHMENT = {   # titre vertical : `vtitle` de la carte
    'vtype': dict(fill=(240, 565, 302, 1005), start=980, base=293, cap=42, max_w=400),
    'footer': LZ_FOOTER,
}
LZ_MAIN_A = {
    'type': dict(fill=(100, 284, 400, 347), x=112, base=341, cap=43, max_w=530, slope=0.024),
    'footer': dict(fill=(1308, 1349, 1720, 1423), x=1321, base=1403, cap=42),
}
LZ_MAIN_B = {   # bandeau court : « MANIGANCE PRINCIPALE » resserré plutôt que rapetissé
    'type': dict(fill=(262, 290, 560, 351), x=272, base=345, cap=42, max_w=395, slope=0.02, sx=0.86),
    'footer': dict(fill=(424, 1358, 828, 1426), x=432, base=1410, cap=42),
}
LZ_SIDE = {
    'type': dict(fill=(1045, 276, 1330, 338), x=1055, base=329, cap=43, max_w=560, slope=0.024),
    'footer': dict(fill=(1066, 1358, 1500, 1428), x=1076, base=1409, cap=42),
}
LZ_SCH = dict(fill=(58, 1926, 212, 1981), text='MNG', cx=133, base=1976, cap=44)    # attachements
LZ_ATK = dict(fill=(62, 1926, 222, 1979), text='ATQ', cx=142, base=1973, cap=42)
LZ_TRAIT = dict(erase=(480, 1252, 965, 1318), cx=723, base=1307, cap=43)            # méchants et sbires


def lizard(n, side, hp, body):
    """Un méchant : face 'a' (Curtis Connors, titre d'origine) ou 'b' (le Lézard, scan `<n>b`)."""
    card = dict(src=n if side == 'a' else f'{n}b', tpl=LZ_PORTRAIT, type='MÉCHANT', stats=True,
                trait='GÉNIE. SCIENTIFIQUE.' if side == 'a' else 'BRUTE. REPTILE.', trait_box=LZ_TRAIT,
                erase=[(110, 1318, 1395, 1995)], box=(140, 1335, 1372, 1985), size=65, body=body,
                footer=f'LE LÉZARD ({n}/26) / POINTS DE VIE {hp}', hp=True, hp_fill=(45, 2010, 1000, 2084))
    if side == 'b':   # l'étoile d'unicité, devant le titre, reste
        card.update(title='Le Lézard', title_box=dict(erase=(132, 62, 660, 178), x=140, base=161, cap=85, max_w=1000))
    return card


def lz_card(n, title, title_end, type_, body, box=(118, 1300, 1355, 1985), unique=False, trait=None):
    """Une carte debout (environnement, traîtrise, sbire) ; `title_end` : le bout du titre anglais. Un sbire unique
    garde son étoile, devant le titre."""
    x0, x = (132, 140) if unique else (48, 58)
    card = dict(src=n, tpl=LZ_PORTRAIT, title=title, type=type_,
                title_box=dict(erase=(x0, 62, title_end + 15, 178), x=x, base=161, cap=85, max_w=1310 - x),
                erase=[(100, 1318 if trait else 1250, 1395, 1990)], box=box, size=65, body=body,
                footer=f'LE LÉZARD ({n}/26)')
    if trait:
        card.update(stats=True, trait=trait, trait_box=LZ_TRAIT)
    return card


def lz_attachment(n, title, top, start, body, stats=(), trait='REPTILE.'):
    """Un attachement : (top, start), l'étendue du titre vertical anglais (start : son début, en bas). Sans
    statistique en bas à gauche, le texte d'origine commence plus à gauche (x = 276 au lieu de 300)."""
    left = 295 if stats else 240
    return dict(src=n, tpl=LZ_ATTACHMENT, title=title, type='ATTACHEMENT', stats=list(stats),
                vtitle=dict(erase=(78, top - 12, 182, start + 10), start=start, base=170, cap=86, max_w=start - 430),
                trait=trait, trait_box=dict(erase=(660, 1075, 970, 1142), cx=815, base=1130, cap=43),
                erase=[(left, 1145, 1398, 1988)], box=(left + 15 if stats else 278, 1155, 1360, 1982), size=65, body=body,
                footer=f'LE LÉZARD ({n}/26)')


def lz_main(n, side, title, title_end, body, base=228):
    """Une manigance principale : face 'a' ou 'b' (scan `<n>b`) ; `title_end` : le bout du titre anglais. Le texte
    d'une face B évite, en bas à droite, la pastille de l'accélération."""
    if side == 'a':
        return dict(src=n, tpl=LZ_MAIN_A, title=title, type='MANIGANCE PRINCIPALE',
                    title_box=dict(erase=(110, 112, title_end + 15, 238), x=125, base=base, cap=85, max_w=1620, slope=0.0164),
                    erase=[(100, 372, 1215, 1372)], box=(112, 385, 1175, 1350), size=65, body=body,
                    footer=f'LE LÉZARD ({n}/26)')
    return dict(src=f'{n}b', tpl=LZ_MAIN_B, title=title, type='MANIGANCE PRINCIPALE',
                title_box=dict(erase=(300, 112, title_end + 15, 236), x=314, base=223, cap=85, max_w=1380, slope=0.0164),
                erase=[(95, 385, 1120, 1000), (95, 1000, 1055, 1340)], box=(108, 398, 1050, 1330), size=65, body=body,
                footer=f'LE LÉZARD ({n}/26)')


RAGE = 'l’environnement Rage Reptilienne'
TROIS_HONTE = f'placez des jetons Honte sur {RAGE} jusqu’à ce qu’il en ait 3'
CONNORS = ('Curtis Connors ne peut pas subir de dégâts.',
           '★ **Interruption forcée** : quand Curtis Connors est censé attaquer, placez {} sur ' + RAGE + ' à la place. '
           'S’il y a 3 jetons Honte sur cet environnement, Curtis Connors manigance.',
           '★ **Réponse forcée** : après que Curtis Connors a manigancé, retournez-le.')
LZ_FLIP = '★ **Réponse forcée** : après que le Lézard a manigancé, retournez-le.'
LZ_DISCARD = ('**Interruption forcée** : quand la phase du Méchant se termine, défaussez {}{{JOUEUR}} cartes du dessus du '
              'deck Rencontre. ')
LZ_TOPMOST = ('Dans l’ordre des joueurs, chaque joueur doit révéler l’attachement ^^REPTILE^^ le plus proche du dessus de la '
              'pile de défausse Rencontre.')
LZ_REVEALED = '**Une fois révélée** : Curtis Connors manigance avec +1{JOUEUR} MNG. Attachez cette carte au Lézard.'
LZ_BOTTOM = 'sous la pile de défausse Rencontre.'


def connors(n, hp, honte):
    return lizard(n, 'a', hp, [('p', CONNORS[0]), ('p', CONNORS[1].format(honte)), ('p', CONNORS[2])])


LEZARD = {
    'lez-01': connors(1, 14, '1 jeton Honte'),
    'lez-01.b': lizard(1, 'b', 14, [('p', LZ_FLIP),
                                    ('p', LZ_DISCARD.format(1) + 'Révélez chaque attachement ^^REPTILE^^ ainsi défaussé.'),
                                    ('f', '« SKRIIIIIIIIII ! »')]),
    'lez-02': connors(2, 16, '1 jeton Honte'),
    'lez-02.b': lizard(2, 'b', 16, [('p', LZ_FLIP), ('p', LZ_DISCARD.format(1) + LZ_TOPMOST)]),
    'lez-03': connors(3, 20, '2 jetons Honte'),
    'lez-03.b': lizard(3, 'b', 20, [('p', LZ_FLIP), ('p', LZ_DISCARD.format(2) + LZ_TOPMOST)]),
    'lez-04': lz_main(4, 'a', 'Le Cerveau Mammalien Résiste', 1285, base=225, body=[
        ('f', 'Vous allez voir Curtis Connors, qui se comporte bizarrement depuis quelque temps.'),
        ('p', '**Contenu** : Curtis Connors (I) et Curtis Connors (II). __(Curtis Connors (II) et Curtis Connors (III) à la place '
              'en mode expert.)__ Les sets de rencontre Lézard et Standard. Un set de rencontre modulaire __(recommandé : '
              'Esclaves du Lézard).__'),
        ('p', f'**Mise en place** : mettez en jeu {RAGE}. Le méchant commence la partie sur sa face Curtis Connors. '
              'Avancez au stade 1B.')]),
    'lez-04.b': lz_main(4, 'b', 'Le Cerveau Mammalien Résiste', 1478, [
        ('f', 'Le docteur Curtis Connors garde le contrôle de son cerveau, mais le Lézard prend peu à peu le dessus.'),
        ('p', f'**Une fois achevé** : {TROIS_HONTE}. Si le Lézard n’est pas en jeu, retournez Curtis Connors.')]),
    'lez-05': lz_main(5, 'a', 'Le Cerveau Reptilien Prend le Dessus', 1339, [
        ('f', 'Vous découvrez que le cerveau reptilien de Connors le pousse à agir comme le Lézard.'),
        ('p', '**Une fois révélée** : cherchez un exemplaire de la manigance annexe Recherches sur les Reptiles dans le deck '
              'Rencontre ou la pile de défausse Rencontre et révélez-le. Avancez au stade 2B.')]),
    'lez-05.b': lz_main(5, 'b', 'Le Cerveau Reptilien Prend le Dessus', 1528, [
        ('f', 'Le docteur Curtis Connors perd le contrôle. Arrêtez-le avant que le Lézard ne s’empare de son esprit.'),
        ('p', 'X est égal au nombre de cartes ^^REPTILE^^ en jeu (le Lézard compris).')]),
    'lez-06': lz_main(6, 'a', 'Plus Rien d’Humain', 966, [
        ('f', 'Vous n’avez pas pu atteindre Connors avant que le Lézard ne prenne le contrôle.'),
        ('p', f'**Une fois révélée** : si le Lézard n’est pas en jeu, retournez Curtis Connors. {TROIS_HONTE[0].upper()}'
              f'{TROIS_HONTE[1:]}. Avancez au stade 3B.')]),
    'lez-06.b': lz_main(6, 'b', 'Plus Rien d’Humain', 1150, [
        ('f', 'Le Lézard a pris le contrôle total de l’esprit de Connors. Battez-le avant qu’il ne reste plus rien de Connors.'),
        ('p', 'Le Lézard ne peut pas être retourné.'),
        ('p', 'Les menaces ne peuvent pas être retirées de cette manigance.'),
        ('p', '**Si ce stade est achevé, Curtis Connors meurt et les joueurs perdent la partie.**')]),
    'lez-07': lz_card(7, 'Rage Reptilienne', 739, 'ENVIRONNEMENT', box=(118, 1290, 1340, 1985), body=[   # fissure du cadre à droite
        ('p', 'Le Lézard gagne +1 ATQ pour chaque jeton Honte sur la Rage Reptilienne. (3 jetons maximum.) Tant qu’il y '
              'a au moins 1 jeton Honte sur cette carte, les attaques du Lézard gagnent Déferlement.'),
        ('p', '**Réponse forcée** : après que le Lézard a attaqué, retirez des jetons Honte de la Rage Reptilienne :'),
        ('l', 'Méchant au stade I : retirez 2 jetons Honte.'),
        ('l', 'Méchant au stade II : retirez 1 jeton Honte.'),
        ('l', 'Méchant au stade III : ne retirez aucun jeton Honte.')]),
    'lez-08': lz_attachment(8, 'Sens Aiguisés du Lézard', 565, 1676, stats=[LZ_SCH], body=[
        ('p', LZ_REVEALED),
        ('p', '**Interruption** : quand un événement est joué, annulez les effets de cet événement et défaussez-le. Ensuite, '
              f'placez les Sens Aiguisés du Lézard {LZ_BOTTOM}')]),
    'lez-10': lz_attachment(10, 'Griffes de Komodo', 1262, 1950, [
        ('p', LZ_REVEALED),
        ('p', 'Le Lézard gagne Riposte 1.'),
        ('p', '**Action de héros** : dépensez une ressource {ENERGIE} et subissez 1 dégât → placez les Griffes de Komodo '
              f'{LZ_BOTTOM}')]),
    'lez-12': lz_attachment(12, 'Queue de Lézard', 1171, 1676, stats=[LZ_ATK], body=[
        ('p', LZ_REVEALED),
        ('p', '★ **Interruption forcée** : quand le Lézard attaque, l’attaque gagne À Distance.'),
        ('p', '**Action de héros** : dépensez une ressource {MENTAL} et placez 1 menace sur la manigance principale → placez '
              f'la Queue de Lézard {LZ_BOTTOM}')]),
    'lez-13': lz_attachment(13, 'Mâchoires d’Alligator', 988, 1678, stats=[LZ_ATK], body=[
        ('p', LZ_REVEALED),
        ('p', '★ **Interruption forcée** : quand le Lézard attaque, l’attaque gagne Perçant.'),
        ('p', '**Action de héros** : dépensez une ressource {PHYSIQUE} et inclinez votre héros → placez les Mâchoires '
              f'd’Alligator {LZ_BOTTOM}')]),
    'lez-14': lz_attachment(14, 'Cerveau Reptilien Ancestral', 577, 1678, stats=[LZ_ATK], body=[
        ('p', LZ_REVEALED),
        ('p', '★ **Interruption forcée** : quand le Lézard attaque et blesse un personnage, infligez à un autre personnage ami '
              'des dégâts égaux à l’ATQ du personnage attaqué.'),
        ('p', f'**Action de héros** : désorientez votre héros → placez le Cerveau Reptilien Ancestral {LZ_BOTTOM}')]),
    'lez-15': lz_attachment(15, 'Étreinte du Boa', 1190, 1950, trait='CONDITION.', body=[
        ('p', 'Attachez cette carte à votre identité.'),
        ('p', 'L’identité attachée ne peut pas déclencher les capacités « **Action de héros** » des attachements ^^REPTILE^^.'),
        ('p', '**Interruption forcée** : quand la phase des Joueurs se termine, défaussez l’Étreinte du Boa.')]),
    'lez-17': lz_card(17, 'Fouet d’Iguane', 632, 'TRAÎTRISE', box=(118, 1310, 1355, 1985), body=[
        ('p', '**Une fois révélée (alter ego)** : cette carte gagne Renfort.'),
        ('p', '**Une fois révélée (héros)** : le méchant vous attaque. Placez 1 menace sur la manigance principale pour chaque '
              'attachement ^^REPTILE^^ attaché au méchant.'), ('sep',),
        ('p', '★ **Boost** : si cette activation est une attaque, placez 1 menace sur la manigance principale.')]),
    'lez-19': lz_card(19, 'Transformation Déclenchée', 1285, 'TRAÎTRISE', box=(118, 1310, 1355, 1985), body=[
        ('p', f'**Une fois révélée** : {TROIS_HONTE}. Choisissez : soit vous inclinez votre héros, soit le méchant manigance. '
              'Cette activation ignore les cartes d’état Désorienté.'), ('sep',),
        ('p', f'★ **Boost** : placez 1 jeton Honte sur {RAGE}.')]),
    'lez-21': lz_card(21, 'Mue', 504, 'TRAÎTRISE', box=(118, 1310, 1355, 1985), body=[
        ('p', '**Une fois révélée** : le méchant se soigne de 3 dégâts. Retirez-lui chaque carte d’état, puis donnez-lui une '
              'carte d’état Tenace.'), ('sep',),
        ('p', '★ **Boost** : donnez au méchant une carte d’état Tenace.')]),
    'lez-23': lz_card(23, 'L’Iguane', 449, 'SBIRE', unique=True, trait='ÉLITE. REPTILE.', box=(135, 1335, 1355, 1985), body=[
        ('p', '★ L’Iguane gagne +1 MNG et +1 ATQ pour chaque carte ^^REPTILE^^ en jeu (jusqu’à un maximum de +4 MNG et '
              '+4 ATQ).'),
        ('f', '« Voilà pourquoi l’Homo sapiens doit être exterminé ! Aucun savoir-vivre ! »')]),
    'lez-24': lz_card(24, 'Le Caméléon', 846, 'SBIRE', unique=True, trait='CRIMINEL. REPTILE.', box=(135, 1335, 1355, 1985), body=[
        ('p', '★ Le Caméléon a une MNG et une ATQ égales à celles du méchant.'),
        ('f', '« Je suis celui que je choisis d’être. »')]),
    'lez-25': dict(src=25, tpl=LZ_SIDE, title='Recherches sur les Reptiles',
                   title_box=dict(erase=(675, 116, 1490, 236), x=688, base=221, cap=85, max_w=1330, slope=0.015),
                   type='MANIGANCE ANNEXE', erase=[(1045, 385, 2050, 900)], box=(1062, 398, 2030, 945), size=65,
                   body=[('f', 'Le docteur Connors étudie la capacité des reptiles à se régénérer pour apprendre à faire repousser '
                               'son bras manquant.'),
                         ('p', '**Une fois révélée** : placez 1 menace supplémentaire sur cette carte pour chaque carte '
                               '^^REPTILE^^ en jeu.')],
                   footer='LE LÉZARD (25/26)'),
}

# Esclaves du Lézard (« Lizard Thralls », cycle 1), le set modulaire conseillé avec le Lézard : scans de 1500 × 2150,
# la mise en page de Vermine (PORTRAIT, SIDE_SCHEME). Les quatre Esclaves du Lézard ont chacun leur illustration (une
# image par exemplaire), qui déborde sur la barre du titre dès x 725 : le titre, plus long en français, est resserré
# et s'arrête avant. Sur la manigance annexe, le bord gauche de l'encadré penche : l'effacement suit ses marches.
ESL_SIDE = dict(SIDE_SCHEME, footer=dict(fill=(1058, 1366, 1545, 1434), x=1066, base=1416, cap=41))
ESL_SWAP = ('★ **Interruption forcée** : quand l’Esclave du Lézard est censé {}, il {} à la place, sans déclencher son '
            'effet « **Interruption forcée** ».')


def thrall(n):
    """Un Esclave du Lézard (2/5 à 5/5), avec son illustration."""
    return dict(src=n, tpl=PORTRAIT, title='Esclave du Lézard', type='SBIRE', stats=True,
                title_box=dict(erase=(60, 78, 715, 176), x=73, base=168, cap=82, max_w=640, sx=0.86),
                type_box=dict(PORTRAIT['type'], base=281),
                trait='CIVIL. REPTILE.', trait_box=dict(erase=(500, 1258, 985, 1320), cx=741, base=1309, cap=41),
                erase=[(108, 1328, 1400, 1960), (108, 1960, 1330, 1998)], box=(130, 1345, 1370, 1985), size=66,
                body=[('p', ESL_SWAP.format('manigancer', 'attaque')), ('p', ESL_SWAP.format('attaquer', 'manigance'))],
                footer=f'ESCLAVES DU LÉZARD ({n}/5)')


ESCLAVES = {
    'esl-01': dict(src=1, tpl=ESL_SIDE, title='Réveillez le Lézard en Vous',
                   title_box=dict(erase=(752, 110, 1900, 234), x=762, base=217, cap=85, max_w=1300, slope=0.016),
                   type='MANIGANCE ANNEXE', erase=[(1022, 385, 2050, 640), (1005, 640, 2050, 900), (990, 900, 2050, 1262)],
                   box=(1050, 398, 2030, 1255), size=70,
                   body=[('f', 'Le Lézard a activé par télépathie le cerveau reptilien de civils, qui sont devenus ses esclaves.'),
                         ('p', '**Une fois révélée** : placez 1{JOUEUR} menace supplémentaire sur cette carte.'),
                         ('p', '**Interruption forcée** : quand la phase du Méchant commence, cherchez un exemplaire de l’Esclave du '
                               'Lézard dans le deck Rencontre ou la pile de défausse Rencontre et mettez-le en jeu, engagé avec le '
                               'premier joueur.')],
                   footer='ESCLAVES DU LÉZARD (1/5)'),
    'esl-02': thrall(2),
    'esl-03': thrall(3),
    'esl-04': thrall(4),
    'esl-05': thrall(5),
}

# Le Vautour (« Vulture », cycle 2) : scans de 1500 × 2150, la mise en page de Vermine (PORTRAIT, ATTACHMENT,
# SIDE_SCHEME, MAIN_A, MAIN_B). Le méchant et ses trois sbires sont uniques : l'étoile, devant le titre, reste. Sur les
# manigances annexes, le bord gauche de l'encadré penche : l'effacement suit ses marches.
VT_MAIN_A = dict(MAIN_A, footer=dict(MAIN_A['footer'], fill=(1300, 1350, 1660, 1418), max_w=370))
VT_MAIN_B = dict(MAIN_B, type=dict(MAIN_B['type'], sx=0.86), footer=dict(MAIN_B['footer'], fill=(422, 1362, 770, 1428)))
VT_SIDE = dict(SIDE_SCHEME, footer=dict(fill=(1058, 1366, 1545, 1434), x=1066, base=1416, cap=41))
VT_SIDE_ERASE = [(1005, 385, 2052, 640), (990, 640, 2052, 900), (965, 900, 2052, 1262), (1095, 1262, 2052, 1300)]
VT_FLY = ('Tant que le Vautour a le trait ^^AÉRIEN^^, comme coût supplémentaire pour attaquer le Vautour, l’attaquant ou '
          'l’attaque doit avoir le trait ^^AÉRIEN^^, ou l’attaque doit avoir le mot-clé À Distance.')
VT_HALF = ('★ **Interruption forcée** : quand le Vautour attaque un personnage dont les points de vie restants sont '
           'inférieurs à la moitié de ses points de vie maximum, il gagne +1 ATQ pour cette attaque.')
VT_LOSES = 'le Vautour perd le trait ^^AÉRIEN^^ jusqu’à la fin du tour du joueur actif.'
VT_HALF_SELF = 'Si vos points de vie restants sont inférieurs à la moitié de vos points de vie maximum, cette carte gagne Renfort.'


def vulture(n, hp, body):
    return dict(src=n, tpl=PORTRAIT, title='Le Vautour', type='MÉCHANT', stats=True,
                title_box=dict(erase=(122, 78, 510, 178), x=130, base=170, cap=80, max_w=1100),
                type_box=dict(PORTRAIT['type'], x=62, base=284),
                trait='AÉRIEN. CRIMINEL.', trait_box=dict(erase=(490, 1262, 975, 1322), cx=731, base=1312, cap=41),
                erase=[(108, 1325, 1400, 1996)], box=(140, 1338, 1380, 1985), size=64, body=body,
                footer=f'LE VAUTOUR ({n}/24) / POINTS DE VIE {hp}', hp=True, hp_fill=(56, 2014, 1000, 2082))


def vt_minion(n, title, title_end, max_w, trait, body, sx=0.94):
    """Un sbire unique : `title_end`, le bout du titre anglais ; `max_w`, la place avant l'illustration."""
    return dict(src=n, tpl=PORTRAIT, title=title, type='SBIRE', stats=True,
                title_box=dict(erase=(131, 78, title_end + 12, 178), x=138, base=167, cap=80, max_w=max_w, sx=sx),
                type_box=dict(PORTRAIT['type'], base=280),
                trait=trait, trait_box=dict(erase=(400, 1260, 1085, 1320), cx=741, base=1309, cap=41),
                erase=[(108, 1325, 1400, 1975), (108, 1975, 1265, 1996)], box=(135, 1345, 1375, 1980), size=64, body=body,
                footer=f'LE VAUTOUR ({n}/24)')


def vt_attachment(n, title, start, trait, trait_x, stats, body):
    """Un attachement : `start`, le début (en bas) du titre vertical anglais."""
    return dict(src=n, tpl=ATTACHMENT, title=title, type='ATTACHEMENT', stats=stats,
                vtitle=dict(erase=(90, 640, 196, start + 10), start=start, base=182, cap=81, max_w=start - 120),
                trait=trait, trait_box=dict(erase=(trait_x[0] - 20, 1072, trait_x[1] + 20, 1132), cx=822, base=1122, cap=41),
                erase=[(305, 1140, 1400, 1995)], box=(318, 1150, 1380, 1985), size=64, body=body,
                footer=f'LE VAUTOUR ({n}/24)')


def vt_treachery(n, title, title_end, body, type_='TRAÎTRISE'):
    """Une traîtrise, ou l'obligation (`type_` None : « OBLIGATION » reste) ; `title_end` : le bout du titre anglais."""
    card = dict(src=n, tpl=PORTRAIT, title=title,
                title_box=dict(erase=(60, 78, title_end + 15, 178), x=76, base=167, cap=80, max_w=1150),
                erase=[(70, 1295, 1395, 1965), (70, 1965, 1260, 1996)], box=(92, 1312, 1375, 1980), size=64, body=body,
                footer=f'LE VAUTOUR ({n}/24)')
    if type_:
        card.update(type=type_, type_box=dict(PORTRAIT['type'], base=280))
    return card


def vt_side(n, title, title_end, body, erase=VT_SIDE_ERASE, box=(1035, 398, 2030, 1255)):
    return dict(src=n, tpl=VT_SIDE, title=title, type='MANIGANCE ANNEXE',
                title_box=dict(erase=(640, 112, title_end + 15, 236), x=650, base=219, cap=81, max_w=1330, slope=0.016),
                erase=erase, box=box, size=70, body=body, footer=f'LE VAUTOUR ({n}/24)')


VAUTOUR = {
    'vtr-01': vulture(1, 13, [('p', VT_FLY), ('f', '« Les vautours se repaissent des faibles. »')]),
    'vtr-02': vulture(2, 16, [('p', VT_FLY), ('p', VT_HALF)]),
    'vtr-03': vulture(3, 19, [('p', VT_FLY), ('p', VT_HALF)]),
    'vtr-04': dict(src=4, tpl=VT_MAIN_A, title='Chaos Aérien', type='MANIGANCE PRINCIPALE',
                   title_box=dict(erase=(85, 105, 815, 222), x=90, base=205, cap=81, max_w=1700, slope=0.011),
                   erase=[(95, 385, 1085, 1350)], box=(108, 398, 1080, 1340), size=64,
                   body=[('p', '**Contenu** : le Vautour (I) et le Vautour (II). __(Le Vautour (II) et le Vautour (III) à la place '
                               'en mode expert.)__ Les sets de rencontre Vautour et Standard. Un set de rencontre modulaire '
                               '__(recommandé : Vautour Rouge).__'),
                         ('p', '**Mise en place** : cherchez l’environnement Wingsuits du S.H.I.E.L.D. dans le deck Rencontre et '
                               'la pile de défausse Rencontre, et mettez-le en jeu. Avancez au stade 1B.')],
                   footer='LE VAUTOUR (4/24)'),
    'vtr-04.b': dict(src='4b', tpl=VT_MAIN_B, title='Chaos Aérien', type='MANIGANCE PRINCIPALE',
                     title_box=dict(erase=(285, 118, 1010, 232), x=290, base=215, cap=81, max_w=1280, slope=0.011),
                     erase=[(95, 380, 1145, 1000), (95, 1000, 1075, 1340)], box=(102, 385, 1070, 1335), size=64,
                     body=[('f', 'Le Vautour vole au-dessus de la ville et agresse les gens sans raison apparente. Attrapez-le '
                                 'avant que les victimes ne soient trop nombreuses.'),
                           ('p', '**Réponse forcée** : après qu’un personnage sans le trait ^^AÉRIEN^^ que vous contrôlez a contré '
                                 'et retiré de la menace de cette manigance, choisissez : soit vous infligez 1 dégât à ce personnage, '
                                 'soit vous placez 1 menace sur cette manigance.'),
                           ('p', '**Si cette manigance est achevée, les joueurs perdent la partie.**')],
                     footer='LE VAUTOUR (4/24)'),
    'vtr-05': dict(src=5, tpl=PORTRAIT, title='Wingsuits du S.H.I.E.L.D.', type='ENVIRONNEMENT',
                   title_box=dict(erase=(60, 78, 1137, 178), x=73, base=166, cap=80, max_w=1160),
                   type_box=dict(PORTRAIT['type'], base=283),
                   erase=[(105, 1290, 1400, 1996)], box=(135, 1318, 1340, 1985), size=64,
                   body=[('p', '**Action de héros** : dépensez 1 ressource de n’importe quel type → votre héros et chaque allié que '
                               'vous contrôlez gagnent le trait ^^AÉRIEN^^ jusqu’à la fin du round.'),
                         ('f', '« Votre adversaire refuse de redescendre du ciel. Avec ça, vous aurez une chance de l’attaquer. » '
                               '– Agent du S.H.I.E.L.D.')],
                   footer='LE VAUTOUR (5/24)'),
    'vtr-06': vt_minion(6, 'Le Tatou', 612, 510, 'CRIMINEL. ÉLITE. ALTÉRÉ.', [
        ('p', '★ **Réponse forcée** : après que le Tatou a attaqué et blessé un personnage, ce personnage gagne le trait '
              '^^AÉRIEN^^ jusqu’à la fin du round.'), ('sep',),
        ('p', '★ **Boost** : si cette attaque vous inflige des dégâts, vous gagnez le trait ^^AÉRIEN^^ jusqu’à la fin du round.')]),
    'vtr-07': vt_minion(7, 'Lapin Blanc', 758, 600, 'CRIMINEL.', [
        ('p', '★ **Réponse forcée** : après que Lapin Blanc vous a attaqué et blessé, si vous n’avez pas le trait ^^AÉRIEN^^, '
              'défaussez 1 carte prise au hasard dans votre main.'), ('sep',),
        ('p', '★ **Boost** : si cette attaque vous inflige des dégâts, défaussez 1 carte de votre main.'),
        ('f', '« Mon chou, cette tenue me grossit, tu trouves ? »')]),
    'vtr-08': vt_minion(8, 'Le Gibbon', 449, 350, 'CRIMINEL. MUTANT.', [
        ('p', 'Garde.'),
        ('p', '**Interruption forcée** : quand le Gibbon est censé subir n’importe quelle quantité de dégâts, prévenez 1 de ces '
              'dégâts.'),
        ('f', '« Je ne supporte pas qu’on se moque de moi ! »')], sx=0.84),
    'vtr-09': vt_attachment(9, 'Harnais Ailé', 1348, 'ARMURE. TECH.', (646, 998), [INS_MNG, INS_ATQ], [
        ('p', 'Attachez cette carte au Vautour.'),
        ('p', '★ **Interruption forcée** : quand le Vautour attaque un personnage qui a le trait ^^AÉRIEN^^, il gagne +1 ATQ '
              'pour cette attaque.'),
        ('p', '**Action de héros** : inclinez votre héros et défaussez 2 cartes de votre main → défaussez le Harnais Ailé. '
              + VT_LOSES[0].upper() + VT_LOSES[1:])]),
    'vtr-10': vt_attachment(10, 'Serres de Métal', 1625, 'ARME.', (715, 932), [INS_ATQ], [
        ('p', 'Attachez cette carte au Vautour.'),
        ('p', 'Le Vautour gagne Riposte 1.'),
        ('p', '★ **Interruption forcée** : quand le Vautour attaque, l’attaque gagne Perçant.'),
        ('p', '**Réponse de héros** : après que vous avez attaqué le Vautour, défaussez 1 carte de votre main → défaussez les '
              'Serres de Métal.'),
        ('f', '« Ne te débats pas. Ce sera bientôt fini. » – Le Vautour')]),
    'vtr-11': vt_attachment(11, 'Plumes Projectiles', 1937, 'ARME.', (715, 932), [], [
        ('p', 'Attachez cette carte au Vautour.'),
        ('p', '**Interruption forcée** : quand le Vautour vous attaque, défaussez les Plumes Projectiles et subissez 2 dégâts '
              'indirects (3 dégâts indirects à la place si vous avez le trait ^^AÉRIEN^^).'),
        ('p', '**Action de héros** : dépensez les ressources {ENERGIE}\u00a0{ENERGIE} → défaussez les Plumes Projectiles. '
              + VT_LOSES[0].upper() + VT_LOSES[1:])]),
    'vtr-13': vt_treachery(13, 'Emporté dans les Airs', 1001, type_=None, body=[
        ('p', 'Vous gagnez le trait ^^AÉRIEN^^. Vous ne pouvez pas passer sous forme d’alter ego.'),
        ('p', '**Réponse forcée** : après que vous avez attaqué le Vautour, choisissez : soit vous subissez 2 dégâts, soit vous '
              'dépensez une ressource {PHYSIQUE}. Défaussez Emporté dans les Airs.'),
        ('f', '« Tonton Vautour a deux mots à te dire ! » – Le Vautour')]),
    'vtr-15': vt_side(15, 'Enlèvement Aérien', 1474, [
        ('f', 'Le Vautour a enlevé un civil et menace de le lâcher du haut du ciel.'),
        ('p', 'Renfort.'),
        ('p', '**Interruption forcée** : quand la phase du Méchant commence, placez 3 menaces sur la manigance principale et '
              'défaussez l’Enlèvement Aérien.'),
        ('p', '**Une fois déjouée** : ' + VT_LOSES)]),
    'vtr-17': vt_side(17, 'Un Festin pour Vautours', 1654, [
        ('f', 'Le Vautour fait honneur à son nom en s’attaquant aux faibles et aux blessés.'),
        ('p', '**Une fois révélée** : placez 1 menace supplémentaire sur cette carte pour chaque personnage dont les points de '
              'vie restants sont inférieurs à la moitié de ses points de vie maximum.')],
        erase=VT_SIDE_ERASE[:2] + [(965, 900, 2052, 1020)], box=(1035, 398, 2030, 1015)),
    'vtr-18': vt_treachery(18, 'Abattu en Plein Vol', 1173, [
        ('p', 'Renfort.'),
        ('p', '**Une fois révélée** : si vous avez le trait ^^AÉRIEN^^, vous perdez le trait ^^AÉRIEN^^ jusqu’à la fin du round. '
              'Si vous avez perdu le trait ^^AÉRIEN^^ par cet effet, subissez 2 dégâts.'),
        ('f', '« Quand comprendras-tu ? L’air est mon élément ! » – Le Vautour')]),
    'vtr-21': vt_treachery(21, 'Coup en Piqué', 832, [
        ('p', '**Une fois révélée** : sonnez votre identité et défaussez 1 carte de votre main. Si vous avez le trait '
              '^^AÉRIEN^^, cette carte gagne Renfort.'), ('sep',),
        ('p', '★ **Boost** : si l’ennemi actif a le trait ^^AÉRIEN^^, donnez-lui 1 carte de boost supplémentaire pour cette '
              'activation.')]),
    'vtr-23': vt_treachery(23, 'Assaut Vorace', 1037, [
        ('p', '**Une fois révélée (alter ego)** : le Vautour manigance. ' + VT_HALF_SELF),
        ('p', '**Une fois révélée (héros)** : le Vautour vous attaque. ' + VT_HALF_SELF)]),
}

# Vautour Rouge (« Red Vulture », cycle 2), le set modulaire conseillé avec le Vautour : scans de 1500 × 2150 extraits
# du PDF d'impression, la mise en page du Vautour (cadre bleu au lieu de vert). Les icônes de boost commencent plus à
# gauche (trois sur le sbire) : l'effacement du bas de l'encadré s'arrête avant elles. Sur la manigance annexe,
# l'encadré penche un peu moins que sur celles du Vautour, et l'icône d'accélération est plus haute.
JN = 'le Vautour (James Natale)'
RV_SIDE_ERASE = [(1018, 385, 2066, 520), (1008, 520, 2066, 700), (996, 700, 2066, 900), (982, 900, 2066, 1090),
                 (970, 1090, 1455, 1262), (1095, 1262, 1455, 1300)]


def red_vulture(card, n, erase, box, **extra):
    """Une carte du Vautour (vt_minion, vt_treachery, vt_side), avec le pied et l'encadré de Vautour Rouge."""
    return dict(card, erase=erase, box=box, footer=f'VAUTOUR ROUGE ({n}/6)', **extra)


VAUTOUR_ROUGE = {
    'vro-01': red_vulture(vt_minion(1, 'Le Vautour (James Natale)', 1229, 1235, 'AÉRIEN. ALTÉRÉ.', [
        ('p', 'Coup Rapide. Vilenie.'),
        ('p', f'★ **Réponse forcée** : après que {JN} vous a attaqué et blessé, défaussez du dessus de votre deck un nombre '
              'de cartes égal au nombre de dégâts que vous avez subis.'),
        ('f', 'Cette version rouge sang du Vautour crache de l’acide sur ses proies avant de s’en repaître.')], sx=0.88),
        1, [(108, 1325, 1400, 1972), (108, 1972, 1138, 1996)], (135, 1345, 1375, 1965)),
    'vro-02': red_vulture(vt_side(2, 'Le Vautour Rouge', 1433, [
        ('f', 'Une créature rouge semblable à un vautour fond sur vous et interrompt brusquement votre combat.'),
        ('p', f'**Une fois révélée** : cherchez {JN} dans le deck Rencontre et la pile de défausse Rencontre, et mettez-le en '
              'jeu, engagé avec l’identité qui a le moins de points de vie restants.')]),
        2, RV_SIDE_ERASE, (1035, 398, 2040, 1085),
        title_box=dict(erase=(650, 112, 1448, 240), x=661, base=225, cap=81, max_w=1330, slope=0.0167)),
    'vro-03': red_vulture(vt_treachery(3, 'Jet d’Acide', 751, [
        ('p', '**Une fois révélée** : défaussez les 5 cartes du dessus du deck Rencontre. Pour chaque icône de boost sur les '
              'cartes défaussées par cet effet, défaussez la carte du dessus de votre deck.'), ('sep',),
        ('p', '★ **Boost** : après cette attaque, défaussez la carte du dessus de votre deck pour chaque dégât que cette attaque '
              'vous a infligé.')]),
        3, [(70, 1295, 1395, 1965), (70, 1965, 1238, 1996)], (92, 1312, 1375, 1960)),
    'vro-05': red_vulture(vt_treachery(5, 'Embuscade Vorace', 918, [
        ('p', f'**Une fois révélée (héros)** : {JN} attaque votre héros. S’il ne vous a pas attaqué par cet effet, défaussez '
              'les 6 cartes du dessus du deck Rencontre. Si le Vautour (James Natale) est dans la pile de défausse Rencontre, '
              'mettez-le en jeu, engagé avec vous.')]),
        5, [(70, 1295, 1395, 1965), (70, 1965, 1238, 1996)], (92, 1312, 1375, 1960)),
}

# Mode Chasseur : cinq environnements de campagne, un par méchant (Vermine, Scorpion, le Lézard, le Vautour, Kraven).
# Deux mises en page : celle des scans de 1500 × 2150 (A), et celle des scans de 1453 × 2081, remis à 1500 × 2150 (B),
# un peu plus haute et au texte un peu plus grand (capitales de 49 px au lieu de 46).
CHASSEUR_A = {
    'type': dict(fill=(55, 233, 398, 290), x=70, base=283, cap=41, max_w=330),
    'footer': dict(fill=(40, 2012, 800, 2085), x=63, base=2065, cap=41, max_w=730),
}
CHASSEUR_B = {
    'type': dict(fill=(55, 226, 395, 283), x=61, base=274, cap=42, max_w=330),
    'footer': dict(fill=(40, 2014, 795, 2087), x=57, base=2068, cap=43, max_w=730),
}
HUNTER = '***Mode Chasseur uniquement.***'


def environment(n, title, title_end, layout, body, box, size):
    """Un environnement du Mode Chasseur : `title_end`, le bout du titre anglais (ce qui est effacé)."""
    if layout == 'A':
        tpl, title_box, erase = CHASSEUR_A, dict(erase=(60, 78, title_end + 15, 178), x=73, base=167, cap=82, max_w=1250), (105, 1285, 1398, 1997)
    else:
        tpl, title_box, erase = CHASSEUR_B, dict(erase=(55, 68, title_end + 15, 176), x=65, base=163, cap=85, max_w=1250), (88, 1262, 1403, 1998)
    return dict(src=n, tpl=tpl, title=title, title_box=title_box, type='ENVIRONNEMENT', erase=[erase], box=box,
                size=size, body=[('p', HUNTER)] + body, footer='CAMPAGNE - MODE CHASSEUR')


AFTER_STEP_1 = '**Réponse forcée** : après l’étape 1 de la phase du Méchant,'
CHASSEUR = {
    'chs-01': environment(1, 'Rongeurs Enragés', 735, 'A', [
        ('p', 'Vermine et les Clones de Vermine gagnent +1 ATQ.'),
        ('p', '**Réponse forcée** : après qu’un sbire ^^RAT^^ est entré en jeu, placez 1 menace sur lui.')],
        box=(147, 1318, 1372, 1985), size=64),
    'chs-02': environment(2, 'La Piqûre du Scorpion', 1053, 'A', [
        ('p', '**Réponse forcée** : après la fin de la phase du Méchant, le premier joueur choisit :'),
        ('p', '• Placez 1 jeton Blessure sur J. Jonah Jameson.'),
        ('p', '• Défaussez des cartes du deck Rencontre jusqu’à défausser un attachement. Révélez cette carte.')],
        box=(132, 1290, 1375, 1995), size=64),
    'chs-03': environment(3, 'Sang-Froid', 723, 'B', [
        ('p', 'Le seuil de menace de la manigance principale est réduit de 1{JOUEUR}.'),
        ('p', '**Réponse forcée** : après que Curtis Connors s’est activé contre votre héros, attribuez-vous 1 carte Rencontre '
              'face cachée.')],
        box=(120, 1292, 1385, 1990), size=68),
    'chs-04': environment(4, 'Excellence Aérienne', 883, 'A', [
        ('p', f'{AFTER_STEP_1} placez 1 menace sur la manigance principale pour chaque identité qui n’a pas le trait '
              '^^AÉRIEN^^. Chaque identité qui a le trait ^^AÉRIEN^^ subit 2 dégâts indirects.')],
        box=(135, 1318, 1372, 1985), size=64),
    'chs-05': environment(5, 'Maître des Pièges', 821, 'B', [
        ('p', f'{AFTER_STEP_1} attribuez à chaque joueur 1 carte ^^PIÈGE^^ face cachée.'),
        ('p', '**Interruption forcée** : quand la pile de défausse ^^PIÈGE^^ est remélangée dans le deck ^^PIÈGE^^, '
              'attribuez au premier joueur 1 carte Rencontre face cachée.')],
        box=(118, 1278, 1385, 1992), size=68),
}

# Le Pavillon de Chasse (« Hunting Season ») : les cartes à acheter avec l'expérience de la campagne (« Campaign -
# The Lodge », 36 cartes), les quatre alliés prédateurs, Vermine et le Lézard en sbires, et les cartes Rencontre des
# sets de campagne expert, qui vont dans les decks des joueurs (dos bleu). Cartes joueur : cadre gris, encadré à
# rayons, pied aligné à droite dans un bandeau collé au bord droit ; cartes Rencontre : le cadre bleu de PORTRAIT.

def band_footer(img, spec, text):
    """Pied dans un bandeau noir en biais : le bandeau est repeint (ce qui efface le texte anglais) et, si le texte
    français est plus long, prolongé avec le même biais. `band` : côté où s'ouvre le bandeau ('left' : collé au bord
    droit, texte aligné à droite sur `right` ; 'right' : collé au bord gauche, texte à partir de `x`), lignes du
    haut et du bas, abscisse du bord en biais en haut et en bas."""
    b = spec['band']
    width = font('label', size_for_cap('label', spec['cap'])).getlength(text)
    (top, bottom), (edge_top, edge_bottom) = b['rows'], b['edge']
    if b['side'] == 'left':
        x = spec['right'] - width
        shift = min(0, x - b['margin'] - edge_top)
        fill_polygon(img, [(edge_top + shift, top), (img.width + 1, top), (img.width + 1, bottom), (edge_bottom + shift, bottom)])
    else:
        x = spec['x']
        shift = max(0, x + width + b['margin'] - edge_top)
        fill_polygon(img, [(-1, top), (edge_top + shift, top), (edge_bottom + shift, bottom), (-1, bottom)])
    draw_label(img, text, x, spec['base'], spec['cap'])


# le haut des parenthèses anglaises dépasse dans la bande noire au-dessus du bandeau : le bandeau repeint y monte
PLAYER_FOOTER = dict(right=1446, base=2059, cap=42, band=dict(side='left', rows=(2008, 2079), edge=(827, 767), margin=34))
ENC_FOOTER = dict(x=63, base=2065, cap=41, band=dict(side='right', rows=(2006, 2078), edge=(824, 849), margin=30))
OBLIGATION_FOOTER = dict(ENC_FOOTER, band=dict(ENC_FOOTER['band'], rows=(2008, 2078), edge=(944, 970)))
ALLY = {
    'type': dict(fill=(45, 300, 262, 364), x=55, base=356, cap=42, max_w=270),
    'stats': [dict(fill=(58, 618, 232, 673), text='CTR', cx=142, base=667, cap=42),
              dict(fill=(62, 1057, 222, 1112), text='ATQ', cx=141, base=1106, cap=42)],
    'footer': PLAYER_FOOTER,
}
EVENT = {'type': dict(fill=(50, 298, 300, 362), x=60, base=354, cap=42, max_w=270), 'footer': PLAYER_FOOTER}
SUPPORT_CARD = {'type': dict(fill=(50, 296, 300, 359), x=61, base=351, cap=42, max_w=270), 'footer': PLAYER_FOOTER}
UPGRADE = {'type': dict(fill=(40, 262, 335, 323), x=48, base=315, cap=42, max_w=282), 'footer': PLAYER_FOOTER}
ENC_MINION = dict(PORTRAIT, footer=ENC_FOOTER)
ENC_TREACHERY = dict(type=PORTRAIT['type'], footer=ENC_FOOTER)
ENC_OBLIGATION = dict(footer=OBLIGATION_FOOTER)      # « OBLIGATION » reste : même mot en français

LODGE = 'CAMPAGNE - LE PAVILLON DE CHASSE ({}/36)'
XP = 'Coût en expérience : {}.'


def lodge(n, tpl, type_, trait, body, title=None, size=64, box=None):
    """Une carte de « The Lodge » : `n`, son numéro (celui du premier exemplaire), qui est aussi celui du scan."""
    boxes = {   # traits (effacement), encadré : (effacement, texte), selon le modèle
        'ally': (dict(erase=(340, 1312, 1130, 1382), cx=734, base=1368, cap=43), [(95, 1385, 1398, 1955)], (130, 1410, 1392, 1958)),
        'event': (dict(erase=(420, 1308, 1060, 1380), cx=734, base=1367, cap=43), [(110, 1385, 1412, 1952)], (127, 1402, 1395, 1958)),
        # Le bord droit de l'encadré d'un soutien est en biais (x ≈ 1418 en haut, ≈ 1365 en bas) : effacement en marches.
        'support': (dict(erase=(410, 1296, 1065, 1368), cx=737, base=1356, cap=43),
                    [(110, 1378, 1400, 1500), (110, 1500, 1388, 1620), (110, 1620, 1376, 1740), (110, 1740, 1364, 1860),
                     (110, 1860, 1354, 1952)], (130, 1397, 1360, 1958)),
        'upgrade': (dict(erase=(600, 1296, 1010, 1352), cx=806, base=1344, cap=37), [(222, 1368, 1404, 1968)], (236, 1387, 1396, 1970)),
    }[tpl]
    card = dict(src=n, tpl={'ally': ALLY, 'event': EVENT, 'support': SUPPORT_CARD, 'upgrade': UPGRADE}[tpl],
                type=type_, erase=boxes[1], box=box or boxes[2], size=size,
                body=[('p', XP.format(body[0]))] + body[1:], footer=LODGE.format(n))
    if tpl == 'ally':
        card['stats'] = True
    if trait:
        card.update(trait=trait, trait_box=boxes[0])
    if title:
        card.update(title)
    return card


def event_title(text, x0, x1):
    """Titre centré d'un événement ; (x0, x1) : l'étendue du titre anglais."""
    return dict(title=text, title_box=dict(erase=(x0 - 14, 86, x1 + 14, 190), x=846, align='center', base=178, cap=79, max_w=1050))


def upgrade_title(text, y0, y1):
    """Titre vertical d'une amélioration, centré sur la bande ; (y0, y1) : l'étendue du titre anglais."""
    return dict(title=text, vtitle=dict(erase=(48, y0 - 14, 162, y1 + 14), erase_opts=dict(along='y'), cy=1044, base=145, cap=77, max_w=1450))


def ally_title(text, x0, x1):
    """Titre d'un allié unique, centré comme celui d'origine (étoile comprise) ; son sous-titre (le nom civil) reste."""
    return dict(title=text, title_box=dict(erase=(x0 - 12, 84, x1 + 12, 184), x=(x0 + x1) / 2, align='center', base=173, cap=77,
                                           max_w=900, star='ALLIE'))


def predator(n, title, trait, body):
    """Un allié prédateur (« Hunt Campaign / Basic ») : même cadre que les alliés du Pavillon, sans coût en expérience."""
    card = lodge(n, 'ally', 'ALLIÉ', trait, [None], title=title)
    card.update(body=body, footer='CAMPAGNE DE CHASSE / BASIQUE')
    return card


def encounter(n, tpl, type_, body, title, title_box, trait=None, footer=None, box=(138, 1344, 1398, 1985)):
    """Une carte au cadre bleu ; sans traits, le texte d'origine commence plus haut (les capitales dès y = 1320)."""
    card = dict(src=n, tpl=tpl, title=title, title_box=title_box, erase=[(100, 1326 if trait else 1296, 1392, 1990)],
                box=box, size=64, body=body, footer=footer)
    if type_:
        card['type'] = type_
    if tpl is ENC_MINION:
        card['stats'] = True
    if trait:
        card.update(trait=trait, trait_box=dict(erase=(440, 1258, 1045, 1322), cx=741, base=1309, cap=41))
    return card


def expert(k):
    return f'SET DE CAMPAGNE EXPERT #1 ({k}/4)'


SON = 'Fils de Kraven'
PAVILLON = {
    'pdc-01': lodge(1, 'ally', 'ALLIÉ', 'GARDIEN. HORS-LA-LOI.', [4,
        ('p', '★ L’attaque de base de Rocket Raccoon gagne À Distance, Perçant et Déferlement.'),
        ('f', '« Mais qu’est-ce que c’est que ce #%$@ de bazar ? Mes copains à fourrure paniquent sans raison ! »')]),
    'pdc-02': lodge(2, 'ally', 'ALLIÉ', 'MUTANT. X-MEN.', [4,
        ('p', '**Interruption** : quand Old Man Logan défend contre une attaque, infligez à l’attaquant des dégâts égaux à '
              'l’ATQ d’Old Man Logan.'),
        ('f', '« Je traquerai le coupable et je lui ferai payer. »')]),
    'pdc-03': lodge(3, 'ally', 'ALLIÉ', 'HÉROS À LOUER.', [4,
        ('p', '★ **Réponse forcée** : après que Black Cat a contré, défaussez la carte du dessus de votre deck. Si cette carte '
              'a une ressource {MENTAL} imprimée, ajoutez-la à votre main.'),
        ('f', '« Je me battrai pour vous… pour un bon prix, bien sûr. »')]),
    'pdc-04': lodge(4, 'ally', 'ALLIÉ', 'CHASSEUR. TERRE SAUVAGE.', [4,
        ('p', '**Réponse** : après que Ka-Zar est entré en jeu, infligez au méchant des dégâts égaux au numéro du stade '
              'du méchant.'),
        ('f', '« Aucune crapule ne peut se cacher du seigneur de la jungle ! »')]),
    'pdc-05': lodge(5, 'ally', 'ALLIÉ', 'CRIMINEL. MUTANT.', [1,
        ('p', '**Interruption** : quand le Gibbon est censé subir n’importe quelle quantité de dégâts, prévenez 1 de ces '
              'dégâts. (Limite d’une fois par phase.)'),
        ('f', '« Si même le Vautour accepte de travailler avec vous, alors je suis partant. »')]),
    'pdc-06': lodge(6, 'event', 'ÉVÉNEMENT', 'DÉFENSE. COMPÉTENCE.', [2,
        ('p', '**Interruption** : quand vous êtes censé subir n’importe quelle quantité de dégâts d’une attaque, prévenez 3 '
              'de ces dégâts. Si vous n’avez subi aucun dégât de cette attaque, piochez 1 carte.')],
        title=event_title('Esquive', 714, 978)),
    'pdc-09': lodge(9, 'event', 'ÉVÉNEMENT', 'TACTIQUE.', [1,
        ('p', '**Action de héros** : donnez au méchant jusqu’à trois cartes de boost face cachée. Piochez 1 carte pour '
              'chaque carte de boost face cachée ainsi donnée au méchant.')],
        title=event_title('Provocation', 701, 987)),
    'pdc-12': lodge(12, 'event', 'ÉVÉNEMENT', None, [3,
        ('p', '**Interruption de héros** : quand vous révélez une carte Rencontre, dépensez une ressource {PHYSIQUE} → '
              'annulez les effets « **Une fois révélée** » de cette carte Rencontre.')],
        title=event_title('Inébranlable', 614, 1078)),
    'pdc-15': lodge(15, 'event', 'ÉVÉNEMENT', 'ATTAQUE.', [2,
        ('p', '**Action de héros** __(attaque)__ : infligez 2 dégâts à un ennemi. Si cet ennemi est vaincu par cet effet, '
              'piochez 2 cartes.')],
        title=event_title('Coup de Grâce', 475, 1218)),
    'pdc-18': lodge(18, 'event', 'ÉVÉNEMENT', None, [2,
        ('p', '**Interruption** : quand vous contrez, augmentez de 2 la quantité de menace retirée par ce contre. Si ce '
              'contre retire la dernière menace d’une manigance, infligez 1 dégât à un ennemi et piochez 1 carte.')],
        title=event_title('Traces Fraîches', 541, 1152)),
    'pdc-21': lodge(21, 'support', 'SOUTIEN', 'LIEU. TERRE SAUVAGE.', [4,
        ('p', '**Action de héros** : inclinez la Terre Sauvage et infligez 1 dégât à un héros ou à un allié → ce personnage '
              'gagne +1 CTR et +1 ATQ jusqu’à la fin du round.')],
        title=dict(title='La Terre Sauvage', title_box=dict(erase=(519, 86, 1188, 184), x=852, align='center', base=175, cap=77,
                                                           max_w=1000, star='ALLIE'))),
    'pdc-22': lodge(22, 'upgrade', 'AMÉLIORATION', 'ARME.', [2,
        ('p', 'Restreint. Utilisations (3 jetons Munition).'),
        ('p', '**Action de héros** __(attaque)__ : retirez 1 jeton Munition du Fusil de Chasse et inclinez-le → infligez '
              '2 dégâts à un ennemi. Cette attaque gagne À Distance.')],
        title=upgrade_title('Fusil de Chasse', 725, 1363)),
    'pdc-25': lodge(25, 'upgrade', 'AMÉLIORATION', 'ARME.', [2,
        ('p', 'Restreint.'),
        ('p', '**Interruption** : quand vous effectuez une attaque de base, inclinez la Hachette → vous gagnez +1 ATQ pour '
              'cette attaque.')],
        title=upgrade_title('Hachette', 856, 1229)),
    'pdc-28': lodge(28, 'upgrade', 'AMÉLIORATION', 'ROBOT.', [3,
        ('p', '1 max par joueur.'),
        ('p', 'Votre héros gagne +1 ATQ.'),
        ('p', '**Interruption forcée** : quand vous êtes censé subir n’importe quelle quantité de dégâts, placez-les sur '
              'cette carte à la place. Ensuite, s’il y a au moins 3 dégâts sur cette carte, défaussez-la.')],
        title=upgrade_title('Robot Chasseur', 811, 1292), box=(232, 1376, 1396, 1974)),
    'pdc-31': lodge(31, 'upgrade', 'AMÉLIORATION', 'PRÉPARATION.', [1,
        ('p', '**Interruption** : quand un ennemi vous attaque, défaussez le Piège → infligez 2 dégâts à cet ennemi. Si cet '
              'ennemi est vaincu par cet effet, renvoyez le Piège dans votre main.')],
        title=upgrade_title('Piège', 934, 1158)),
    'pdc-34': lodge(34, 'upgrade', 'AMÉLIORATION', 'PRÉPARATION.', [2,
        ('p', '**Interruption de héros** : quand un ennemi est censé vous attaquer, défaussez À Couvert → cet ennemi '
              'manigance à la place, sans recevoir de carte de boost pour cette activation.')],
        title=upgrade_title('À Couvert', 843, 1248)),
    'pdc-37': predator(37, ally_title('Vermine', 643, 1036), 'ALTÉRÉ. PRÉDATEUR.', [
        ('p', 'Vermine entre en jeu avec 3 jetons Rat.'),
        ('p', '★ **Interruption** : quand Vermine attaque, retirez 1 jeton Rat de cette carte → Vermine ne subit pas de '
              'dégâts consécutifs pour cette attaque.'),
        ('f', '« Vermine en a assez d’être seul. Vermine veut des amis. »')]),
    'pdc-38': predator(38, None, 'CRIMINEL. PRÉDATEUR.', [
        ('p', '★ **Réponse** : après que Scorpion a attaqué et blessé un ennemi, infligez 1 dégât à Scorpion → sonnez cet '
              'ennemi et infligez-lui 1 dégât.'),
        ('f', '« Il est temps de livrer ce malfaiteur à la police ! (Ou un truc du genre.) »')]),
    'pdc-39': predator(39, ally_title('Le Lézard', 691, 1049), 'GÉNIE. PRÉDATEUR.', [
        ('p', '★ Tant que vous êtes sous forme d’alter ego, le Lézard gagne +3 CTR.'),
        ('p', '★ Tant que vous êtes sous forme de héros, le Lézard gagne +3 ATQ.'),
        ('f', '« On m’a donné une seconde chance. Je ne l’ai jamais méritée. Mais je vais la saisir. »')]),
    'pdc-40': predator(40, ally_title('Le Vautour', 662, 1097), 'AÉRIEN. PRÉDATEUR. CRIMINEL.', [
        ('p', '**Action** : inclinez le Vautour et infligez-lui 1 dégât → redressez un personnage ami. Ce personnage gagne '
              'le trait ^^AÉRIEN^^ jusqu’à la fin de la phase.'),
        ('f', '« Personne ne déteste les héros plus que moi, mais ce ne sont pas nos ennemis pour l’instant. »')]),
    'pdc-41': encounter(41, ENC_MINION, 'SBIRE', [
        ('p', 'Vermine entre en jeu avec 3 jetons Rat.'),
        ('p', '**Interruption forcée** : quand Vermine est censé subir n’importe quelle quantité de dégâts, retirez-lui '
              '1 jeton Rat à la place.'),
        ('f', '« Profanateur ! Envahisseur ! Faiseur de mal ! »')],
        'Vermine', dict(erase=(62, 76, 478, 178), x=73, base=167, cap=80, max_w=650, star='RENCONTRE'),
        trait='ALTÉRÉ. RAT.', footer='CAMPAGNE DE CHASSE / RENCONTRE'),
    'pdc-42': encounter(42, ENC_MINION, 'SBIRE', [
        ('p', 'Coup Rapide. Riposte 1.'),
        ('p', '**Interruption forcée** : quand le Lézard attaque, l’attaque gagne Perçant.'),
        ('f', '« BRISER MAMMIFÈRE : RENDRE IMMOBILE ! »')],
        'Le Lézard', dict(erase=(62, 76, 442, 178), x=73, base=167, cap=80, max_w=1000, star='RENCONTRE'),
        trait='BRUTE. REPTILE.', footer='CAMPAGNE DE CHASSE / RENCONTRE'),
    'pdc-43': encounter(43, ENC_MINION, 'SBIRE', [
        ('p', 'Coup Rapide.'),
        ('f', 'Kraven a envoyé ses nombreux fils de par le monde pour qu’ils prouvent leur valeur en chassant des proies '
              'de choix.')],
        SON, dict(erase=(58, 78, 748, 178), x=71, base=168, cap=80, max_w=1000),
        trait='CHASSEUR. MERCENAIRE.', footer=expert(1)),
    'pdc-44': encounter(44, ENC_OBLIGATION, None, [
        ('p', 'Vous ne pouvez pas changer de forme.'),
        ('p', '**Action** : inclinez votre identité → défaussez Capturé !'),
        ('f', f'« Je te tiens ! » – {SON}')],
        'Capturé !', dict(erase=(58, 76, 545, 176), x=70, base=164, cap=80, max_w=1000),
        footer=expert(2), box=(133, 1312, 1398, 1985)),
    'pdc-45': encounter(45, ENC_OBLIGATION, None, [
        ('p', 'Chaque sbire engagé avec vous gagne Coup Rapide.'),
        ('p', '**Action d’alter ego** : défaussez une carte de votre main → défaussez Traqué !'),
        ('f', 'Vos ennemis ont flairé votre piste. Semez-les !')],
        'Traqué !', dict(erase=(58, 76, 460, 176), x=73, base=164, cap=80, max_w=1000),
        footer=expert(3), box=(133, 1312, 1398, 1985)),
    'pdc-46': encounter(46, ENC_TREACHERY, 'TRAÎTRISE', [
        ('p', '**Une fois révélée** : choisissez : soit vous dépensez une ressource {ENERGIE}, soit vous subissez 2 dégâts.'),
        ('f', 'Vos ennemis vous ont empoisonné.')],
        'Empoisonné !', dict(erase=(58, 76, 530, 178), x=77, base=166, cap=80, max_w=1000),
        footer=expert(4), box=(110, 1307, 1398, 1985)),
}

# --- Le Pavillon de Chasse : feuille de campagne ----------------------------------------------------------------------
# La feuille (journal.png, 2546 × 3286) est imprimée couchée : elle est redressée (3286 × 2546), traduite, puis
# recouchée. Coordonnées ci-dessous : feuille redressée.

LOG_NAVY = (28, 48, 84)
LOG_COLS = [193, 936, 1685, 2443]          # début des libellés de chaque colonne
LOG_COL_W = 670                            # largeur utile avant le séparateur bleu
LOG_CAP, LOG_GAP = 39, 56.5                # capitales et interligne des libellés (Nunito Sans SemiBold)
LOG_LABELS = [                             # (haut des capitales de la 1re ligne anglaise, lignes françaises)
    (383, ['Identité']),
    (491, ['Points de vie restants']),
    (599, ['Cartes Rencontre dans le', 'deck du joueur']),
    (924, ['Allié prédateur']),
    (1140, ['Cartes spécifiques au', 'héros retirées du deck']),
    (1414, ['Expérience']),
    (1520, ['Cartes du Pavillon', 'de Chasse']),
    (2118, ['Notes de scénario']),
]


def flat_rows(arr, x, color, y0, y1, tol=3):
    """Premier et dernier rang, entre y0 et y1, où la colonne x a la couleur unie `color` (un bandeau)."""
    ys = [y for y in range(y0, y1) if np.abs(arr[y, x].astype(int) - color).max() <= tol]
    return min(ys), max(ys)


def clone_above(arr, ys, xs, top, chunk=120, reach=40):
    """Refait les pixels (ys, xs), au-dessus du rang `top`, avec l'illustration située plus haut : par tranches
    de `chunk` px, le décalage (dx, -d) retenu est celui qui raccorde le mieux au pourtour (les traits continuent)."""
    if not len(ys):
        return
    d = top - ys.min() + 3
    hole = np.zeros(arr.shape[:2], bool)
    hole[ys, xs] = True
    ring = grow(hole, 4) & ~hole
    ring[top:] = False
    src = arr.astype(int)
    for c0 in range(xs.min(), xs.max() + 1, chunk):
        sel = (xs >= c0) & (xs < c0 + chunk)
        if not sel.any():
            continue
        ry, rx = np.nonzero(ring[:, max(0, c0 - 8):c0 + chunk + 8])
        rx = rx + max(0, c0 - 8)
        best = min(range(-reach, reach + 1, 2), key=lambda dx: np.abs(src[ry, rx] - src[ry - d, rx + dx]).mean())
        arr[ys[sel], xs[sel]] = arr[ys[sel] - d, xs[sel] + best]


def erase_white(arr, rect, color, rows, above='clone'):
    """Efface un texte blanc à contour posé sur un bandeau uni `color` (rangs `rows`). Ce qui déborde au-dessus du
    bandeau est refait avec l'illustration (`clone`) ou, comme ce qui déborde dessous, avec le papier voisin."""
    x0, y0, x1, y1 = rect
    sub = arr[y0:y1, x0:x1].astype(int)
    mask = np.zeros(arr.shape[:2], bool)
    mask[y0:y1, x0:x1] = grow((sub.mean(axis=2) > 200) & (sub.max(axis=2) - sub.min(axis=2) < 45), 7)
    top, bottom = rows
    band = np.zeros_like(mask)
    band[top:bottom + 1] = True
    arr[mask & band] = color
    ys, xs = np.nonzero(mask & ~band)
    if above == 'clone':
        up = ys < top
        clone_above(arr, ys[up], xs[up], top)
        ys, xs = ys[~up], xs[~up]
    if len(ys):
        y0, y1, x0, x1 = max(0, ys.min() - 60), ys.max() + 60, max(0, xs.min() - 60), xs.max() + 60
        holes = np.zeros(arr.shape[:2], bool)
        holes[ys, xs] = True
        sub = arr[y0:y1, x0:x1].astype(np.float32)
        paper = (sub.mean(axis=2) > 150) & (sub.max(axis=2) - sub.min(axis=2) < 95) & ~(band | mask)[y0:y1, x0:x1]
        arr[y0:y1, x0:x1] = fill_holes(sub, holes[y0:y1, x0:x1], paper).clip(0, 255).astype(np.uint8)


def heading(img, text, x, base, cap, outline, max_w, bold=3, ring=4, align='left', sx=1.0):
    """Titre blanc à contour `outline` de `ring` px, en Nunito Sans Bold Italic épaissi de `bold` px."""
    size = size_for_cap('bi', cap)
    while True:
        f = font('bi', size)
        width = (f.getlength(text) + 2 * bold) * sx
        if width <= max_w:
            break
        size *= 0.99
    if align == 'center':
        x -= width / 2
    elif align == 'right':
        x -= width
    for stroke, color in ((bold + ring, outline), (bold, (255, 255, 255))):
        layer, (ax, ay), _ = text_layer([(font('bi', size), text)], size, stroke=stroke)
        if sx != 1.0:
            layer = layer.resize((round(layer.width * sx), layer.height), Image.LANCZOS)
            ax *= sx
        paste_layer(img, layer, color, (x + bold * sx, base), (ax, ay))


def log_label(img, lines, x, base):
    """Libellé d'une colonne, demi-gras, suivi de « : » en romain."""
    size = size_for_cap('sb', LOG_CAP)
    for k, line in enumerate(lines):
        parts = [(font('sb', size), line)] + ([(font('r', size), NBSP + ':')] if k == len(lines) - 1 else [])
        layer, anchor, width = text_layer(parts, size)
        if width > LOG_COL_W:
            raise SystemExit(f'Libellé trop long pour sa colonne : {line} ({width:.0f} px)')
        paste_layer(img, layer, LOG_NAVY, (x, base + k * LOG_GAP), anchor)


def campaign_log(src, out):
    """Feuille de campagne « Hunting Season » en français."""
    img = Image.open(src).convert('RGB').rotate(90, expand=True)
    arr = np.asarray(img).copy()
    for x in LOG_COLS:     # libellés bleu marine sur le papier dégradé
        erase_dark(arr, [(x - 12, 370, x + LOG_COL_W - 10, 2175)], thr=165, chroma=75, paper_chroma=95)
    brown, slate, band = (141, 45, 0), (89, 108, 142), (121, 144, 184)   # titre, journal, bande des joueurs
    b_rows, s_rows = flat_rows(arr, 1290, brown, 100, 240), flat_rows(arr, 3100, slate, 100, 240)
    p_rows = flat_rows(arr, 850, band, 236, 330)
    erase_white(arr, (175, 85, 1290, 225), brown, b_rows)
    erase_white(arr, (2110, 85, 3000, 225), slate, s_rows)
    players = [(285, 729), (1044, 1490), (1792, 2239), (2548, 2999)]     # étendue de « PLAYER #n »
    for x0, x1 in players:
        erase_white(arr, (x0 - 15, 236, x1 + 16, 330), band, p_rows, above='paper')
    img = Image.fromarray(arr)
    heading(img, 'SAISON DE CHASSE', 186, 191, 87, (78, 25, 0), max_w=1087, sx=0.97)
    # « JOURNAL DE CAMPAGNE », plus long que « CAMPAIGN LOG » : le bandeau est rallongé vers la gauche (bout arrondi
    # redessiné), en gardant ses marges, sans passer x 1400 (le bandeau brun finit à 1304)
    right, margin, sx = 2985, 2123 - 1980, 0.95
    width = (font('bi', size_for_cap('bi', 84)).getlength('JOURNAL DE CAMPAGNE') + 6) * sx
    left = max(1400, round(right - width - margin))
    fill_rounded(img, (left, s_rows[0] - 0.5, 2040, s_rows[1] + 0.5), 14, slate)
    heading(img, 'JOURNAL DE CAMPAGNE', right, 183, 84, (40, 67, 114), max_w=right - left - margin, sx=sx, align='right')
    for k, (x0, x1) in enumerate(players):
        heading(img, f'JOUEUR {k + 1}', (x0 + x1) / 2, 308, 61, band, max_w=600, align='center')
    for top, lines in LOG_LABELS:
        for x in LOG_COLS:
            log_label(img, lines, x, top + LOG_CAP)
    img.rotate(-90, expand=True).save(out, optimize=True)


# Par set : cartes ; icônes du texte : nom → (scan, rectangle, ligne de base[, marges[, capitales du texte]]) ;
# icône « par joueur » du pied ; étoiles d'unicité des titres : nom → (scan, rectangle, ligne de base du titre, écart).
SETS = {
    'vermine': dict(cards=VERMINE,
                    icons={'RAT': (1, (440, 1328, 533, 1392), 1378)},        # Even More Rats : « Threat on RAT minions »
                    player=(25, (716, 2018, 764, 2072))),                    # Vermin (I) : « HIT POINTS 12 » + icône
    'scorpion': dict(cards=SCORPION, icons={
        'JOUEUR': (7, (388, 1760, 434, 1812), 1808, (10, 2), 42),           # Scorpion’s Tail : « 10 [par joueur] »
        'BOOST': (19, (128, 1684, 192, 1742), 1733, (2, 2), 46),             # Tail Enhancements : « ([boost]) »
        'PHYSIQUE': (23, (335, 1402, 391, 1450), 1446, (2, 2), 47)},         # Restraining Pincers : « spend [physique] »
        player=(1, (772, 2018, 816, 2072))),                                 # Scorpion (I) : « HIT POINTS 15 » + icône
    'lezard': dict(cards=LEZARD, trait_cap=0.93, icons={
        'JOUEUR': ('1b', (836, 1585, 890, 1646), 1640, (8, 2), 46),         # The Lizard (I) : « discard 1 [par joueur] »
        'ENERGIE': (10, (990, 1515, 1050, 1580), 1567, (2, 2), 46),         # Komodo Claws : « spend a [énergie] »
        'MENTAL': (12, (1006, 1640, 1066, 1702), 1691, (2, 2), 46),         # Lizard Tail : « spend a [mental] »
        'PHYSIQUE': (13, (1010, 1662, 1072, 1716), 1709, (2, 2), 46)},      # Alligator Jaws : « spend a [physique] »
        player=('1b', (786, 2018, 834, 2074))),                             # The Lizard (I) : « HIT POINTS 14 » + icône
    'instincts-sauvages': dict(cards=INSTINCTS, icons={
        'JOUEUR': (4, (780, 1388, 832, 1446), 1440, (12, 2)),               # Cornered Animal : « 6 [par joueur] »
        'ENERGIE': (4, (1200, 1462, 1258, 1530), 1517),                     # Cornered Animal : « spend a [énergie] »
        'PHYSIQUE': (2, (532, 1620, 590, 1672), 1666),                      # Primal Strength : « spend [physique] [physique] »
        'BOOST': (3, (130, 1760, 189, 1822), 1810)}),                       # Unleashed Beast : « ([boost]) »
    'esclaves-du-lezard': dict(cards=ESCLAVES, icons={
        'JOUEUR': (1, (1392, 716, 1446, 774), 770, (12, 2), 50)}),          # Wake Your Inner Lizard : « additional 1 [par joueur] »
    'vautour': dict(cards=VAUTOUR, icons={
        'ENERGIE': (11, (920, 1690, 978, 1750), 1738, (2, 2), 46),          # Projectil Feathers : « spend [énergie] [énergie] »
        'PHYSIQUE': (13, (722, 1658, 785, 1708), 1702, (2, 2), 46)},        # Forcefully Elevated : « spend a [physique] »
        player=(1, (746, 2018, 792, 2072))),                                # Vulture (I) : « HIT POINTS 13 » + icône
    'vautour-rouge': dict(cards=VAUTOUR_ROUGE, icons={}),
    'mode-chasseur': dict(cards=CHASSEUR, trait_cap=0.91, icons={
        'JOUEUR': (3, (893, 1498, 945, 1557), 1553, (8, 2), 49)}),          # Cold-Blooded : « reduced by 1 [par joueur] »
    'pavillon-de-chasse': dict(cards=PAVILLON, trait_cap=0.91, icons={
        'MENTAL': (3, (1104, 1688, 1162, 1748), 1738, (2, 2), 45),          # Black Cat : « a printed [mental] resource »
        'PHYSIQUE': (12, (905, 1607, 962, 1654), 1651, (2, 2), 45),         # Steadfast : « spend a [physique] resource »
        'ENERGIE': (46, (381, 1395, 439, 1455), 1445, (2, 2), 45)},         # Poisoned! : « spend a [énergie] resource »
        stars={'ALLIE': (39, (686, 84, 752, 178), 173, 17),                 # Lizard (allié)
               'RENCONTRE': (42, (68, 76, 132, 172), 167, 17)},             # Lizard (sbire)
        sheets={'journal': campaign_log}),                                  # feuille de campagne
}


def open_scan(path):
    """Un scan, remis à 1500 × 2150 px (2150 × 1500 à l'horizontale), la taille des modèles, s'il en a une autre."""
    img = Image.open(path).convert('RGB')
    size = (2150, 1500) if img.width > img.height else (1500, 2150)
    return img if img.size == size else img.resize(size, Image.LANCZOS)


def build(card, src_dir, icons, player, trait_cap=1.0, stars=None):
    img = open_scan(os.path.join(src_dir, f"{card['src']}.png"))
    arr = np.array(img)
    tpl = card.get('tpl', {})

    stats = tpl.get('stats', []) if card.get('stats') is True else card.get('stats', [])
    vtitle = card.get('vtitle')
    # le titre et le pied ne sont réécrits que si la carte en donne la traduction ; sinon ceux d'origine restent
    title = (card.get('title_box') or tpl.get('title')) if 'title' in card and not vtitle else None
    boxes = {'type': card.get('type_box') or tpl.get('type') if 'type' in card else None, 'vtype': tpl.get('vtype'),
             'footer': tpl.get('footer') if card.get('footer') else None}
    band = boxes['footer'] if boxes['footer'] and 'band' in boxes['footer'] else None
    if band:   # pied dans un bandeau en biais : repeint après l'effacement (band_footer)
        boxes['footer'] = None

    # 1. effacer
    if title:
        erase_dark(arr, [title['erase']], **title.get('erase_opts', {}))
    if vtitle:
        erase_dark(arr, [vtitle['erase']], **vtitle.get('erase_opts', {}))
    if card.get('trait'):
        erase_dark(arr, [card['trait_box']['erase']], **card.get('erase_opts', {}))
    erase_dark(arr, card['erase'], **card.get('erase_opts', {}))
    for box in boxes.values():
        if box:
            fill(arr, box['fill'])
    if card.get('hp'):   # pied « … / POINTS DE VIE 12 » suivi de l'icône « par joueur »
        fill(arr, card.get('hp_fill', (56, 2014, 780, 2082)))
    for st in stats:
        fill(arr, st['fill'])
    img = Image.fromarray(arr)

    # 2. écrire
    if band:
        band_footer(img, band, card['footer'])
    if title:
        draw_title(img, card['title'], title['x'], title['base'], title['cap'], title['max_w'], title.get('slope', 0.0),
                   sx=title.get('sx', 0.94), align=title.get('align', 'left'), star=(stars or {}).get(title.get('star')))
    if vtitle:
        centered = 'cy' in vtitle
        draw_title(img, card['title'], vtitle['cy'] if centered else vtitle['start'], vtitle['base'], vtitle['cap'],
                   vtitle['max_w'], vertical=True, align='center' if centered else 'left')
    if boxes['vtype']:
        t = boxes['vtype']
        draw_label(img, card['type'], t['start'], t['base'], t['cap'], max_w=t['max_w'], vertical=True)
    for key in ('type', 'footer'):
        if boxes[key]:
            t = boxes[key]
            text = card['type'] if key == 'type' else card['footer']
            draw_label(img, text, t['x'], t['base'], t['cap'], t.get('max_w', 10_000), slope=t.get('slope', 0.0),
                       after=player if (key == 'footer' and card.get('hp')) else None, sx=t.get('sx', 1.0))
    for st in stats:
        draw_label(img, st['text'], st['cx'], st['base'], st['cap'], style='stat', align='center')
    if card.get('trait'):
        t = card['trait_box']
        draw_label(img, card['trait'], t['cx'], t['base'], t['cap'], style='trait', color=(20, 18, 16), align='center', sx=1.03)
    size = Body(icons, trait_cap).draw(img, card['box'], card['body'], card['size'])
    return img, size


def find_fonts(path):
    """Premier dossier `polices` trouvé en remontant depuis `path`."""
    path = os.path.abspath(path)
    while True:
        if os.path.isdir(os.path.join(path, 'polices')):
            return os.path.join(path, 'polices')
        parent = os.path.dirname(path)
        if parent == path:
            return None
        path = parent


def main():
    if len(sys.argv) < 4 or sys.argv[1] not in SETS:
        raise SystemExit(__doc__)
    deck, src_dir, out_dir, only = SETS[sys.argv[1]], sys.argv[2], sys.argv[3], sys.argv[4:]
    fonts = find_fonts(src_dir)
    if fonts:
        FONT_DIRS.insert(0, fonts)
    os.makedirs(out_dir, exist_ok=True)
    scan = lambda n: open_scan(os.path.join(src_dir, f'{n}.png'))
    icons = {name: text_icon(scan(spec[0]), *spec[1:]) for name, spec in deck['icons'].items()}
    player = sprite(scan(deck['player'][0]), deck['player'][1], light=True, color=(255, 255, 255))[0] if 'player' in deck else None
    stars = {}
    for name, (n, rect, base, gap) in deck.get('stars', {}).items():
        pic, top = sprite(scan(n), rect, paper=160)    # la barre du titre, plus sombre au bord, reste vide
        stars[name] = dict(img=pic, rise=base - top, gap=gap)
    for cid, card in deck['cards'].items():
        if only and cid not in only:
            continue
        img, size = build(card, src_dir, icons, player, deck.get('trait_cap', 1.0), stars)
        img.save(os.path.join(out_dir, f'{cid}.png'), optimize=True)
        print(f'{cid}  texte en {size:.1f} px')
    for name, make in deck.get('sheets', {}).items():
        if only and name not in only:
            continue
        make(os.path.join(src_dir, f'{name}.png'), os.path.join(out_dir, f'{name}.png'))
        print(f'{name}  feuille')


if __name__ == '__main__':
    main()
