// Preview mode: a registered person who is not approved yet can look around the
// whole dashboard, but nothing they do is sent or saved. Every write (database,
// functions that send email, uploads, password change) is stopped here, in one
// place, so no page needs its own check. The database also refuses these writes.
export const PREVIEW_MESSAGE = "This is a preview. Actions aren't available yet.";
export const PREVIEW_EVENT = "preview-blocked";

let active = false;
export const setPreviewMode = (v: boolean) => { active = v; };
export const isPreviewMode = () => active;

const notify = () => {
  try { window.dispatchEvent(new CustomEvent(PREVIEW_EVENT)); } catch { /* ignore */ }
};

const blockedResult = () => {
  notify();
  return { data: null, error: { message: PREVIEW_MESSAGE, code: "preview", details: "", hint: "" }, status: 403, statusText: "preview", count: null };
};

/** A chainable stand-in for a query builder that resolves to a blocked error. */
export const blockedBuilder = (): any => {
  const p: any = new Proxy(function () {}, {
    get(_t, prop) {
      if (prop === "then") return (res: any, rej: any) => Promise.resolve(blockedResult()).then(res, rej);
      if (prop === "catch") return (rej: any) => Promise.resolve(blockedResult()).catch(rej);
      if (prop === "finally") return (f: any) => Promise.resolve(blockedResult()).finally(f);
      return () => p;
    },
    apply() { return p; },
  });
  return p;
};

// Functions that only read public data and are safe in preview.
const READ_FUNCTIONS = new Set(["stock-price", "market-news", "flexiq-lookup"]);

export function installPreviewGuard(client: any) {
  const from = client.from.bind(client);
  client.from = (table: string) => {
    const b = from(table);
    for (const m of ["insert", "update", "upsert", "delete"]) {
      if (typeof b[m] !== "function") continue;
      const orig = b[m].bind(b);
      b[m] = (...args: any[]) => (isPreviewMode() ? blockedBuilder() : orig(...args));
    }
    return b;
  };

  const rpc = client.rpc.bind(client);
  client.rpc = (...args: any[]) => (isPreviewMode() ? blockedBuilder() : rpc(...args));

  const invoke = client.functions.invoke.bind(client.functions);
  client.functions.invoke = (name: string, ...rest: any[]) =>
    isPreviewMode() && !READ_FUNCTIONS.has(name) ? Promise.resolve(blockedResult()) : invoke(name, ...rest);

  const storageFrom = client.storage.from.bind(client.storage);
  client.storage.from = (bucket: string) => {
    const s = storageFrom(bucket);
    for (const m of ["upload", "update", "remove", "move", "copy"]) {
      const orig = s[m]?.bind(s);
      if (orig) s[m] = (...args: any[]) => (isPreviewMode() ? Promise.resolve(blockedResult()) : orig(...args));
    }
    return s;
  };

  const updateUser = client.auth.updateUser.bind(client.auth);
  client.auth.updateUser = (...args: any[]) => (isPreviewMode() ? Promise.resolve(blockedResult()) : updateUser(...args));
  return client;
}
