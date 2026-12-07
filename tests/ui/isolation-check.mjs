// Test de séparation avec Psycho 304, dans le pire des cas : les deux applications servies
// sur le MÊME site (même origine), ouvertes dans le même navigateur.
// Vérifie que tout ce qui est fait dans Civilisation romaine (installation du service worker,
// import, réglages, refus des fichiers de Psycho 304, effacement complet) laisse Psycho 304 intacte :
// données identiques, caches présents, préférence de thème inchangée, fonctionnement hors ligne.
// Usage : PSYCHO_DIST=<dossier du site publié de Psycho 304> node tests/ui/isolation-check.mjs  (après « bun run build »)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, normalize, extname } from "node:path";
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(execSync("npm root -g").toString().trim() + "/playwright")); }

const PSYCHO_DIST = process.env.PSYCHO_DIST;
if (!PSYCHO_DIST) { console.error("PSYCHO_DIST requis (dossier du site publié de Psycho 304)"); process.exit(2); }
const CIV_DIST = process.env.CIV_DIST ?? new URL("../../dist/", import.meta.url).pathname;
const results = [];
const check = (n, c, d = "") => { results.push({ n, ok: !!c }); console.log(`${c ? "✓" : "✗"} ${n}${d ? ` — ${d}` : ""}`); };

// ——— Serveur : /psycho304/ → site de Psycho 304, /civrom/ → site de Civilisation romaine ———
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml", ".md": "text/markdown; charset=utf-8", ".py": "text/plain; charset=utf-8" };
const roots = { psycho304: PSYCHO_DIST, civrom: CIV_DIST };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const [, app, ...rest] = decodeURIComponent(url.pathname).split("/");
  const base = roots[app];
  if (!base) { res.writeHead(404); return res.end(); }
  let rel = normalize(rest.join("/")).replace(/^(\.\.[/\\])+/, "");
  if (!rel || rel.endsWith("/")) rel += "index.html";
  let file = join(base, rel);
  try { if (!(await stat(file)).isFile()) throw 0; } catch { file = join(base, "index.html"); }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(await readFile(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGIN = `http://localhost:${server.address().port}/`;
const P = ORIGIN + "psycho304/";
const C = ORIGIN + "civrom/";

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
const errs = [];

async function open(url) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(`${url}: ${e.message}`));
  await page.goto(url);
  await page.waitForSelector("h1");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForSelector("h1");
  return page;
}
async function importDemo(page, url) {
  await page.goto(url + "#/contenus");
  await page.getByRole("button", { name: "Charger les données de démonstration" }).click();
  await page.waitForSelector("text=valide");
  await page.getByRole("button", { name: /Importer 1 fichier/ }).click();
  await page.waitForSelector("text=paquet(s) importé(s)");
}
async function setTheme(page, url, label) {
  await page.goto(url + "#/contenus");
  await page.getByRole("radio", { name: label, exact: true }).click();
  await page.waitForTimeout(300);
}
async function refuses(page, url, file) {
  await page.goto(url + "#/contenus");
  await page.setInputFiles("input[type=file]", file);
  await page.waitForSelector(".notice-ko");
  const ok = await page.getByText("refusé").first().isVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  return ok;
}
// Photographie complète de Psycho 304 : toutes les données de sa base, ses caches, son thème.
// Lue depuis la page de Psycho 304 (la base existe déjà, elle n'est jamais créée ici).
const snapshot = (page) => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const q = indexedDB.open("psycho304"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const stores = {};
  for (const name of [...db.objectStoreNames].sort()) {
    stores[name] = await new Promise((res) => { const q = db.transaction(name).objectStore(name).getAll(); q.onsuccess = () => res(q.result); });
  }
  db.close();
  const cacheNames = (await caches.keys()).filter((k) => k.startsWith("psycho304-")).sort();
  const cached = {};
  for (const k of cacheNames) cached[k] = (await (await caches.open(k)).keys()).map((r) => r.url).sort();
  return { data: JSON.stringify(stores), counts: Object.fromEntries(Object.entries(stores).map(([k, v]) => [k, v.length])), caches: cached, theme: localStorage.getItem("psycho304-theme") };
});

// ——— 1. Psycho 304 : installation, import de la démo, thème clair ———
const psy = await open(P);
await importDemo(psy, P);
await setTheme(psy, P, "Clair");
await psy.goto(P + "#/");
await psy.waitForSelector(".kpi");
const before = await snapshot(psy);
check("Psycho 304 préparée (démo importée, thème clair, service worker actif)",
  before.counts.questions > 0 && before.theme === "light" && Object.keys(before.caches).length === 1,
  JSON.stringify(before.counts));

// ——— 2. Civilisation romaine sur le même site ———
const civ = await open(C);
check("Civilisation romaine : service worker actif sur le même site", await civ.evaluate(() => !!navigator.serviceWorker.controller));
const civCaches = await civ.evaluate(async () => (await caches.keys()).sort());
check("caches séparés : civrom-… et psycho304-… coexistent",
  civCaches.some((k) => k.startsWith("civrom-")) && civCaches.some((k) => k.startsWith("psycho304-")), civCaches.join(", "));
await importDemo(civ, C);
await setTheme(civ, C, "Clair");
await setTheme(civ, C, "Sombre");
check("Civilisation romaine refuse un paquet de Psycho 304", await refuses(civ, C, join(PSYCHO_DIST, "demo/paquet-demo.json")));
const dbs = await civ.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort());
check("deux bases locales distinctes : civrom et psycho304", dbs.includes("civrom") && dbs.includes("psycho304"), dbs.join(", "));
check("thème de Civilisation romaine enregistré sous civrom-theme", (await civ.evaluate(() => localStorage.getItem("civrom-theme"))) === "dark");

// Effacement complet de Civilisation romaine
await civ.goto(C + "#/contenus");
await civ.getByRole("button", { name: "Réinitialiser l'application…" }).click();
await civ.fill("#conf", "EFFACER");
await Promise.all([civ.waitForEvent("load"), civ.getByRole("button", { name: "Effacer", exact: true }).click()]);
await civ.waitForSelector("h1");
const civAfter = await civ.evaluate(async () => {
  const db = await new Promise((res) => { const q = indexedDB.open("civrom"); q.onsuccess = () => res(q.result); });
  const n = await new Promise((res) => { const q = db.transaction("questions").objectStore("questions").count(); q.onsuccess = () => res(q.result); });
  db.close();
  return n;
});
check("Civilisation romaine effacée (plus aucune question de démonstration)", civAfter === 0, `${civAfter} question(s)`);

// ——— 3. Psycho 304 : rien n'a changé ———
await psy.reload();
await psy.waitForSelector(".kpi");
const after = await snapshot(psy);
check("Psycho 304 : données strictement identiques (toutes les tables)", after.data === before.data, JSON.stringify(after.counts));
check("Psycho 304 : caches intacts", JSON.stringify(after.caches) === JSON.stringify(before.caches));
check("Psycho 304 : préférence de thème inchangée", after.theme === "light");
check("Psycho 304 : contenus toujours affichés", (await psy.locator("text=[DÉMO] Démonstration technique").count()) > 0);
check("Psycho 304 refuse un paquet de Civilisation romaine", await refuses(psy, P, join(CIV_DIST, "demo/paquet-demo.json")));
check("Psycho 304 : données toujours identiques après ce refus", (await snapshot(psy)).data === before.data);

// ——— 4. Hors ligne : Psycho 304 démarre toujours depuis son cache ———
await ctx.setOffline(true);
await psy.goto(P);
await psy.reload();
await psy.waitForSelector(".kpi", { timeout: 15000 });
check("Psycho 304 démarre hors ligne après tout cela", (await psy.locator("text=[DÉMO] Démonstration technique").count()) > 0);
await ctx.setOffline(false);

check("aucune erreur JavaScript", errs.length === 0, errs.join(" | "));
await browser.close();
server.close();
const ok = results.filter((r) => r.ok).length;
console.log(`\n${ok}/${results.length} vérifications de séparation réussies`);
process.exit(ok === results.length ? 0 : 1);
