// Illustrations (format 1.1.0) : règles pures, sans accès à la base ni au réseau.
//
// Principe : le fichier d'une illustration est identifié par son empreinte SHA-256.
//  - Une illustration garde son identifiant (P2-M03-F001) ; la corriger = nouvelle version
//    avec un nouveau fichier, donc une nouvelle empreinte.
//  - Les questions et les cours pointent vers l'identifiant : ils affichent toujours la version
//    en vigueur, sans avoir à être modifiés.
//  - Un fichier n'est conservé (sur l'appareil comme dans Supabase) que tant qu'une version
//    en vigueur l'utilise : les fichiers remplacés sont supprimés, rien ne s'accumule.
//  - Dans Supabase, un fichier remplacé n'est supprimé qu'après un délai de grâce, pour qu'un
//    autre appareil en cours de synchronisation ne soit jamais pris de court.

import type { Asset, ContentState, ImageMime } from "./types";

export const MAX_ASSET_BYTES = 1_500_000;
export const IMAGE_MIMES: ImageMime[] = ["image/webp", "image/jpeg", "image/png"];
export const BUCKET = "civrom-images";
export const REMOTE_GRACE_DAYS = 7;

/** Fichier image enregistré sur l'appareil (magasin « blobs », clé = empreinte). */
export interface BlobRow {
  sha256: string;
  mime: ImageMime;
  bytes: number;
  data: ArrayBuffer;
  added_at: string;
}

export interface IncomingFile { name: string; data: ArrayBuffer }

const EXT: Record<ImageMime, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };

/** Format réel d'un fichier, d'après ses premiers octets (indépendamment de son nom). */
export function detectMime(data: ArrayBuffer | Uint8Array): ImageMime | null {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "image/png";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const buf = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data);
  const digest = await crypto.subtle.digest("SHA-256", buf as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export const isImageName = (name: string) => /\.(webp|jpe?g|png)$/i.test(name);

/** Empreintes des fichiers utilisés par les illustrations en vigueur. */
export function referencedShas(content: ContentState): Set<string> {
  return new Set([...content.assets.values()].map((a) => a.sha256));
}

/** Illustrations d'un import dont le fichier doit être fourni (absent de l'appareil). */
export function assetsNeedingFiles(written: Asset[], have: Set<string>): Asset[] {
  const seen = new Set<string>();
  return written.filter((a) => {
    if (have.has(a.sha256) || seen.has(a.sha256)) return false;
    seen.add(a.sha256);
    return true;
  });
}

/**
 * Associe les fichiers déposés aux illustrations qui en ont besoin et les contrôle :
 * présence, format réel, taille, empreinte. Le paquet est refusé à la moindre erreur.
 */
export async function matchFiles(needed: Asset[], files: IncomingFile[], now = new Date().toISOString()): Promise<{ blobs: BlobRow[]; errors: string[] }> {
  const byName = new Map(files.map((f) => [f.name, f]));
  const blobs: BlobRow[] = [];
  const errors: string[] = [];
  for (const a of needed) {
    const f = byName.get(a.file);
    if (!f) {
      errors.push(`${a.id} : fichier « ${a.file} » manquant (le déposer avec le paquet)`);
      continue;
    }
    const mime = detectMime(f.data);
    if (!mime) {
      errors.push(`${a.id} : « ${a.file} » n'est pas une image WebP, JPEG ou PNG`);
      continue;
    }
    if (mime !== a.mime) errors.push(`${a.id} : « ${a.file} » est au format ${mime}, le paquet annonce ${a.mime}`);
    if (f.data.byteLength > MAX_ASSET_BYTES) errors.push(`${a.id} : « ${a.file} » dépasse 1,5 Mo (${f.data.byteLength} octets)`);
    if (f.data.byteLength !== a.bytes) errors.push(`${a.id} : « ${a.file} » fait ${f.data.byteLength} octets, le paquet annonce ${a.bytes}`);
    const sha = await sha256Hex(f.data);
    if (sha !== a.sha256) {
      errors.push(`${a.id} : « ${a.file} » ne correspond pas à l'empreinte du paquet (fichier modifié ou mauvais fichier)`);
      continue;
    }
    if (mime === a.mime && f.data.byteLength === a.bytes && f.data.byteLength <= MAX_ASSET_BYTES)
      blobs.push({ sha256: sha, mime, bytes: f.data.byteLength, data: f.data, added_at: now });
  }
  return { blobs, errors };
}

// ——— Synchronisation et nettoyage ———

/** Chemin dans l'espace de stockage : un dossier par compte, un fichier par empreinte. */
export const remotePath = (uid: string, sha: string, mime: ImageMime) => `${uid}/${sha}.${EXT[mime]}`;
export const shaFromRemoteName = (name: string) => name.split("/").pop()!.split(".")[0];

/** Fichiers à envoyer : utilisés, présents sur l'appareil, pas encore connus dans l'espace de stockage du compte. */
export function shasToUpload(referenced: Set<string>, have: Set<string>, remote: Set<string>): string[] {
  return [...referenced].filter((s) => have.has(s) && !remote.has(s)).sort();
}

/** Illustrations en vigueur dont le fichier manque sur l'appareil (à télécharger). */
export function assetsToDownload(content: ContentState, have: Set<string>): Asset[] {
  const seen = new Set<string>();
  return [...content.assets.values()].filter((a) => {
    if (have.has(a.sha256) || seen.has(a.sha256)) return false;
    seen.add(a.sha256);
    return true;
  });
}

/** Fichiers de l'appareil qu'aucune illustration en vigueur n'utilise plus. */
export function localGarbage(rows: { sha256: string }[], referenced: Set<string>): string[] {
  return rows.filter((r) => !referenced.has(r.sha256)).map((r) => r.sha256);
}

/**
 * Fichiers à supprimer de Supabase : plus utilisés par aucune illustration en vigueur
 * ET déposés depuis plus de `graceDays` jours.
 */
export function remoteGarbage(objects: { name: string; created_at?: string | null }[], referenced: Set<string>, now = Date.now(), graceDays = REMOTE_GRACE_DAYS): string[] {
  const limit = now - graceDays * 86_400_000;
  return objects
    .filter((o) => !referenced.has(shaFromRemoteName(o.name)))
    .filter((o) => o.created_at && new Date(o.created_at).getTime() < limit)
    .map((o) => o.name);
}

// ——— Sauvegarde ———

export function toBase64(data: ArrayBuffer): string {
  const b = new Uint8Array(data);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromBase64(s: string): ArrayBuffer {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
