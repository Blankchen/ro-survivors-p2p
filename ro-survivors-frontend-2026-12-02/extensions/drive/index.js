// Optional: keep the save in the player's own Google Drive. The copy in this
// browser stays the one the game uses; see sync.js for how the two are compared.
import {progressDigest, totalKills} from "../../cloud-save-sync.js";
import {progressSaved} from "../../save-storage.js";
import {continueSilently, maxTries, mayContinue, readState, scope, stateKey, undisturbed} from "./auto.js";
import {createDrive, loadGoogle, signIn} from "./google.js";
import {inApp, leaveForGoogle, returned} from "./redirect.js";
import {decide, newest, outdated, sortFiles} from "./sync.js";

const interval = 60000, tick = 5000, retryAfter = 120000;
const charactersKey = "ro-survivors.characters.v1";
const problems = {
  popup_failed_to_open: "瀏覽器擋住了 Google 登入視窗，請允許彈出視窗後再試一次。",
  popup_closed: "登入視窗已關閉，尚未連上。",
  access_denied: "沒有取得授權，尚未連上。",
  scope_missing: "請在 Google 視窗勾選允許存取這個遊戲的資料，才能備份存檔。",
};

export function installDrive({clientId, saves, translateDate = date => new Date(date).toLocaleString("zh-TW")}) {
  const {readLocal, snapshot, hasLocal, validate, summarize, restore, canManage, canRestore, pauseProgressSync, onBackup} = saves;
  let token, email = "", files = [], pending, busy = false, message = "", failed = false;
  let waiting = false, loads = 0, checkedAt = 0, retryAt = 0, lastLocal, saved = readState(), generation = 0, renewing = false, expired = false;
  let seen = readLocal();
  const drive = createDrive(() => token.value);
  const connected = () => !!token && Date.now() < token.expires;

  function remember(change) {
    // Another tab may have synced since this one started.
    try { saved = JSON.parse(localStorage.getItem(stateKey)) ?? saved; } catch {}
    saved = {...saved, ...change};
    try { localStorage.setItem(stateKey, JSON.stringify(saved)); } catch { /* The next visit asks again. */ }
  }
  const differs = (now, old) => now.size !== old.size || [...now].some(([key, value]) => old.get(key) !== value);
  // When this device last made progress, also while it is not connected.
  function noteProgress() {
    const now = readLocal();
    if (differs(now, seen)) { seen = now; remember({changedAt: Date.now()}); }
  }
  const matched = file => {
    remember({used: true, base: {id: file.id, digest: file.digest, kills: file.kills}, at: Date.now()});
    onBackup();
  };

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("./panel.css", import.meta.url).href;
  document.head.append(css);
  const make = (tag, props = {}, ...children) => {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
  };
  const press = (text, onclick, primary = false) => make("button", {type: "button", textContent: text, onclick, className: primary ? "ro-btn primary" : "ro-btn"});
  const entry = make("button", {type: "button", id: "sp-drive", lang: "zh-Hant", className: "ro-btn sp-submit"});
  const select = make("button", {type: "button", id: "save-drive", lang: "zh-Hant", className: "ro-btn small"});
  document.querySelector(".sp-start-actions").append(entry);
  document.getElementById("save-history").after(select);

  const dialog = make("dialog", {id: "ro-drive", lang: "zh-Hant"});
  const status = make("p", {id: "drive-status"}), body = make("div");
  status.setAttribute("role", "status");
  dialog.append(make("header", {}, make("strong", {textContent: "Google 雲端存檔"}),
    make("button", {type: "button", id: "drive-close", textContent: "×", ariaLabel: "關閉", onclick: () => dialog.close()})),
    make("section", {}, status, body));
  // The character selector binds Enter to start the game.
  dialog.addEventListener("keydown", event => event.stopPropagation());
  document.body.append(dialog);

  const toast = make("div", {id: "drive-toast", lang: "zh-Hant", hidden: true});
  toast.setAttribute("role", "status");
  document.body.append(toast);
  let toastTimer;
  function tell(text) {
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 8000);
  }

  const describe = file => `${translateDate(file.createdTime)}・${file.characters} 個角色${file.kills ? `・累計擊倒 ${file.kills}` : file.level ? `・最高 Lv ${file.level}` : ""}`;

  function update() {
    const short = !connected() ? saved.used ? "連上 Google 雲端存檔" : "用 Google 備份存檔"
      : busy ? "Google 雲端同步中…" : pending ? "Google 雲端：等待確認" : failed || waiting ? "Google 雲端：尚未同步" : "Google 雲端：已同步";
    entry.textContent = short;
    select.textContent = connected() ? short : "Google 雲端";
    entry.toggleAttribute("data-attention", !!pending || failed || waiting || !!saved.used && !connected());
    status.textContent = message || (busy ? "同步中…"
      : connected() ? `已連上${email ? " " + email : ""}。每分鐘最多上傳一次，切換裝置前請等這裡顯示已同步。每次打開遊戲都會自動用最新的存檔，不用選。`
      : saved.used ? `上次同步：${translateDate(saved.at)}。Google 授權過期了，按一下就能繼續同步。`
      : "存檔會放進你自己的 Google 雲端硬碟。遊戲只能讀寫自己的資料夾，看不到你的其他檔案。");
    body.replaceChildren();
    if (!connected()) {
      body.append(make("p", {textContent: "在手機和電腦登入同一個 Google 帳號，就能接著玩。不登入也能照常遊玩。"}),
        make("div", {className: "actions"}, press(saved.used ? "繼續同步" : "用 Google 登入", () => connect(), true),
          ...saved.used ? [press("換帳號", () => connect("select_account"))] : []));
      return;
    }
    if (pending) return pending.show();
    const list = make("div", {id: "drive-versions"});
    for (const file of files) list.append(make("div", {}, make("span", {textContent: describe(file)}),
      press("載入", () => confirmLoad(file))));
    body.append(make("div", {className: "actions"}, press("立即同步", () => sync(true), true), press("中斷連線", disconnect)),
      ...files.length ? [make("details", {}, make("summary", {textContent: "找回較早的存檔"}), list)] : []);
  }

  function open() {
    if (!dialog.open) dialog.showModal();
    update();
  }
  function ask(show) {
    pending = {show};
    if (canRestore() || dialog.open) open(); else update();
  }

  async function leave(prompt) {
    message = "正在前往 Google…";
    update();
    if (!await progressSaved()) {
      message = "進度還沒存好，請稍候再按一次。";
      return update();
    }
    leaveForGoogle(clientId, scope, prompt ?? (saved.used ? "" : "select_account"));
  }
  async function start(granted) {
    token = granted;
    expired = false;
    generation++;
    pending = null;
    email = "";
    // The address tells Google which account to continue with next time.
    drive.email().then(value => { email = value; remember({email: value}); update(); }).catch(() => {});
    await sync(true);
    // Only a permission that works may be renewed by itself again.
    if (connected() && !failed) remember({tries: 0});
  }

  async function connect(prompt) {
    message = "";
    try {
      if (inApp()) return await leave(prompt);
      if (!globalThis.google?.accounts?.oauth2) {
        message = "正在載入 Google 登入…";
        update();
        await loadGoogle();
        message = "";
      }
      await start(await signIn(clientId, prompt));
    } catch (error) {
      console.warn("[drive] sign-in", error.message);
      message = problems[error.message] ?? "無法連上 Google，請檢查網路後再試一次。";
      update();
    }
  }
  function disconnect() {
    generation++;
    token = pending = null;
    expired = false;
    files = [];
    failed = false;
    remember({tries: maxTries, email: undefined});
    message = "已中斷連線。這台裝置的存檔不受影響，雲端的存檔也還在。";
    update();
  }

  async function localSave() {
    const entries = readLocal(), save = snapshot(entries);
    return {entries, save, digest: await progressDigest(save.data), hasLocal: hasLocal(save)};
  }

  async function upload(local, parent) {
    validate(local.save);
    const characters = local.save.data[charactersKey];
    const file = await drive.upload(JSON.stringify(local.save), {digest: local.digest, parent,
      played: saved.changedAt, characters: characters.length, level: Math.max(0, ...characters.map(character => character.level ?? 1)),
      kills: totalKills(characters)});
    matched(file);
    lastLocal = local.entries;
    files = sortFiles([file, ...files.filter(old => old.id !== file.id)]);
    const old = outdated(files);
    // Leftovers do no harm; the next upload tries again.
    const results = await Promise.allSettled(old.map(file => drive.remove(file.id)));
    const removed = new Set(old.filter((_, i) => results[i].status === "fulfilled").map(file => file.id));
    files = files.filter(file => !removed.has(file.id));
  }

  async function fetchSave(file) {
    const save = JSON.parse(await drive.download(file.id));
    validate(save);
    if (await progressDigest(save.data) !== file.digest) throw new Error("Cloud save is damaged");
    return save;
  }
  // The previous save goes to the history in this browser before it is replaced.
  async function load(file, local, base = file) {
    const turn = generation, save = await fetchSave(file);
    await restore(save, local.entries, () => turn === generation && canRestore(), {});
    matched(base);
    lastLocal = seen = readLocal();
    loads++;
    remember({changedAt: file.played || Date.parse(file.createdTime)});
  }

  function confirmLoad(file) {
    if (!canRestore()) { message = "請先回到首頁或選角畫面，再載入雲端存檔。"; return update(); }
    ask(() => body.append(make("p", {textContent: `要載入 ${describe(file)} 嗎？這台裝置目前的進度會先存進「存檔紀錄」，再整份換掉。`}),
      make("div", {className: "actions"}, press("取消", () => { pending = null; update(); }),
        press("載入", () => run(async () => load(file, await localSave(), files[0])), true))));
  }

  // Both sides moved on. The newer one is used; the other one is only put aside.
  async function settle(head, local) {
    if (newest({head, base: saved.base, changedAt: saved.changedAt, kills: totalKills(local.save.data[charactersKey])}) === "cloud") {
      await load(head, local);
      tell(`已自動載入最新的存檔（${describe(head)}）。這台原本的進度放在「存檔紀錄」。`);
    } else {
      await drive.reject(head.id);
      head.rejected = true;
      await upload(local, head.id);
      tell("這台裝置的進度最新，已自動同步到雲端。另一份留在「Google 雲端 → 找回較早的存檔」。");
    }
  }

  // One sync at a time, also across tabs of this browser.
  async function run(work) {
    if (busy || !connected()) return;
    busy = true;
    waiting = false;
    pending = null;
    message = "";
    update();
    const turn = generation;
    const locked = navigator.locks ? task => navigator.locks.request("ro-drive-sync", task) : task => task();
    try {
      await locked(work);
      failed = false;
      retryAt = 0;
    } catch (error) {
      console.warn("[drive]", error.message);
      if (turn === generation) {
        failed = true;
        retryAt = Date.now() + retryAfter;
        if (error.status === 401) { token = null; expired = true; }
        else message = error.message === "Cloud save is damaged" ? "雲端這份存檔已損毀，沒有載入。可以改選其他版本。"
          : error.status === 403 ? "Google 拒絕了這次同步，可能是雲端硬碟空間不足或授權被取消。進度仍保存在這台裝置。"
          : "這次沒有同步成功，稍後會自動再試。進度仍保存在這台裝置。";
      }
    } finally {
      busy = false;
      checkedAt = Date.now();
      update();
    }
  }

  function sync(force = false) {
    if (!force && Date.now() < retryAt || pauseProgressSync()) return;
    return run(async () => {
      const turn = generation;
      noteProgress();
      remember({});
      const local = await localSave(), base = saved.base;
      let found = await drive.list();
      // A new file can be missing from the list for a moment.
      if (base && !found.some(file => file.id === base.id)) {
        const file = await drive.find(base.id);
        if (file) found.push(file);
      }
      if (turn !== generation) return;
      files = sortFiles(found);
      const head = files[0], next = decide({files, base, local: local.digest, hasLocal: local.hasLocal});
      if (next === "upload") await upload(local, head?.id);
      else if (next === "adopt") { matched(head); lastLocal = local.entries; }
      else if (next === "idle") { remember({used: true, at: Date.now()}); lastLocal = local.entries; }
      else if (!canRestore()) {
        // Never swap the save under a running game.
        lastLocal = null;
        message = "雲端有不同的進度，回到首頁或選角畫面後再處理。";
        waiting = true;
      }
      else if (next === "restore") await load(head, local);
      else await settle(head, local);
    });
  }

  const changed = () => !lastLocal || differs(readLocal(), lastLocal);
  // The permission lasts an hour. Back on the title or character screen, get a new
  // one without a window, so that this device sends or receives the latest save.
  async function renew() {
    if (renewing || connected() || !mayContinue(readState())) return;
    renewing = true;
    const free = () => canRestore() && undisturbed() && !document.hidden;
    try { if (free()) await continueSilently(clientId, async () => await progressSaved() && free()); }
    finally { setTimeout(() => { renewing = false; }, interval); }
  }
  const timer = setInterval(() => {
    noteProgress();
    if (token && !connected()) { token = null; expired = true; update(); }
    if (expired && !document.hidden) void renew();
    if (!connected() || busy || pending || document.hidden) return;
    if (waiting) {
      if (!canRestore()) return;
      waiting = false;
      return void sync();
    }
    if (Date.now() - checkedAt >= interval && changed()) void sync();
  }, tick);
  window.addEventListener("pagehide", noteProgress);
  document.addEventListener("visibilitychange", () => {
    noteProgress();
    if (!connected() || busy || pending || waiting) return;
    // Leaving: send what is new. Coming back: another device may have played.
    if (document.hidden ? changed() : Date.now() - checkedAt >= interval) void sync();
  });
  window.addEventListener("online", () => { retryAt = 0; });

  // Starting before the latest save has arrived would split the progress in two: wait for it.
  let held = false, passing = false;
  function holdStart(event) {
    if (passing || !busy || event.type === "keydown" && event.key !== "Enter" || !canRestore() || dialog.open) return;
    const button = document.getElementById("btn-play");
    if (event.type === "click" ? !button?.contains(event.target) : document.getElementById("charselect").matches(".hidden")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (held) return;
    held = true;
    tell("正在確認有沒有更新的存檔，馬上就好…");
    const before = loads, until = Date.now() + 12000;
    const wait = setInterval(() => {
      if (busy && Date.now() < until) return;
      clearInterval(wait);
      held = false;
      if (loads !== before) return tell("已載入最新的存檔，請再按一次開始遊戲。");
      toast.hidden = true;
      passing = true;
      button.click();
      passing = false;
    }, 100);
  }
  window.addEventListener("click", holdStart, true);
  window.addEventListener("keydown", holdStart, true);

  const pressed = () => {
    const ready = inApp() || globalThis.google?.accounts?.oauth2;
    open();
    if (!connected() && saved.used && ready) void connect();
    else if (!connected() && !inApp()) loadGoogle().catch(() => {});
  };
  entry.onclick = select.onclick = pressed;
  // Loaded early so that one click can open the window. Nobody else contacts Google.
  if (saved.used && !inApp()) loadGoogle().catch(() => {});
  // Coming back from Google. Show the panel, so that the result is visible.
  const denied = returned && (returned.error ?? (returned.scope.split(" ").includes(scope) ? null : "scope_missing"));
  // Google wants the player to choose or sign in: leave it to the button.
  if (denied && returned.auto) remember({tries: maxTries});
  else if (denied) message = problems[denied] ?? "沒有連上 Google，請再試一次。";
  if (returned && !returned.auto) open(); else update();
  if (returned && !denied) void start(returned);
  return () => { clearInterval(timer); window.removeEventListener("click", holdStart, true); window.removeEventListener("keydown", holdStart, true); window.removeEventListener("pagehide", noteProgress); dialog.remove(); toast.remove(); entry.remove(); select.remove(); css.remove(); };
}
