// Illustrations (lot 4) : format 1.1.0, import, remplacement, fichiers, nettoyage, client de stockage Supabase.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import structure from "../public/content/00-structure.json";
import v1 from "./fixtures/illustre/v1/test-illustre_v1.json";
import v2 from "./fixtures/illustre/v2/test-illustre_v2.json";
import exemple from "../contenu-format/exemple-illustre/exemple-paquet-illustre.json";
import { validatePack } from "../src/core/pack-validator";
import { applyPlan, planImport } from "../src/core/importer";
import { emptyContent, type ContentState } from "../src/core/types";
import {
  assetsNeedingFiles, assetsToDownload, detectMime, fromBase64, localGarbage, matchFiles, referencedShas,
  remoteGarbage, remotePath, sha256Hex, shaFromRemoteName, shasToUpload, toBase64,
} from "../src/core/assets";
import { Supabase } from "../src/sync/supabase";
import { createFakeSupabase } from "./fake-supabase.mjs";

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const fx = (p: string) => join(import.meta.dir, "fixtures/illustre", p);
const file = (dir: string, name: string) => ({ name, data: new Uint8Array(readFileSync(fx(`${dir}/${name}`))).buffer });

function install(state: ContentState, pack: any): ContentState {
  const r = validatePack(clone(pack), state);
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return applyPlan(state, planImport(state, r.pack!));
}
const base = () => install(emptyContent(), structure);

describe("format 1.1.0", () => {
  test("paquet illustré valide", () => {
    const r = validatePack(clone(v1), base());
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.ok).toBe(true);
  });

  test("les paquets 1.0.0 restent acceptés", () => {
    const p = clone(v1) as any;
    p.format_version = "1.0.0";
    delete p.assets;
    for (const q of p.questions) delete q.figure;
    p.questions[0].category = "knowledge";
    p.courses[0].sections.forEach((s: any) => (s.blocks = s.blocks.filter((b: any) => b.type !== "figure")));
    p.courses[0].sections[1].blocks = [{ type: "text", text: "Texte." }];
    expect(validatePack(p, base()).ok).toBe(true);
  });

  test("illustrations dans un paquet 1.0.0 : refusé", () => {
    const p = clone(v1) as any;
    p.format_version = "1.0.0";
    const r = validatePack(p, base());
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.message.includes("exigent format_version 1.1.0"))).toBe(true);
  });

  test("référence à une illustration inconnue : refusé", () => {
    const p = clone(v1) as any;
    p.questions[1].figure.asset_id = "P2-M09-F099";
    const r = validatePack(p, base());
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.message.includes("illustration P2-M09-F099 inconnue"))).toBe(true);
  });

  test("étude de document : un texte, une image, ou les deux ; jamais aucun", () => {
    const p = clone(v1) as any;
    expect(p.questions[0].category).toBe("clinical_vignette");
    expect(validatePack(clone(p), base()).ok).toBe(true); // image seule
    p.questions[0].vignette = "Texte du document.";
    expect(validatePack(clone(p), base()).ok).toBe(true); // texte + image
    delete p.questions[0].figure;
    expect(validatePack(clone(p), base()).ok).toBe(true); // texte seul
    delete p.questions[0].vignette;
    expect(validatePack(clone(p), base()).ok).toBe(false); // ni l'un ni l'autre
  });

  test("identifiant d'illustration incohérent avec son module : refusé", () => {
    const p = clone(v1) as any;
    p.assets[0].module_id = "P2-M03";
    expect(validatePack(p, base()).ok).toBe(false);
  });

  test("champs obligatoires et limites du schéma (texte de remplacement, poids)", () => {
    const p = clone(v1) as any;
    delete p.assets[0].alt;
    expect(validatePack(clone(p), base()).ok).toBe(false);
    const q = clone(v1) as any;
    q.assets[0].bytes = 2_000_000;
    expect(validatePack(q, base()).ok).toBe(false);
  });
});

describe("remplacement d'une illustration", () => {
  test("version 2 : image remplacée, ancienne archivée, questions qui l'affichent à revérifier", () => {
    const s1 = install(base(), v1);
    const oldSha = s1.assets.get("P2-M09-F001")!.sha256;
    const r = validatePack(clone(v2), s1);
    expect(r.ok).toBe(true);
    const plan = planImport(s1, r.pack!);
    expect(plan.counts.assets.updated).toBe(1);
    expect(plan.history.map((h) => `${h.collection}:${h.id}@${h.version}`)).toEqual(["assets:P2-M09-F001@1"]);
    const s2 = applyPlan(s1, plan);
    expect(s2.assets.get("P2-M09-F001")!.sha256).not.toBe(oldSha);
    expect(s2.assets.get("P2-M09-F001")!.version).toBe(2);
    expect(s2.questions.get("P2-M09-Q001")!._needs_recheck).toBe(true); // affiche F001
    expect(s2.questions.get("P2-M09-Q002")!._needs_recheck).toBeUndefined(); // affiche F002, inchangée
    expect(plan.warnings.some((w) => w.includes("P2-M09-Q001") && w.includes("revérifier"))).toBe(true);
    // l'ancien fichier n'est plus utilisé : il sera supprimé de l'appareil
    expect(localGarbage([{ sha256: oldSha }], referencedShas(s2))).toEqual([oldSha]);
  });

  test("même version avec un autre fichier : ignoré (il faut incrémenter la version)", () => {
    const s1 = install(base(), v1);
    const p = clone(v1) as any;
    p.pack.version = 2;
    p.assets[0].sha256 = "f".repeat(64);
    const plan = planImport(s1, validatePack(p, s1).pack!);
    expect(plan.counts.assets.skipped).toBe(1);
    expect(plan.warnings.some((w) => w.includes("sans changement de version"))).toBe(true);
  });

  test("ancienne version réimportée après la nouvelle : ignorée, rien n'est cassé", () => {
    const s2 = install(install(base(), v1), v2);
    const old = clone(v1) as any;
    old.pack.version = 1;
    const plan = planImport(s2, validatePack(old, s2).pack!);
    expect(plan.counts.assets.added + plan.counts.assets.updated).toBe(0);
    expect(applyPlan(s2, plan).assets.get("P2-M09-F001")!.version).toBe(2);
  });
});

describe("fichiers des illustrations", () => {
  test("format réel détecté d'après le contenu", () => {
    expect(detectMime(file("v1", "P2-M09-F001_v1.webp").data)).toBe("image/webp");
    expect(detectMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectMime(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });

  test("fichiers corrects acceptés, empreintes vérifiées", async () => {
    const assets = (v1 as any).assets;
    const { blobs, errors } = await matchFiles(assets, [file("v1", "P2-M09-F001_v1.webp"), file("v1", "P2-M09-F002_v1.webp")]);
    expect(errors).toEqual([]);
    expect(blobs.map((b) => b.sha256).sort()).toEqual(assets.map((a: any) => a.sha256).sort());
  });

  test("fichier manquant, altéré ou d'un autre format : refusé", async () => {
    const [a1, a2] = (v1 as any).assets;
    expect((await matchFiles([a1], [])).errors[0]).toContain("manquant");
    const wrong = file("v1", "P2-M09-F002_v1.webp");
    wrong.name = a1.file; // bon nom, mauvais contenu
    expect((await matchFiles([a1], [wrong])).errors.join(" ")).toContain("empreinte");
    const svg = { name: a2.file, data: new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>").buffer as ArrayBuffer };
    expect((await matchFiles([a2], [svg])).errors[0]).toContain("n'est pas une image");
  });

  test("fichier déjà présent sur l'appareil : inutile de le fournir à nouveau", () => {
    const assets = (v1 as any).assets;
    expect(assetsNeedingFiles(assets, new Set([assets[0].sha256])).map((a: any) => a.id)).toEqual(["P2-M09-F002"]);
  });

  test("empreinte SHA-256 conforme", async () => {
    const f = file("v1", "P2-M09-F001_v1.webp");
    expect(await sha256Hex(f.data)).toBe((v1 as any).assets[0].sha256);
  });

  test("sauvegarde : encodage base64 sans perte", () => {
    const f = file("v1", "P2-M09-F002_v1.webp");
    expect(new Uint8Array(fromBase64(toBase64(f.data)))).toEqual(new Uint8Array(f.data));
  });
});

describe("synchronisation et nettoyage", () => {
  const s = () => install(install(base(), v1), v2);

  test("envoi : seulement les fichiers utilisés, présents et pas encore déposés", () => {
    const ref = referencedShas(s());
    const [a, b] = [...ref];
    expect(shasToUpload(ref, new Set([a, b, "x"]), new Set([a]))).toEqual([b]);
  });

  test("réception : seule la version en vigueur est téléchargée", () => {
    const st = s();
    const ids = assetsToDownload(st, new Set()).map((a) => `${a.id}@${a.version}`).sort();
    expect(ids).toEqual(["P2-M09-F001@2", "P2-M09-F002@1"]);
  });

  test("Supabase : un fichier remplacé n'est supprimé qu'après 7 jours", () => {
    const st = s();
    const ref = referencedShas(st);
    const oldSha = (v1 as any).assets[0].sha256;
    const now = Date.parse("2026-12-20T12:00:00Z");
    const objs = [
      { name: `u/${oldSha}.webp`, created_at: "2026-12-07T12:00:00Z" }, // remplacé, ancien
      { name: `u/${[...ref][0]}.webp`, created_at: "2026-12-07T12:00:00Z" }, // utilisé
      { name: `u/${"e".repeat(64)}.webp`, created_at: "2026-12-19T12:00:00Z" }, // inutilisé mais récent
    ];
    expect(remoteGarbage(objs, ref, now)).toEqual([`u/${oldSha}.webp`]);
  });

  test("chemins : un dossier par compte, un fichier par empreinte", () => {
    const p = remotePath("uid-1", "a".repeat(64), "image/webp");
    expect(p).toBe(`uid-1/${"a".repeat(64)}.webp`);
    expect(shaFromRemoteName(p)).toBe("a".repeat(64));
  });
});

describe("client de stockage Supabase (faux serveur)", () => {
  const setup = async () => {
    const fake = createFakeSupabase();
    const sb = new Supabase({ url: "https://projet-test.supabase.co", key: fake.key }, fake.fetchImpl as any);
    const s = await sb.signIn("moi@exemple.fr", "motdepasse-test");
    return { fake, sb, token: s.access_token, uid: s.user.id };
  };
  const img = file("v1", "P2-M09-F001_v1.webp");

  test("dépôt, doublon, téléchargement, liste, suppression", async () => {
    const { sb, token, uid } = await setup();
    const path = `${uid}/${"a".repeat(64)}.webp`;
    expect(await sb.uploadObject(token, "civrom-images", path, img.data, "image/webp")).toBe("created");
    expect(await sb.uploadObject(token, "civrom-images", path, img.data, "image/webp")).toBe("exists");
    expect(new Uint8Array((await sb.downloadObject(token, "civrom-images", path))!)).toEqual(new Uint8Array(img.data));
    expect(await sb.downloadObject(token, "civrom-images", `${uid}/${"b".repeat(64)}.webp`)).toBeNull();
    const list = await sb.listObjects(token, "civrom-images", uid);
    expect(list.map((o) => o.name)).toEqual([path]);
    expect(list[0].created_at).toBeTruthy();
    await sb.removeObjects(token, "civrom-images", [path]);
    expect(await sb.listObjects(token, "civrom-images", uid)).toEqual([]);
  });

  test("dossier d'un autre compte : refusé", async () => {
    const { sb, token } = await setup();
    await expect(sb.uploadObject(token, "civrom-images", `autre/${"a".repeat(64)}.webp`, img.data, "image/webp")).rejects.toThrow();
  });

  test("espace absent : message demandant d'exécuter storage.sql", async () => {
    const { fake, sb, token, uid } = await setup();
    fake.state.noBucket = true;
    await expect(sb.uploadObject(token, "civrom-images", `${uid}/x.webp`, img.data, "image/webp")).rejects.toThrow(/storage\.sql/);
  });

  test("jeton expiré : session expirée (401)", async () => {
    const { fake, sb, uid } = await setup();
    fake.state.accessTtl = -10;
    const s = await sb.signIn("moi@exemple.fr", "motdepasse-test");
    await expect(sb.downloadObject(s.access_token, "civrom-images", `${uid}/x.webp`)).rejects.toMatchObject({ status: 401 });
  });
});

describe("exemple illustré fourni à ChatGPT", () => {
  test("valide pour l'application une fois marqué comme contenu, fichiers conformes", async () => {
    const p = clone(exemple) as any;
    delete p.$schema;
    expect(validatePack(clone(p)).ok).toBe(false); // kind example refusé tel quel
    p.pack.kind = "content";
    const r = validatePack(p);
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    const dir = join(import.meta.dir, "../contenu-format/exemple-illustre");
    const files = p.assets.map((a: any) => ({ name: a.file, data: new Uint8Array(readFileSync(join(dir, a.file))).buffer }));
    expect((await matchFiles(p.assets, files)).errors).toEqual([]);
  });

  test("montre une image dans une question, dans un cours, et une illustration corrigée", () => {
    const p = exemple as any;
    expect(p.questions.some((q: any) => q.figure && !q.vignette && q.category === "clinical_vignette")).toBe(true);
    expect(p.questions.some((q: any) => q.figure && q.vignette)).toBe(true);
    expect(p.courses[0].sections.some((s: any) => s.blocks.some((b: any) => b.type === "figure"))).toBe(true);
    expect(p.assets.some((a: any) => a.version > 1 && a.revision_note)).toBe(true);
  });
});
