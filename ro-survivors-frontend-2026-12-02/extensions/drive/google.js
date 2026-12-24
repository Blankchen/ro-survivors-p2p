// Google sign-in and the hidden folder that only this game can read.
import {compressSave, maxFileBytes} from "../../save-code.js";

export const scope = "https://www.googleapis.com/auth/drive.appdata";
const script = "https://accounts.google.com/gsi/client";
const api = "https://www.googleapis.com/drive/v3";
const uploads = "https://www.googleapis.com/upload/drive/v3/files";
const fields = "id,createdTime,size,appProperties";
const maxUpload = 5 * 1024 * 1024;

let loading;
export function loadGoogle() {
  return loading ??= new Promise((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = script;
    tag.async = true;
    tag.onload = () => globalThis.google?.accounts?.oauth2 ? resolve() : reject(new Error("Google sign-in unavailable"));
    tag.onerror = () => { tag.remove(); reject(new Error("Google sign-in unavailable")); };
    document.head.append(tag);
  }).catch(error => { loading = null; throw error; });
}

// Must be called straight from a click, or the browser blocks the window.
export function signIn(clientId, prompt = "") {
  return new Promise((resolve, reject) => {
    const oauth = google.accounts.oauth2;
    oauth.initTokenClient({
      client_id: clientId, scope, prompt,
      callback(response) {
        if (response.error || !response.access_token) return reject(new Error(response.error ?? "access_denied"));
        if (!oauth.hasGrantedAllScopes(response, scope)) return reject(new Error("scope_missing"));
        resolve({value: response.access_token, expires: Date.now() + (Number(response.expires_in) - 60) * 1000});
      },
      error_callback: error => reject(new Error(error?.type ?? "unknown")),
    }).requestAccessToken();
  });
}

const fromFile = ({id, createdTime, size, appProperties: p = {}}) => ({
  id, createdTime, size: Number(size), digest: p.digest, parent: p.parent, rejected: p.rejected === "1",
  characters: Number(p.characters) || 0, level: Number(p.level) || 0, kills: Number(p.kills) || 0,
});

export function createDrive(getToken) {
  async function request(url, options = {}) {
    const response = await fetch(url, {
      ...options, cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(30000),
      headers: {...options.headers, Authorization: "Bearer " + getToken()},
    });
    if (response.ok) return response;
    const error = new Error("Drive " + response.status);
    error.status = response.status;
    throw error;
  }
  const at = (id, query = "") => `${api}/files/${encodeURIComponent(id)}${query}`;
  return {
    async list() {
      const files = [];
      let page = "";
      do {
        const query = new URLSearchParams({spaces: "appDataFolder", pageSize: "100", orderBy: "createdTime desc", fields: `nextPageToken,files(${fields})`});
        if (page) query.set("pageToken", page);
        const body = await (await request(`${api}/files?${query}`)).json();
        files.push(...body.files);
        page = body.nextPageToken;
      } while (page);
      return files.filter(file => file.appProperties?.format === "ros1").map(fromFile);
    },
    async find(id) {
      try { return fromFile(await (await request(at(id, "?fields=" + fields))).json()); }
      catch (error) { if (error.status === 404) return null; throw error; }
    },
    async upload(text, info) {
      const bytes = await compressSave(text);
      if (bytes.length > maxUpload) throw new Error("Save too large");
      const properties = Object.entries({format: "ros1", ...info}).filter(([, value]) => value !== undefined);
      const metadata = {name: "ro-survivors-save.json.gz", parents: ["appDataFolder"],
        appProperties: Object.fromEntries(properties.map(([key, value]) => [key, String(value)]))};
      const boundary = "ros" + crypto.randomUUID();
      const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
        `--${boundary}\r\nContent-Type: application/gzip\r\n\r\n`, bytes, `\r\n--${boundary}--`]);
      const response = await request(`${uploads}?uploadType=multipart&fields=${fields}`,
        {method: "POST", headers: {"Content-Type": `multipart/related; boundary=${boundary}`}, body});
      const file = fromFile(await response.json());
      if (file.size !== bytes.length) throw new Error("Incomplete upload");
      return file;
    },
    async download(id) {
      const {body} = await request(at(id, "?alt=media"));
      const reader = body.pipeThrough(new DecompressionStream("gzip")).getReader(), chunks = [];
      for (let size = 0;;) {
        const {value, done} = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxFileBytes) { await reader.cancel(); throw new Error("Save too large"); }
        chunks.push(value);
      }
      return new Blob(chunks).text();
    },
    reject: id => request(at(id), {method: "PATCH", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({appProperties: {rejected: "1"}})}),
    remove: id => request(at(id), {method: "DELETE"}),
    // Shown so that players can tell which account they picked. Never stored.
    async email() {
      return (await (await request(`${api}/about?fields=user(emailAddress)`)).json()).user?.emailAddress ?? "";
    },
  };
}
