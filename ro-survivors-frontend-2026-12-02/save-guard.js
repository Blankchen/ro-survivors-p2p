// Without an account the save lives in this browser alone. Ask the browser not
// to clear it when space runs low, and mention it when no copy exists elsewhere.
const backupKey = "ro-survivors.last-backup.v1";
const day = 86400000;

export function backupReminder(last, now = Date.now(), limit = 14) {
  if (!last) return "存檔只在這個瀏覽器裡，還沒有備份過。請匯出一份存檔保管。";
  const days = Math.floor((now - last) / day);
  return days < limit ? "" : `已經 ${days} 天沒有備份，清除瀏覽器資料會失去進度。請再匯出一次存檔。`;
}

export function createSaveGuard(actions, readSave) {
  // An unreadable save is still worth protecting.
  const hasSave = () => { try { return readSave(); } catch { return true; } };
  const note = document.createElement("small");
  note.className = "save-backup-note";
  note.lang = "zh-Hant";
  actions.append(note);
  function update() {
    let last = 0;
    try { last = Number(localStorage.getItem(backupKey)); } catch { /* Treat it as never. */ }
    note.textContent = hasSave() ? backupReminder(last) : "";
    note.hidden = !note.textContent;
  }
  let asked = false;
  // Only for players with progress, and from a click: Firefox shows a prompt.
  addEventListener("click", () => {
    if (asked || !hasSave()) return;
    asked = true;
    navigator.storage?.persist?.().catch(() => {});
  });
  new MutationObserver(update).observe(document.getElementById("charselect"), {attributeFilter: ["class"]});
  addEventListener("ro-local-save-imported", update);
  update();
  return {
    backedUp() {
      try { localStorage.setItem(backupKey, String(Date.now())); } catch {}
      update();
    },
  };
}
