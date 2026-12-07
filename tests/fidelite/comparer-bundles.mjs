// Preuve de fidélité à Psycho 304.
// Compare le code compilé (app.js) de Civilisation romaine à celui de Psycho 304 :
//  1. tous les textes (chaînes de caractères) et tous les noms sont masqués dans les deux fichiers ;
//  2. le « squelette » restant (tout le code : logique, algorithmes, interface) doit être identique octet par octet ;
//     les noms de propriétés doivent être identiques, et les noms de variables raccourcis par la compression
//     (qui dépendent de la fréquence des lettres dans tout le fichier, textes compris) doivent se correspondre
//     un à un de façon cohérente : c'est alors exactement le même programme ;
//  3. les textes qui diffèrent sont listés et doivent correspondre exactement à la liste attendue
//     (tests/fidelite/differences-attendues.json). Tout écart, dans un sens ou dans l'autre, fait échouer le test.
// Usage : node tests/fidelite/comparer-bundles.mjs <app.js de Psycho 304> <app.js de Civilisation romaine>
//         ÉCRIRE_ATTENDU=1 … pour régénérer la liste attendue (à relire avant de la valider).
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");

const [psyPath, civPath] = process.argv.slice(2);
if (!psyPath || !civPath) { console.error("usage : comparer-bundles.mjs <psycho app.js> <civrom app.js>"); process.exit(2); }
const EXPECTED = new URL("./differences-attendues.json", import.meta.url).pathname;

const LITERALS = new Set([
  ts.SyntaxKind.StringLiteral,
  ts.SyntaxKind.NoSubstitutionTemplateLiteral,
  ts.SyntaxKind.TemplateHead,
  ts.SyntaxKind.TemplateMiddle,
  ts.SyntaxKind.TemplateTail,
]);

function split(path) {
  const text = readFileSync(path, "utf8");
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const spans = [];
  const isPropertyName = (n) => {
    const p = n.parent;
    if (!p) return false;
    if (ts.isPropertyAccessExpression(p) && p.name === n) return true;
    if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === n) return true;
    return false;
  };
  const visit = (n) => {
    if (LITERALS.has(n.kind)) spans.push([n.getStart(sf), n.end, "t"]);
    else if (n.kind === ts.SyntaxKind.Identifier || n.kind === ts.SyntaxKind.PrivateIdentifier) spans.push([n.getStart(sf), n.end, isPropertyName(n) ? "p" : "v"]);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  spans.sort((a, b) => a[0] - b[0]);
  let skeleton = "";
  let pos = 0;
  const literals = [];
  const names = [];
  for (const [s, e, k] of spans) {
    skeleton += text.slice(pos, s) + (k === "t" ? "\u0000" : "\u0001");
    if (k === "t") literals.push(text.slice(s, e));
    else names.push([k, text.slice(s, e)]);
    pos = e;
  }
  skeleton += text.slice(pos);
  return { skeleton, literals, names, size: text.length };
}

const psy = split(psyPath);
const civ = split(civPath);
const lines = [];
const out = (s = "") => { console.log(s); lines.push(s); };

out("## Fidélité à Psycho 304");
out("");
out(`- Psycho 304 : ${psy.size} octets, ${psy.literals.length} textes`);
out(`- Civilisation romaine : ${civ.size} octets, ${civ.literals.length} textes`);

let ok = true;
// Correspondance des noms : propriétés identiques, variables en correspondance un à un.
const propDiffs = [];
function namesMatch() {
  if (psy.names.length !== civ.names.length) return { ok: false, why: "nombre de noms différent" };
  const fwd = new Map(), back = new Map();
  let renamed = 0;
  for (let i = 0; i < psy.names.length; i++) {
    const [ka, a] = psy.names[i], [kb, b] = civ.names[i];
    if (ka !== kb) return { ok: false, why: `nature différente pour ${a} / ${b}` };
    if (ka === "p") { if (a !== b) propDiffs.push({ psycho304: a, civrom: b, nature: "propriété" }); continue; }
    if (fwd.has(a) && fwd.get(a) !== b) return { ok: false, why: `${a} correspond à la fois à ${fwd.get(a)} et à ${b}` };
    if (back.has(b) && back.get(b) !== a) return { ok: false, why: `${b} correspond à la fois à ${back.get(b)} et à ${a}` };
    if (!fwd.has(a)) { fwd.set(a, b); back.set(b, a); if (a !== b) renamed++; }
  }
  return { ok: true, renamed, total: fwd.size };
}
const nm = namesMatch();

if (psy.skeleton !== civ.skeleton || psy.literals.length !== civ.literals.length || !nm.ok) {
  ok = false;
  if (!nm.ok) out(`- ✗ Noms incohérents : ${nm.why}`);
}
if (psy.skeleton !== civ.skeleton) {
  ok = false;
  let i = 0;
  while (i < Math.min(psy.skeleton.length, civ.skeleton.length) && psy.skeleton[i] === civ.skeleton[i]) i++;
  out(`- ✗ CODE DIFFÉRENT (hors textes) à partir du caractère ${i} du squelette :`);
  out("  Psycho 304 : `" + psy.skeleton.slice(Math.max(0, i - 80), i + 120).replaceAll("\u0000", "«texte»") + "`");
  out("  Civilisation romaine : `" + civ.skeleton.slice(Math.max(0, i - 80), i + 120).replaceAll("\u0000", "«texte»") + "`");
}
if (ok) {
  out("- ✓ Code identique octet par octet une fois les textes et les noms masqués (logique, algorithmes et interface inchangés)");
  out(`- ✓ ${nm.total} noms de variables en correspondance un à un (${nm.renamed} raccourcis différemment par la compression)`);
}

const diffs = [];
if (ok) {
  for (let i = 0; i < psy.literals.length; i++) {
    if (psy.literals[i] !== civ.literals[i]) diffs.push({ psycho304: psy.literals[i], civrom: civ.literals[i] });
  }
  // Noms de propriétés modifiés (dédoublonnés) : doivent eux aussi figurer dans la liste attendue
  const seen = new Set();
  for (const d of propDiffs) { const k = d.psycho304 + "→" + d.civrom; if (!seen.has(k)) { seen.add(k); diffs.push(d); } }
  out(`- Textes et noms de propriétés différents : ${diffs.length} (sur ${psy.literals.length} textes)`);
  out("");
  out("| Psycho 304 | Civilisation romaine |");
  out("|---|---|");
  const cell = (s) => (s.length > 140 ? s.slice(0, 137) + "…" : s).replaceAll("|", "\\|").replaceAll("\n", " ");
  for (const d of diffs) out(`| \`${cell(d.psycho304)}\` | \`${cell(d.civrom)}\` |`);
  out("");

  if (process.env.ÉCRIRE_ATTENDU || process.env.ECRIRE_ATTENDU) {
    writeFileSync(EXPECTED, JSON.stringify(diffs, null, 2) + "\n");
    out(`Liste attendue écrite dans ${EXPECTED} — à relire.`);
  } else {
    const expected = JSON.parse(readFileSync(EXPECTED, "utf8"));
    const key = (d) => JSON.stringify([d.psycho304, d.civrom, d.nature ?? "texte"]);
    const exp = new Set(expected.map(key));
    const got = new Set(diffs.map(key));
    const unexpected = diffs.filter((d) => !exp.has(key(d)));
    const missing = expected.filter((d) => !got.has(key(d)));
    if (unexpected.length || missing.length || expected.length !== diffs.length) {
      ok = false;
      out("- ✗ Les textes modifiés ne correspondent pas à la liste attendue :");
      for (const d of unexpected) out(`  - inattendu : \`${d.psycho304.slice(0, 120)}\` → \`${d.civrom.slice(0, 120)}\``);
      for (const d of missing) out(`  - manquant : \`${d.psycho304.slice(0, 120)}\` → \`${d.civrom.slice(0, 120)}\``);
    } else {
      out("- ✓ Textes modifiés conformes à la liste attendue (aucun autre changement)");
    }
  }
}

if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
process.exit(ok ? 0 : 1);
