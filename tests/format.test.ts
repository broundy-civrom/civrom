// Fichiers du format fournis à ChatGPT (lot 3) : ils doivent rester conformes à ce que l'application accepte.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import exemple from "../contenu-format/exemple-paquet.json";
import structure from "../public/content/00-structure.json";
import { validatePack } from "../src/core/pack-validator";

const root = join(import.meta.dir, "..");
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe("format des contenus Civilisation romaine", () => {
  test("l'exemple est refusé tel quel (kind = example)", () => {
    const r = validatePack(clone(exemple) as any);
    expect(r.ok).toBe(false);
  });

  test("l'exemple est valide pour l'application une fois marqué comme contenu", () => {
    const p = clone(exemple) as any;
    delete p.$schema;
    p.pack.kind = "content";
    const r = validatePack(p);
    expect(r.issues.filter((i: any) => i.level === "error")).toEqual([]);
    expect(r.ok).toBe(true);
  });

  test("l'exemple illustre tous les types de questions, de catégories et de blocs", () => {
    const qs = (exemple as any).questions;
    expect(new Set(qs.map((q: any) => q.type))).toEqual(new Set(["single_choice", "multiple_choice", "true_false"]));
    expect(new Set(qs.map((q: any) => q.category))).toEqual(
      new Set(["knowledge", "definition", "distinction", "author_date", "application", "clinical_vignette"]),
    );
    const blocks = (exemple as any).courses.flatMap((c: any) => c.sections.flatMap((s: any) => s.blocks.map((b: any) => b.type + (b.kind ? ":" + b.kind : ""))));
    expect(new Set(blocks)).toEqual(new Set(["text", "key_point", "definition", "table", "diagram:flow", "diagram:tree", "author", "example", "pitfall"]));
  });

  test("les parties de l'exemple sont celles de l'application", () => {
    const parts = new Map((structure as any).parts.map((p: any) => [p.id, p.title]));
    for (const p of (exemple as any).parts) expect(parts.get(p.id)).toBe(p.title);
  });

  test("la structure intégrée est valide", () => {
    expect(validatePack(clone(structure) as any).ok).toBe(true);
  });

  test("la documentation décrit le format civrom-content et le cours LC01OP3T", () => {
    const doc = readFileSync(join(root, "contenu-format/FORMAT_CONTENUS.md"), "utf8");
    expect(doc).toContain('"format": "civrom-content"');
    expect(doc).toContain("LC01OP3T");
    expect(doc).not.toMatch(/psycho ?304-content"|Psycho 304/);
  });
});
