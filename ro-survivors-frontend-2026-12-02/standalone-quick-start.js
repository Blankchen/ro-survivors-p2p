// 像 PoE 一樣：打開就是角色列表，建好角色直接進遊戲，存檔相關按鈕收進選單。
const LAST = "ro-last-character";
// 本機開發與自動測試維持逐步操作；加上 ?roster=1 才套用。
export const quickStart = !!globalThis.location && (!/^(127\.0\.0\.1|localhost)$/.test(location.hostname) || new URLSearchParams(location.search).has("roster"));
if (quickStart) document.documentElement.classList.add("quick-start");

const session = key => { try { return sessionStorage.getItem(key); } catch { return null; } };
/** 有角色，而且不是正要重新連回房間，就能略過首頁。 */
export const canSkipTitle = characters => quickStart && characters > 0 && !session("ro-world:join") && !session("ro-mesh.code");

export function rememberPlayed(id) { try { localStorage.setItem(LAST, id); } catch { /* The first slot is selected next time. */ } }
export function lastPlayed(characters) {
  let id;
  try { id = localStorage.getItem(LAST); } catch { return undefined; }
  return characters.find(character => character.id === id);
}

/** 電腦版的「存檔」按鈕：展開或收起匯出、匯入等按鈕。手機版放在右上角選單。 */
export function mountSaveToggle(text) {
  const panel = document.querySelector("#charselect .select-window");
  if (!quickStart || !panel) return;
  // 還沒接上 Google 自動備份的人，手機上仍看得到「存檔」按鈕。
  let backed = false;
  try { backed = JSON.parse(localStorage.getItem("ro-survivors.drive.v1"))?.used === true; } catch { /* Keep the button. */ }
  document.documentElement.classList.toggle("saves-backed", backed);
  let toggle = panel.querySelector("#save-toggle");
  if (!toggle) {
    toggle = document.createElement("button");
    toggle.id = "save-toggle";
    toggle.type = "button";
    toggle.className = "ro-btn small";
    toggle.onclick = () => toggle.setAttribute("aria-expanded", String(panel.classList.toggle("saves-open")));
    panel.querySelector(":scope > .ro-title").append(toggle);
  }
  toggle.textContent = text("Partidas y copias ▾", "Saves & backup ▾", "存檔與備份 ▾", "Saves e backup ▾", "セーブとバックアップ ▾");
  toggle.setAttribute("aria-expanded", String(panel.classList.contains("saves-open")));
}
