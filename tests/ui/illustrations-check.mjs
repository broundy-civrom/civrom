// Test de bout en bout des illustrations (lot 4), dans Chromium :
//  1. import (refus sans les images, puis import JSON + images), affichage dans le cours et au-dessus
//     des questions, agrandissement et zoom, fonctionnement hors ligne, sauvegarde avec les images,
//     remplacement d'une image (version 2) : ancien fichier supprimé, question à revérifier ;
//  2. synchronisation avec un faux Supabase : envoi, réception sur un autre appareil, image en attente
//     puis reçue, remplacement propagé, nettoyage des fichiers remplacés après le délai de grâce ;
//  3. restauration d'une sauvegarde sur un appareil vierge : images comprises.
// Usage : node tests/ui/illustrations-check.mjs   (avec « bun run serve » lancé)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createFakeSupabase } from "../fake-supabase.mjs";
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright")); } catch { ({ chromium } = require(execSync("npm root -g").toString().trim() + "/playwright")); }

const BASE = process.env.BASE ?? "http://localhost:5173/";
const SB_URL = "https://projet-test.supabase.co";
const FX = new URL("../fixtures/illustre/", import.meta.url).pathname;
const V1 = ["v1/test-illustre_v1.json", "v1/P2-M09-F001_v1.webp", "v1/P2-M09-F002_v1.webp"].map((f) => join(FX, f));
const V2 = ["v2/test-illustre_v2.json", "v2/P2-M09-F001_v2.webp"].map((f) => join(FX, f));
const shaOf = (p) => JSON.parse(readFileSync(p, "utf8")).assets.map((a) => a.sha256);
const [F001v1, F002] = shaOf(V1[0]);
const [F001v2] = shaOf(V2[0]);
const results = [];
const check = (n, c, d = "") => { results.push({ n, ok: !!c }); console.log(`${c ? "✓" : "✗"} ${n}${d ? ` — ${d}` : ""}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? undefined });
const errs = [];
const fake = createFakeSupabase();
let realProjectHits = 0;

async function device(label, { sw = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: sw ? "allow" : "block", acceptDownloads: true });
  if (!sw) {
    await ctx.route("https://*.supabase.co/**", (route) => { realProjectHits++; return route.abort(); });
    await ctx.route(SB_URL + "/**", async (route) => {
      const req = route.request();
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,DELETE,OPTIONS" };
      if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const r = fake.handle(req.method(), req.url(), await req.allHeaders(), req.postDataBuffer() ?? "");
      await route.fulfill({ status: r.status, headers: { ...cors, "content-type": r.type }, body: r.body });
    });
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(`${label}: ${e.message}`));
  return { ctx, page };
}

const blobs = (page) => page.evaluate(async () => {
  const db = await new Promise((res, rej) => { const q = indexedDB.open("civrom"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const keys = await new Promise((res) => { const q = db.transaction("blobs").objectStore("blobs").getAllKeys(); q.onsuccess = () => res(q.result); });
  db.close();
  return keys.sort();
});
async function stageFiles(page, files) {
  await page.goto(BASE + "#/contenus");
  await page.waitForSelector("input[type=file]", { state: "attached" });
  await page.setInputFiles("input[type=file]", files);
  await page.waitForSelector(".notice");
}
async function importFiles(page, files) {
  await stageFiles(page, files);
  await page.getByRole("button", { name: /Importer 1 fichier/ }).click();
  await page.waitForSelector("text=paquet(s) importé(s)");
}
const loadedImages = (page, sel = ".figure img") =>
  page.$$eval(sel, (imgs) => Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))).then(() => imgs.filter((i) => i.naturalWidth > 0).length));
async function openCourse(page) {
  await page.goto(BASE + "#/cours/P2-M09");
  await page.waitForSelector(".figure");
  await page.waitForTimeout(300);
}
async function login(page) {
  await page.goto(BASE + "#/contenus");
  await page.waitForSelector("#sb-email");
  await page.waitForTimeout(300);
  if (!(await page.locator("#sb-url").count()) && (await page.getByRole("button", { name: "Paramètres du serveur" }).count()))
    await page.getByRole("button", { name: "Paramètres du serveur" }).click();
  await page.fill("#sb-url", SB_URL);
  await page.fill("#sb-key", fake.key);
  await page.fill("#sb-email", fake.users[0].email);
  await page.fill("#sb-password", fake.users[0].password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForSelector("text=Connecté", { timeout: 15000 });
}
async function syncNow(page) {
  await page.goto(BASE + "#/contenus");
  await page.waitForSelector(".toast", { state: "detached", timeout: 15000 });
  await page.getByRole("button", { name: "Synchroniser maintenant" }).click();
  await page.waitForSelector('.toast:text-matches("^Synchronis")', { timeout: 15000 });
  const t = await page.locator(".toast").innerText();
  return t;
}

// ═══ 0. Mise à jour de la base locale (version 1 → 2) sur un appareil déjà utilisé ═══
const M = await device("M");
await M.page.goto(BASE + "manifest.webmanifest"); // même site, application pas encore lancée
await M.page.evaluate(async () => {
  const v1Stores = ["sources", "parts", "modules", "concepts", "courses", "questions", "history", "packs", "attempts", "sessions", "settings", "meta"];
  const keys = { history: "hkey", packs: "key", settings: "key", meta: "key" };
  const db = await new Promise((res, rej) => {
    const q = indexedDB.open("civrom", 1);
    q.onupgradeneeded = () => { for (const s of v1Stores) { const os = q.result.createObjectStore(s, { keyPath: keys[s] ?? "id" }); if (s === "attempts") os.createIndex("answered_at", "answered_at"); if (s === "history") os.createIndex("id", "id"); } };
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  });
  const tx = db.transaction(["attempts", "settings"], "readwrite");
  tx.objectStore("attempts").put({ id: "rep-avant-mise-a-jour", session_id: "s", question_id: "P1-M01-Q001", question_version: 1, concept_ids: ["P1-M01-C001"], module_id: "P1-M01", selected_option_ids: ["a"], displayed_option_ids: ["a", "b"], correct: true, score: 1, confidence: "sure", duration_ms: 1000, answered_at: "2026-12-01T10:00:00.000Z", mode: "free", first_seen: true, device_id: "ancien" });
  tx.objectStore("settings").put({ key: "exam_date", value: "2027-01-15", updated_at: "2026-12-01T10:00:00.000Z" });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
});
await M.page.goto(BASE + "#/");
await M.page.waitForSelector(".kpi");
const migrated = await M.page.evaluate(async () => {
  const db = await new Promise((res) => { const q = indexedDB.open("civrom"); q.onsuccess = () => res(q.result); });
  const out = { version: db.version, stores: [...db.objectStoreNames].sort() };
  out.attempts = await new Promise((res) => { const q = db.transaction("attempts").objectStore("attempts").count(); q.onsuccess = () => res(q.result); });
  out.exam = await new Promise((res) => { const q = db.transaction("settings").objectStore("settings").get("exam_date"); q.onsuccess = () => res(q.result?.value); });
  db.close();
  return out;
});
check("mise à jour de la base locale : version 2, magasins assets et blobs ajoutés", migrated.version === 2 && migrated.stores.includes("assets") && migrated.stores.includes("blobs"), JSON.stringify(migrated.stores));
check("mise à jour de la base locale : réponses et réglages conservés", migrated.attempts === 1 && migrated.exam === "2027-01-15");
await M.ctx.close();

// ═══ 1. Appareil seul, avec service worker (hors ligne réel) ═══
const A = await device("A", { sw: true });
await A.page.goto(BASE);
await A.page.waitForSelector("h1");
await A.page.evaluate(() => navigator.serviceWorker.ready);
await A.page.reload();
await A.page.waitForSelector("h1");

await stageFiles(A.page, [V1[0]]);
check("paquet illustré sans ses images : refusé", (await A.page.locator(".notice-ko").count()) === 1 && (await A.page.getByText("fichier « P2-M09-F001_v1.webp » manquant").count()) > 0);
await A.page.getByRole("button", { name: "Annuler" }).click();

await stageFiles(A.page, [V1[0], V1[2]]);
check("une seule image manquante : paquet entier refusé", (await A.page.locator(".notice-ko").count()) === 1);
await A.page.getByRole("button", { name: "Annuler" }).click();

await importFiles(A.page, V1);
check("paquet JSON + images importé", true);
check("deux fichiers enregistrés sur l'appareil", JSON.stringify(await blobs(A.page)) === JSON.stringify([F001v1, F002].sort()));

await openCourse(A.page);
check("images affichées dans le cours", (await loadedImages(A.page)) === 2);
check("légende et crédit affichés", (await A.page.getByText("[TEST] Légende de la carte").count()) > 0 && (await A.page.getByText("[TEST] Document fictif").count()) > 0);
check("légende propre à l'emplacement prioritaire", (await A.page.getByText("[TEST] Légende du schéma dans le cours").count()) > 0);
check("texte de remplacement présent (accessibilité)", (await A.page.locator('img[alt="[TEST] Carte fictive avec trois lieux A, B, C"]').count()) > 0);

await A.page.locator(".figure-zoom").first().click();
await A.page.waitForSelector(".lightbox");
check("agrandissement en plein écran", await A.page.locator(".lightbox img").isVisible());
await A.page.getByRole("button", { name: "Zoomer", exact: true }).click();
await A.page.getByRole("button", { name: "Zoomer", exact: true }).click();
const zoomed = await A.page.locator(".lightbox-scale").innerText();
const tf = await A.page.locator(".lightbox img").evaluate((i) => i.style.transform);
check("zoom avant (boutons)", zoomed.startsWith("196") && tf.includes("scale(1.96"), `${zoomed} · ${tf}`);
await A.page.mouse.move(640, 450);
await A.page.mouse.down();
await A.page.mouse.move(700, 480, { steps: 4 });
await A.page.mouse.up();
check("déplacement de l'image zoomée", (await A.page.locator(".lightbox img").evaluate((i) => i.style.transform)).includes("translate(60px, 30px)"));
await A.page.getByRole("button", { name: "Ajuster" }).click();
check("retour à l'ajustement", (await A.page.locator(".lightbox-scale").innerText()).startsWith("100"));
await A.page.keyboard.press("Escape");
check("fermeture (Échap)", (await A.page.locator(".lightbox").count()) === 0);

// Questions : image au-dessus de l'énoncé
await A.page.goto(BASE + "#/cours/P2-M09");
await A.page.getByRole("button", { name: /S'entraîner/ }).first().click();
let withFigure = 0, above = true, docTag = false;
for (let i = 0; i < 3; i++) {
  await A.page.waitForSelector(".stem");
  await A.page.waitForTimeout(250);
  if (await A.page.locator(".quiz .figure img").count()) {
    withFigure++;
    const img = await A.page.locator(".quiz .figure").boundingBox();
    const stem = await A.page.locator(".stem").boundingBox();
    above &&= img.y + img.height <= stem.y + 1;
    if ((await loadedImages(A.page, ".quiz .figure img")) !== 1) above = false;
    if (await A.page.locator(".quiz-meta .tag", { hasText: "Étude de document" }).count()) docTag = true;
  }
  await A.page.locator(".option").first().click();
  await A.page.getByRole("button", { name: "Sûr" }).click();
  await A.page.waitForSelector(".verdict");
  if (i < 2) await A.page.locator(".quiz-actions .btn-primary").click();
}
await A.page.getByRole("button", { name: "Quitter la session" }).click();
check("2 questions sur 3 illustrées, image au-dessus de l'énoncé", withFigure === 2 && above, `${withFigure} illustrée(s)`);
check("catégorie « Étude de document » affichée", docTag);

// Hors ligne : les images viennent de l'appareil
await A.ctx.setOffline(true);
await A.page.goto(BASE + "#/cours/P2-M09");
await A.page.reload();
await A.page.waitForSelector(".figure", { timeout: 15000 });
check("hors ligne : images toujours affichées", (await loadedImages(A.page)) === 2);
await A.ctx.setOffline(false);

// Remplacement : version 2 de la carte
await stageFiles(A.page, V2);
check("version 2 : aperçu signale la question à revérifier", (await A.page.getByText(/P2-M09-Q001 : illustration P2-M09-F001 remplacée/).count()) === 1);
await A.page.getByRole("button", { name: /Importer 1 fichier/ }).click();
await A.page.waitForSelector("text=paquet(s) importé(s)");
check("version 2 : ancien fichier supprimé, nouveau enregistré (rien ne s'accumule)", JSON.stringify(await blobs(A.page)) === JSON.stringify([F001v2, F002].sort()));
check("version 2 : question qui affiche l'image à revérifier", (await A.page.locator(".list-item", { hasText: "P2-M09-Q001" }).count()) > 0 && (await A.page.locator(".list-item .tag", { hasText: "P2-M09-Q002" }).count()) === 0);
await openCourse(A.page);
check("version 2 : nouvelle image affichée", (await loadedImages(A.page)) === 2);

// Sauvegarde avec images
await A.page.goto(BASE + "#/contenus");
const [dl] = await Promise.all([A.page.waitForEvent("download"), A.page.getByRole("button", { name: "Exporter la sauvegarde" }).click()]);
const backupPath = join(mkdtempSync(join(tmpdir(), "civrom-")), "sauvegarde.json");
await dl.saveAs(backupPath);
const backup = JSON.parse(readFileSync(backupPath, "utf8"));
check("sauvegarde : contient les images en vigueur (et seulement elles)", JSON.stringify((backup.blobs ?? []).map((b) => b.sha256).sort()) === JSON.stringify([F001v2, F002].sort()));
await A.ctx.close();

// ═══ 2. Synchronisation entre appareils (faux Supabase) ═══
const S1 = await device("S1");
await S1.page.goto(BASE);
await S1.page.waitForSelector("h1");
await importFiles(S1.page, V1);
await login(S1.page);
await syncNow(S1.page);
const uid = fake.users[0].id;
const names = () => [...fake.objects.keys()].sort();
check("envoi : 2 images déposées dans le dossier du compte", JSON.stringify(names()) === JSON.stringify([`${uid}/${F001v1}.webp`, `${uid}/${F002}.webp`].sort()));
check("envoi : chaque image une seule fois", fake.stats.uploads === 2);
await syncNow(S1.page);
check("synchronisation suivante : rien n'est renvoyé", fake.stats.uploads === 2);

const S2 = await device("S2");
await S2.page.goto(BASE);
await S2.page.waitForSelector("h1");
await login(S2.page);
await syncNow(S2.page);
check("autre appareil : images reçues", JSON.stringify(await blobs(S2.page)) === JSON.stringify([F001v1, F002].sort()));
await openCourse(S2.page);
check("autre appareil : images affichées", (await loadedImages(S2.page)) === 2);

// Image pas encore déposée : texte de remplacement, puis image à la synchronisation suivante
const S3 = await device("S3");
await S3.page.goto(BASE);
await S3.page.waitForSelector("h1");
const held = fake.objects.get(`${uid}/${F002}.webp`);
fake.objects.delete(`${uid}/${F002}.webp`);
await login(S3.page);
await syncNow(S3.page);
await openCourse(S3.page);
check("image pas encore disponible : description et mention d'attente", (await S3.page.getByText("Illustration en attente de synchronisation").count()) === 1 && (await loadedImages(S3.page)) === 1);
fake.objects.set(`${uid}/${F002}.webp`, held);
await syncNow(S3.page);
await openCourse(S3.page);
check("image reçue à la synchronisation suivante", (await loadedImages(S3.page)) === 2);

// Remplacement propagé
await importFiles(S1.page, V2);
await syncNow(S1.page);
check("remplacement : seule la nouvelle image est envoyée", fake.stats.uploads === 3 && fake.objects.has(`${uid}/${F001v2}.webp`));
check("remplacement : l'ancienne reste dans Supabase pendant le délai de grâce", fake.objects.has(`${uid}/${F001v1}.webp`));
const downloadsBefore = fake.stats.downloads;
await syncNow(S2.page);
check("autre appareil : nouvelle version reçue, ancienne supprimée de l'appareil", JSON.stringify(await blobs(S2.page)) === JSON.stringify([F001v2, F002].sort()));
check("autre appareil : seule la nouvelle image téléchargée", fake.stats.downloads === downloadsBefore + 1);
await S2.page.goto(BASE + "#/contenus");
check("autre appareil : question à revérifier", (await S2.page.locator(".list-item", { hasText: "P2-M09-Q001" }).count()) > 0);

// Nettoyage après le délai de grâce (7 jours) : vérifié par un appareil qui se connecte
for (const o of fake.objects.values()) o.created_at = new Date(Date.now() - 8 * 86400000).toISOString();
const S4 = await device("S4");
await S4.page.goto(BASE);
await S4.page.waitForSelector("h1");
await login(S4.page);
await syncNow(S4.page);
check("nettoyage : image remplacée supprimée de Supabase après 7 jours", JSON.stringify(names()) === JSON.stringify([`${uid}/${F001v2}.webp`, `${uid}/${F002}.webp`].sort()));
check("nouvel appareil : uniquement les images en vigueur", JSON.stringify(await blobs(S4.page)) === JSON.stringify([F001v2, F002].sort()));

// ═══ 3. Restauration d'une sauvegarde sur un appareil vierge ═══
const C = await device("C");
await C.page.goto(BASE);
await C.page.waitForSelector("h1");
await stageFiles(C.page, [backupPath]);
await C.page.getByRole("button", { name: /Importer 1 fichier/ }).click();
await C.page.waitForSelector("text=Sauvegarde fusionnée");
check("restauration : images comprises", JSON.stringify(await blobs(C.page)) === JSON.stringify([F001v2, F002].sort()));
await openCourse(C.page);
check("restauration : images affichées", (await loadedImages(C.page)) === 2);

check("aucune requête vers le vrai projet Supabase", realProjectHits === 0, `${realProjectHits}`);
check("aucune erreur JavaScript", errs.length === 0, errs.join(" | "));
await browser.close();
const ok = results.filter((r) => r.ok).length;
console.log(`\n${ok}/${results.length} vérifications des illustrations réussies`);
process.exit(ok === results.length ? 0 : 1);
