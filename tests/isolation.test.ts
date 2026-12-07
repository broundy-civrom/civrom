// Tests de séparation avec Psycho 304 (ajoutés au lot 1 de Civilisation romaine).
// Vérifient que l'application n'utilise aucun nom de stockage, de cache ou de format de Psycho 304,
// et qu'elle refuse les fichiers produits par Psycho 304.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import demo from "../public/demo/paquet-demo.json";
import { DB_NAME } from "../src/db/idb";
import { validatePack } from "../src/core/pack-validator";
import { isBackup } from "../src/core/backup";
import { parseProgressFile } from "../src/core/sync-logic";

const root = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(join(root, dir))) {
    const rel = join(dir, f);
    if (statSync(join(root, rel)).isDirectory()) out.push(...filesUnder(rel));
    else out.push(rel);
  }
  return out;
}

describe("noms propres à Civilisation romaine", () => {
  test("base locale du navigateur : civrom", () => {
    expect(DB_NAME).toBe("civrom");
  });

  test("caches du service worker : préfixe civrom- uniquement", () => {
    const sw = read("scripts/sw.template.js");
    expect(sw).toContain("const CACHE = `civrom-${VERSION}`;");
    expect(sw).toContain('k.startsWith("civrom-")');
    expect(sw).not.toContain("psycho304");
  });

  test("préférence de thème : civrom-theme", () => {
    expect(read("public/index.html")).toContain('localStorage.getItem("civrom-theme")');
    expect(read("src/ui/store.tsx")).toContain('localStorage.setItem("civrom-theme"');
  });

  test("manifeste PWA : identité distincte", () => {
    const m = JSON.parse(read("public/manifest.webmanifest"));
    expect(m.id).toBe("/civrom/");
    expect(m.name).toBe("Civilisation romaine — LC01OP3T");
    expect(m.short_name).toBe("Civ. romaine");
    expect(m.start_url).toBe("./");
    expect(m.scope).toBe("./");
  });

  test("projet Supabase intégré : adresse et clé publique uniquement", () => {
    const c = JSON.parse(read("public/supabase-config.json"));
    expect(Object.keys(c).sort()).toEqual(["key", "url"]);
    expect(c.url).toBe("https://ajytejvkeskqjteqpmzb.supabase.co");
    expect(c.key.startsWith("sb_publishable_")).toBe(true); // jamais une clé secrète
  });

  test("aucune référence à psycho304 dans le code de l'application", () => {
    const files = [...filesUnder("src"), ...filesUnder("public"), ...filesUnder("scripts"), ...filesUnder("contenu-format")].filter((f) => !/\.png$/.test(f));
    const hits = files.filter((f) => /psycho ?304/i.test(read(f)));
    expect(hits).toEqual([]);
  });
});

describe("fichiers de Psycho 304 refusés", () => {
  test("paquet de contenus psycho304-content refusé", () => {
    const p = clone(demo) as any;
    expect(validatePack(p).ok).toBe(true);
    p.format = "psycho304-content";
    const r = validatePack(p);
    expect(r.ok).toBe(false);
    expect(r.issues[0].message).toContain("n'est pas un paquet Civilisation romaine");
  });

  test("sauvegarde psycho304-backup refusée", () => {
    const b = { format: "psycho304-backup", backup_version: 1, attempts: [], content: {} };
    expect(isBackup(b)).toBe(false);
    expect(isBackup({ ...b, format: "civrom-backup" })).toBe(true);
  });

  test("fichier de progression psycho304-progress refusé", () => {
    const f = { format: "psycho304-progress", version: 1, attempts: [], sessions: [], settings: [] };
    expect(parseProgressFile(JSON.stringify(f))).toBeNull();
    expect(parseProgressFile(JSON.stringify({ ...f, format: "civrom-progress" }))).not.toBeNull();
  });
});
