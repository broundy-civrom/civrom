#!/usr/bin/env python3
"""Tests de preparer_images.py et du validateur (images). Usage : python3 tests/python/test_preparer.py (Pillow requis)."""
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
FMT = ROOT / "contenu-format"
EXAMPLE = FMT / "exemple-illustre" / "exemple-paquet-illustre.json"
results = []


def check(name, ok, detail=""):
    results.append(ok)
    print(f"{'✓' if ok else '✗'} {name}{' — ' + detail if detail and not ok else ''}")


def run(*args):
    return subprocess.run([sys.executable, *map(str, args)], capture_output=True, text=True)


with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)

    # 1. Exemple livré : images déjà prêtes, rien à refaire
    empty = tmp / "vide"
    empty.mkdir()
    copy = tmp / "exemple"
    shutil.copytree(EXAMPLE.parent, copy)
    r = run(FMT / "preparer_images.py", copy / EXAMPLE.name, "--brutes", empty)
    check("exemple : illustrations inchangées reconnues, paquet valide", r.returncode == 0 and r.stdout.count("inchangée") == 2, r.stdout + r.stderr)

    # 2. Nouvelles images brutes : grande carte PNG transparente, photo JPEG avec métadonnées
    raw = tmp / "brutes"
    raw.mkdir()
    big = Image.new("RGBA", (3200, 2000), (0, 0, 0, 0))
    ImageDraw.Draw(big).ellipse((200, 200, 3000, 1800), fill=(180, 120, 60, 255))
    big.save(raw / "P2-M03-F001.png")
    photo = Image.new("RGB", (1200, 900), (90, 120, 160))
    exif = Image.Exif()
    exif[0x010E] = "description privée"  # ImageDescription
    exif[0x013B] = "auteur privé"  # Artist
    photo.save(raw / "P2-M03-F002.jpg", exif=exif.tobytes())
    pack = json.loads(EXAMPLE.read_text(encoding="utf-8"))
    pack["assets"][0]["version"] = 3
    pack["assets"][0]["revision_note"] = "Nouvelle carte"
    src = tmp / "paquet.json"
    src.write_text(json.dumps(pack, ensure_ascii=False), encoding="utf-8")
    out = tmp / "livraison"
    r = run(FMT / "preparer_images.py", src, "--brutes", raw, "--sortie", out)
    check("préparation : réussie et paquet complété validé", r.returncode == 0 and "0 erreur(s)" in r.stdout, r.stdout + r.stderr)
    done = json.loads((out / "paquet.json").read_text(encoding="utf-8"))
    a1, a2 = done["assets"]
    f1, f2 = out / a1["file"], out / a2["file"]
    check("nom de fichier : identifiant + version", a1["file"] == "P2-M03-F001_v3.webp" and a2["file"] == "P2-M03-F002_v2.webp", f"{a1['file']} {a2['file']}")
    with Image.open(f1) as im:
        check("redimensionnement : plus grand côté 1600 px, proportions gardées", im.size == (1600, 1000) and (a1["width"], a1["height"]) == im.size, str(im.size))
        check("transparence conservée (WebP)", im.mode in ("RGBA", "LA") and a1["mime"] == "image/webp")
    with Image.open(f2) as im:
        check("image plus petite que la limite : jamais agrandie", im.size == (1200, 900))
        check("métadonnées supprimées (EXIF)", len(im.getexif()) == 0 and "exif" not in im.info)
    check("empreintes et poids renseignés", all(hashlib.sha256((out / a["file"]).read_bytes()).hexdigest() == a["sha256"] and (out / a["file"]).stat().st_size == a["bytes"] for a in (a1, a2)))
    check("format_version 1.1.0", done["format_version"] == "1.1.0")

    # 3. Validateur : fichier altéré, puis fichier absent
    data = bytearray(f1.read_bytes())
    data[-1] ^= 0xFF
    f1.write_bytes(bytes(data))
    r = run(FMT / "valider_paquet.py", out / "paquet.json")
    check("validateur : fichier modifié détecté (empreinte)", r.returncode == 1 and "empreinte" in r.stdout, r.stdout)
    f1.unlink()
    r = run(FMT / "valider_paquet.py", out / "paquet.json")
    check("validateur : fichier absent détecté", r.returncode == 1 and "introuvable" in r.stdout, r.stdout)

    # 4. Image brute manquante : erreur explicite
    (raw / "P2-M03-F002.jpg").unlink()
    pack["assets"][1]["version"] = 3
    src.write_text(json.dumps(pack, ensure_ascii=False), encoding="utf-8")
    r = run(FMT / "preparer_images.py", src, "--brutes", raw, "--sortie", tmp / "autre")
    check("image brute manquante : erreur explicite", r.returncode == 1 and "P2-M03-F002 : image brute introuvable" in r.stdout, r.stdout)

print(f"\n{sum(results)}/{len(results)} vérifications du script de préparation réussies")
sys.exit(0 if all(results) else 1)
