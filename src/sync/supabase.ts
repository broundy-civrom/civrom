// Client minimal Supabase (Auth + REST/PostgREST), sans dépendance.
// La clé publique (publishable ou anon) va dans l'en-tête « apikey » ;
// le jeton de l'utilisateur connecté dans « Authorization: Bearer ».

export interface SbConfig { url: string; key: string }
export interface SbSession { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } }

export class SbError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

type Fetch = typeof fetch;

function frenchAuthError(status: number, body: any): string {
  const code = body?.error_code ?? body?.code ?? body?.error;
  const msg = String(body?.msg ?? body?.message ?? body?.error_description ?? "");
  if (code === "invalid_credentials" || code === "invalid_grant" && /credentials/i.test(msg)) return "e-mail ou mot de passe incorrect";
  if (code === "email_not_confirmed") return "adresse e-mail non confirmée (cocher « Auto Confirm User » en créant le compte dans Supabase)";
  if (code === "refresh_token_not_found" || code === "refresh_token_already_used" || /refresh token/i.test(msg)) return "session expirée : reconnectez-vous";
  if (status === 429) return "trop de tentatives : réessayez dans quelques minutes";
  if (status === 401 || status === 403) return /api ?key/i.test(msg) ? "clé publique Supabase invalide" : "accès refusé";
  return `erreur Supabase ${status}${msg ? ` : ${msg}` : ""}`;
}

export function normalizeUrl(u: string): string {
  return u.trim().replace(/\/+$/, "").replace(/\/(rest|auth)\/v1$/, "");
}

export class Supabase {
  private cfg: SbConfig;
  constructor(cfg: SbConfig, private fetchImpl: Fetch = (...a) => fetch(...a)) {
    this.cfg = { url: normalizeUrl(cfg.url), key: cfg.key.trim() };
  }

  private async call(path: string, init: RequestInit & { token?: string }, authApi = false): Promise<Response> {
    const headers: Record<string, string> = { apikey: this.cfg.key, ...(init.headers as Record<string, string>) };
    if (init.token) headers.Authorization = `Bearer ${init.token}`;
    if (init.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    let res: Response;
    try {
      res = await this.fetchImpl(this.cfg.url + path, { ...init, headers, cache: "no-store" });
    } catch {
      throw new SbError(0, "pas de connexion au serveur (hors ligne, ou adresse du projet incorrecte)");
    }
    if (res.ok) return res;
    let body: any = null;
    try {
      body = await res.json();
    } catch {}
    if (authApi) throw new SbError(res.status, frenchAuthError(res.status, body), body?.error_code ?? body?.code);
    const msg = String(body?.message ?? "");
    if (res.status === 404 || body?.code === "42P01" || body?.code === "PGRST205")
      throw new SbError(res.status, "tables introuvables : exécuter le script supabase/schema.sql dans le SQL Editor", body?.code);
    if (res.status === 401 || body?.code === "PGRST301" || body?.code === "PGRST303") throw new SbError(401, "session expirée", body?.code);
    throw new SbError(res.status, `erreur Supabase ${res.status}${msg ? ` : ${msg}` : ""}`, body?.code);
  }

  private toSession(j: any): SbSession {
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
      user: { id: j.user?.id, email: j.user?.email },
    };
  }

  async signIn(email: string, password: string): Promise<SbSession> {
    const res = await this.call("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) }, true);
    return this.toSession(await res.json());
  }

  async refresh(refreshToken: string): Promise<SbSession> {
    const res = await this.call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) }, true);
    return this.toSession(await res.json());
  }

  async signOut(token: string): Promise<void> {
    try {
      await this.call("/auth/v1/logout", { method: "POST", token }, true);
    } catch {}
  }

  /** Lecture paginée (PostgREST). */
  async select<T>(token: string, table: string, query: string): Promise<T[]> {
    const res = await this.call(`/rest/v1/${table}?${query}`, { method: "GET", token, headers: { Accept: "application/json" } });
    return res.json();
  }

  // ——— Espace de stockage des fichiers (illustrations, lot 4) ———

  private async storage(path: string, token: string, init: RequestInit = {}): Promise<Response> {
    const headers: Record<string, string> = { apikey: this.cfg.key, Authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) };
    try {
      return await this.fetchImpl(`${this.cfg.url}/storage/v1${path}`, { ...init, headers, cache: "no-store" });
    } catch {
      throw new SbError(0, "pas de connexion au serveur (hors ligne, ou adresse du projet incorrecte)");
    }
  }

  private async storageError(res: Response): Promise<{ err: SbError; status: number; message: string }> {
    let body: any = null;
    try {
      body = await res.json();
    } catch {}
    const status = Number(body?.statusCode ?? res.status) || res.status;
    const message = String(body?.message ?? body?.error ?? "");
    let err: SbError;
    if (res.status === 401 || status === 401 || /jwt|expired/i.test(message)) err = new SbError(401, "session expirée");
    else if (/bucket not found/i.test(message)) err = new SbError(404, "espace de stockage des illustrations introuvable : exécuter le script supabase/storage.sql dans le SQL Editor", "bucket");
    else err = new SbError(res.status, `stockage Supabase ${status}${message ? ` : ${message}` : ""}`, String(status));
    return { err, status, message };
  }

  private static objectPath(bucket: string, path: string) {
    return `${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** Dépose un fichier ; « exists » si un fichier de même nom (donc de même empreinte) est déjà présent. */
  async uploadObject(token: string, bucket: string, path: string, data: ArrayBuffer, mime: string): Promise<"created" | "exists"> {
    const res = await this.storage(`/object/${Supabase.objectPath(bucket, path)}`, token, {
      method: "POST",
      headers: { "Content-Type": mime, "x-upsert": "false", "cache-control": "31536000" },
      body: data,
    });
    if (res.ok) return "created";
    const { err, status, message } = await this.storageError(res);
    if (status === 409 || /duplicate|already exists/i.test(message)) return "exists";
    throw err;
  }

  /** Télécharge un fichier ; null s'il n'existe pas (encore). */
  async downloadObject(token: string, bucket: string, path: string): Promise<ArrayBuffer | null> {
    const res = await this.storage(`/object/authenticated/${Supabase.objectPath(bucket, path)}`, token, { method: "GET" });
    if (res.ok) return res.arrayBuffer();
    const { err, status, message } = await this.storageError(res);
    if (err.code !== "bucket" && (status === 404 || res.status === 404 || /not.?found/i.test(message))) return null;
    throw err;
  }

  /** Liste les fichiers d'un dossier (noms complets « dossier/fichier »). */
  async listObjects(token: string, bucket: string, folder: string): Promise<{ name: string; created_at: string | null }[]> {
    const out: { name: string; created_at: string | null }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const res = await this.storage(`/object/list/${encodeURIComponent(bucket)}`, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: folder, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
      });
      if (!res.ok) throw (await this.storageError(res)).err;
      const items: { name: string; id: string | null; created_at: string | null }[] = await res.json();
      for (const it of items) if (it.id !== null) out.push({ name: `${folder}/${it.name}`, created_at: it.created_at });
      if (items.length < 1000) break;
    }
    return out;
  }

  async removeObjects(token: string, bucket: string, paths: string[]): Promise<void> {
    if (!paths.length) return;
    const res = await this.storage(`/object/${encodeURIComponent(bucket)}`, token, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prefixes: paths }),
    });
    if (!res.ok) throw (await this.storageError(res)).err;
  }

  /** Insertion groupée ; ignore = ne jamais écraser une ligne existante, merge = mise à jour (le serveur garde la plus récente). */
  async upsert(token: string, table: string, rows: unknown[], onConflict: string, mode: "ignore" | "merge"): Promise<void> {
    if (!rows.length) return;
    await this.call(`/rest/v1/${table}?on_conflict=${onConflict}`, {
      method: "POST",
      token,
      headers: { Prefer: `resolution=${mode === "ignore" ? "ignore-duplicates" : "merge-duplicates"},return=minimal`, "Content-Type": "application/json" },
      body: JSON.stringify(rows),
    });
  }
}
