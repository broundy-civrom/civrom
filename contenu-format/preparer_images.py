#!/usr/bin/env python3
"""
Préparation des illustrations d'un paquet Civilisation romaine (format 1.1.0).

Usage :
  python3 preparer_images.py paquet.json --brutes DOSSIER_IMAGES_BRUTES [--sortie DOSSIER]
                             [--largeur-max 1600] [--poids-cible 350000]

Pour chaque illustration déclarée dans « assets » :
  1. cherche l'image brute nommée d'après son identifiant dans DOSSIER_IMAGES_BRUTES
     (ex. P2-M03-F001.png, .jpg, .jpeg, .webp, .tif, .bmp ou .gif) ;
  2. la redimensionne (plus grand côté ≤ --largeur-max pixels, jamais agrandie), supprime les
     métadonnées (EXIF, GPS…) et la compresse en WebP (qualité ajustée pour viser --poids-cible
     octets ; 1,5 Mo au plus) ; JPEG si Pillow ne sait pas écrire le WebP ;
  3. l'enregistre dans le dossier de sortie sous le nom <identifiant>_v<version>.webp ;
  4. renseigne dans le paquet : file, sha256, mime, bytes, width, height.

Une illustration sans image brute est conservée telle quelle si son fichier est déjà présent
dans le dossier de sortie avec la bonne empreinte (illustration inchangée) ; sinon : erreur.

Le paquet complété est écrit dans le dossier de sortie (même nom de fichier), avec
"format_version": "1.1.0", puis contrôlé avec valider_paquet.py. Le dossier de sortie contient
alors tout ce qu'il faut livrer : le JSON et ses images, côte à côte.

Remplacer une illustration : incrémenter sa « version », ajouter « revision_note », placer la
nouvelle image brute dans le dossier des images brutes et relancer ce script. Le nouveau fichier
porte un autre nom (_v2) : l'ancien reste dans les archives de livraison, l'application le supprime
d'elle-même une fois la nouvelle version importée.

Code de sortie : 0 si tout est prêt et valide.
"""
import argparse
import hashlib
import io
import json
import sys
from pathlib import Path

MAX_BYTES = 1_500_000
RAW_EXT = (".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp", ".gif")


def find_raw(folder, asset_id):
    for ext in RAW_EXT:
        for cand in (folder / f"{asset_id}{ext}", folder / f"{asset_id}{ext.upper()}"):
            if cand.is_file():
                return cand
    return None


def encode(im, fmt, quality):
    buf = io.BytesIO()
    if fmt == "WEBP":
        im.save(buf, "WEBP", quality=quality, method=6)
    else:
        im.save(buf, "JPEG", quality=quality, optimize=True, progressive=True)
    return buf.getvalue()


def prepare(raw_path, max_side, target):
    from PIL import Image, ImageOps, features

    with Image.open(raw_path) as src:
        im = ImageOps.exif_transpose(src)  # orientation de l'appareil photo appliquée, puis EXIF supprimé
        im.load()
    if getattr(im, "n_frames", 1) > 1:
        im.seek(0)
    has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
    webp = features.check("webp")
    if has_alpha and webp:
        im = im.convert("RGBA")
    else:
        if has_alpha:  # JPEG sans transparence : fond blanc
            bg = Image.new("RGB", im.size, (255, 255, 255))
            bg.paste(im.convert("RGBA"), mask=im.convert("RGBA").split()[-1])
            im = bg
        else:
            im = im.convert("RGB")
    w, h = im.size
    scale = min(1.0, max_side / max(w, h))
    if scale < 1.0:
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    fmt, ext, mime = ("WEBP", "webp", "image/webp") if webp else ("JPEG", "jpg", "image/jpeg")
    data = None
    for q in (88, 82, 76, 70, 64, 58, 52):
        data = encode(im, fmt, q)
        if len(data) <= target:
            break
    return data, ext, mime, im.size


def main(argv):
    ap = argparse.ArgumentParser(description="Prépare les illustrations d'un paquet Civilisation romaine.")
    ap.add_argument("paquet")
    ap.add_argument("--brutes", required=True, help="dossier des images brutes nommées d'après l'identifiant (P2-M03-F001.png…)")
    ap.add_argument("--sortie", help="dossier de livraison (par défaut : dossier du paquet)")
    ap.add_argument("--largeur-max", type=int, default=1600)
    ap.add_argument("--poids-cible", type=int, default=350_000)
    a = ap.parse_args(argv[1:])

    try:
        from PIL import Image  # noqa: F401
    except ImportError:
        print("ERREUR : le module Pillow est nécessaire (pip install Pillow)")
        return 2

    pack_path = Path(a.paquet)
    raw_dir = Path(a.brutes)
    out_dir = Path(a.sortie) if a.sortie else pack_path.resolve().parent
    out_dir.mkdir(parents=True, exist_ok=True)
    data = json.loads(pack_path.read_text(encoding="utf-8"))
    assets = data.get("assets") or []
    errors = []
    for asset in assets:
        aid = asset.get("id", "?")
        version = asset.get("version", 1)
        raw = find_raw(raw_dir, aid)
        if raw is None:
            existing = out_dir / asset.get("file", "")
            if asset.get("file") and existing.is_file() and hashlib.sha256(existing.read_bytes()).hexdigest() == asset.get("sha256"):
                print(f"= {aid} : inchangée ({existing.name})")
                continue
            errors.append(f"{aid} : image brute introuvable dans {raw_dir} (nommer le fichier {aid}.png, .jpg, .webp…)")
            continue
        img, ext, mime, (w, h) = prepare(raw, a.largeur_max, a.poids_cible)
        if len(img) > MAX_BYTES:
            errors.append(f"{aid} : encore {len(img)} octets après compression (1,5 Mo au plus) — réduire --largeur-max")
            continue
        name = f"{aid}_v{version}.{ext}"
        (out_dir / name).write_bytes(img)
        asset.update({"file": name, "sha256": hashlib.sha256(img).hexdigest(), "mime": mime, "bytes": len(img), "width": w, "height": h})
        print(f"✓ {aid} : {raw.name} → {name} ({w}×{h} px, {len(img) // 1024} Ko)")

    if errors:
        for e in errors:
            print(f"ERREUR {e}")
        return 1
    if assets:
        data["format_version"] = "1.1.0"
    out_pack = out_dir / pack_path.name
    out_pack.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nPaquet complété : {out_pack}")

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import valider_paquet

    print("\nContrôle avec valider_paquet.py :")
    return valider_paquet.main(["valider_paquet.py", str(out_pack)])


if __name__ == "__main__":
    sys.exit(main(sys.argv))
