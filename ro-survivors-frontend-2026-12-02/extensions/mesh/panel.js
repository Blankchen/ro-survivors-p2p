import { MAX_PLAYERS } from "../p2p/room.js";
import { openRoom, newCode, readCode, showCode, CODE_LENGTH } from "./network.js";
import { explain } from "./problems.js";
import { latestVersion } from "./version.js";

export function createPanel(entry, { onChange = () => {}, onSwitch = () => {} } = {}) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("./panel.css", import.meta.url).href;
  document.head.append(css);
  const dialog = document.createElement("dialog");
  dialog.id = "ro-mesh";
  dialog.lang = "zh-Hant";
  dialog.setAttribute("aria-labelledby", "mesh-title");
  // Fixed, local markup. Codes, errors and player data never become HTML.
  dialog.innerHTML = [
    '<header class="ro-title"><strong id="mesh-title">房號連線</strong><button type="button" aria-label="關閉" id="mesh-close">×</button></header>',
    '<section><p id="mesh-status" role="status"></p>',
    '<form id="mesh-form">',
    `<label>房號<input id="mesh-code" maxlength="${CODE_LENGTH + 6}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`,
    '<small>⚠️ 房內成員可能取得你的 IP，請只把房號給信任的朋友。配對會使用公開的 Nostr 中繼站與 STUN，遊戲資料則直接互傳。</small>',
    '<div class="actions"><button class="ro-btn primary" id="mesh-join">加入房間</button><button type="button" class="ro-btn" id="mesh-new">建立新房間</button></div></form>',
    '<div id="mesh-room" hidden><p>房號 <strong id="mesh-shown"></strong></p>',
    '<div class="actions"><button class="ro-btn" id="mesh-copy">複製房號</button><button class="ro-btn" id="mesh-leave">離開房間</button><button class="ro-btn primary" id="mesh-done">完成</button></div></div>',
    '<div id="mesh-problem" role="alert" hidden><p id="mesh-reason"></p><button type="button" class="ro-btn primary" id="mesh-reload" hidden>重新整理到最新版</button></div>',
    '<p id="mesh-note" aria-live="polite"></p></section>',
  ].join("");
  document.body.append(dialog);
  // 開地圖前先問要給誰進來。
  const choice = document.createElement("dialog");
  choice.id = "mesh-ask";
  choice.lang = "zh-Hant";
  choice.setAttribute("aria-label", "誰可以進入這張地圖");
  choice.innerHTML = '<p><strong>誰可以進入這張地圖？</strong></p><p>你會先開打，別人隨時可以進來，最多 3 人。一起玩的人可能看得到你的 IP 位址。</p>' +
    '<div class="actions"><button class="ro-btn primary" value="public">所有人（列在世界頻道）</button><button class="ro-btn" value="private">只有知道房號的朋友</button><button class="ro-btn" value="">取消</button></div>';
  document.body.append(choice);
  choice.onkeydown = choice.onkeyup = e => e.stopPropagation();
  const get = key => dialog.querySelector("#mesh-" + key);
  let net, info, code, shared = null, told = "", opening = 0, plazaButton, problems = [], outdated, compared = 0;
  const note = text => { get("note").textContent = text; };
  const notify = text => { note(text); if (!dialog.open) dialog.showModal(); };
  function update() {
    const busy = opening > 0 && !net;
    const title = !net ? "房號連線（免主機）" : info?.orphaned ? "更換主機中…" : `${shared ? "公開" : ""}房間 ${info.size}/${MAX_PLAYERS} 人`;
    const label = net && problems.length ? "⚠️ " + title : title;
    entry.textContent = label;
    if (plazaButton) plazaButton.textContent = net ? label : "房間已關閉";
    const reasons = net ? problems.map(p => explain(p, outdated)).join("\n") : "";
    // Changed only when needed: screen readers announce it each time.
    if (get("reason").textContent !== reasons) get("reason").textContent = reasons;
    get("problem").hidden = !reasons;
    get("reload").hidden = !(outdated && problems.some(p => p.reason === "version"));
    get("form").hidden = busy || !!net || !!plazaButton;
    get("room").hidden = !net;
    get("shown").textContent = code ? showCode(code) : "";
    get("status").textContent = busy ? "正在開啟…"
      : net ? title + (info.isLead ? "。目前由你的瀏覽器擔任主機" : "。目前由其他成員擔任主機") + "，任何人離線都會自動換人接手。"
      : plazaButton ? "已離開房間，請回首頁重新連線。" : "輸入朋友給的房號，或建立新房間。";
    // Whoever hosts announces a public room; tell the world channel what changed.
    const now = shared && net && info ? `${code} ${info.size} ${info.isLead} ${JSON.stringify(net.mesh.maps)}` : "";
    if (now !== told) { told = now; onChange(); }
  }
  // Tell the members apart: who has to reload, this browser or the other one?
  async function compare(mine) {
    if (Date.now() - compared < 60000) return;
    compared = Date.now();
    const latest = await latestVersion();
    outdated = mine && latest ? mine !== latest : undefined;
    update();
  }
  function leave() {
    opening = 0;
    problems = [];
    const old = net;
    net = info = code = shared = null;
    old?.close();
    update();
  }
  async function enter(value, room = null) {
    if (net || opening) return false;
    if (!globalThis.RTCPeerConnection || !crypto.subtle) return notify("請使用支援 WebRTC 的瀏覽器，並透過 HTTPS 或本機開啟。");
    const turn = opening = Date.now();
    let opened;
    note(""); update();
    try {
      opened = await openRoom(value, {
        notify,
        onUpdate(next) {
          const lost = info && !info.isLead && next.isLead && next.size < info.size;
          info = next;
          if (lost) note("原本的主機離線，已由你的瀏覽器接手。");
          if (net) update();
        },
        onProblems(list, version) {
          if (opening !== turn && (!opened || net !== opened)) return;
          problems = list;
          if (list.some(p => p.reason === "version")) void compare(version);
          update();
        },
      });
      if (opening !== turn) { opened.close(); return false; }
      net = opened;
      code = value;
      shared = room;
      const { size, lead, orphaned } = net.mesh.info;
      info ??= { size, orphaned, isLead: true, lead };
      note(shared ? "公開房間：世界頻道上的人都能加入。按「完成」後在噴泉廣場會合。" : "把房號傳給朋友即可加入。按「完成」後在噴泉廣場會合。");
    } catch (error) {
      console.warn("[mesh]", error);
      notify("無法開啟房間，請檢查網路後再試。");
    }
    opening = 0;
    update();
    if (net) onSwitch();
    return !!net;
  }
  get("form").onsubmit = e => {
    e.preventDefault();
    const value = readCode(get("code").value);
    if (value) enter(value); else note(`房號是 ${CODE_LENGTH} 個英文或數字，請檢查是否打錯。`);
  };
  get("new").onclick = () => enter(newCode());
  get("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(showCode(code)); note("已複製房號。"); }
    catch { note("無法自動複製，請手動抄下房號。"); }
  };
  // The game reloads the title screen by itself for a new build, sometimes
  // twice. The code waits in this tab, so that nobody has to ask for it again.
  const KEPT = "ro-mesh.code";
  try { get("code").value = sessionStorage.getItem(KEPT) ?? ""; } catch { /* Then it is typed again. */ }
  const unload = () => {
    if (net) try { sessionStorage.setItem(KEPT, showCode(code)); } catch { /* As above. */ }
    leave();
  };
  get("reload").onclick = () => { unload(); location.reload(); };
  get("leave").onclick = () => {
    try { sessionStorage.removeItem(KEPT); } catch { /* As above. */ }
    leave(); dialog.close();
    if (plazaButton) onSwitch();
  };
  get("close").onclick = get("done").onclick = () => dialog.close();
  dialog.onkeydown = dialog.onkeyup = e => e.stopPropagation();
  const open = () => { note(""); update(); if (!dialog.open) dialog.showModal(); };
  window.addEventListener("pagehide", unload);
  update();
  return {
    open,
    get info() { return net?.mesh.info; },
    get busy() { return !!(net || opening); },
    get shared() { return shared && net && info ? { code, title: shared.title, size: info.size, isLead: info.isLead, maps: net.mesh.maps } : null; },
    get client() { return net?.mesh.client; },
    get code() { return code; },
    get showing() { return dialog.open; },
    notify, leave,
    enter({ code: value, room, quiet }) { if (!quiet) open(); return enter(value ?? newCode(), room); },
    /** true：公開；false：只給朋友；null：取消。 */
    askOpen: () => new Promise(done => {
      for (const button of choice.querySelectorAll("button")) button.onclick = () => choice.close(button.value);
      choice.returnValue = "";
      choice.onclose = () => done({ public: true, private: false }[choice.returnValue] ?? null);
      choice.showModal();
    }),
    attach(usePlaza) {
      if (!net) return;
      net.mesh.client.attach(usePlaza);
      plazaButton = document.createElement("button");
      plazaButton.className = "ro-btn small";
      plazaButton.id = "mesh-manage";
      plazaButton.onclick = open;
      document.getElementById("lobby-place").append(plazaButton);
      update();
      return () => { dialog.close(); plazaButton.remove(); plazaButton = null; update(); };
    },
    destroy() {
      window.removeEventListener("pagehide", unload);
      leave(); dialog.remove(); choice.remove(); css.remove();
    },
  };
}
