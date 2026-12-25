// 「匯入其他版本」的畫面：貼上或選檔 → 預覽並勾選角色 → 併進目前進度。
import { convert, merge, readForeign } from "./foreign.js";

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, primary) => {
  const node = el("button", text, primary ? "ro-btn primary" : "ro-btn");
  node.type = "button";
  return node;
};

/** 第一頁：說明、貼上、選檔。accept(text) 讀不懂時要丟出錯誤。 */
export function showForeignInput(panel, accept, t, maxBytes) {
  const lead = el("p", t("", "Bring characters, gear, cards and pets from another RO Survivors version. Your current characters stay.",
    "把其他 RO 倖存者版本的角色、裝備、卡片和寵物加進來，你現在的角色都會保留。"));
  const help = el("details"), steps = el("ol");
  help.append(el("summary", t("", "How to get a HANS save (computer needed)", "怎麼拿到漢斯版的存檔（要用電腦）")), steps);
  for (const text of [
    t("", "Open the HANS version in Chrome or Edge on a computer and sign in.", "用電腦的 Chrome 或 Edge 打開漢斯版並登入。"),
    t("", "Press F12, choose the Network tab and type “save” in the filter box.", "按 F12，切到「網路（Network）」分頁，在篩選欄輸入 save。"),
    t("", "Reload the page and click the row named “save” whose method is GET.", "重新整理頁面，點開名稱是 save、方法是 GET 的那一列。"),
    t("", "Open Response, copy all of it and paste it below.", "切到「回應（Response）」，全選複製，貼到下面的框框。"),
  ]) steps.append(el("li", text));
  help.append(el("p", t("", "Copy only the Response. Never share the Headers tab: it contains your login.",
    "只複製「回應」。「標頭（Headers）」裡有你的登入憑證，不要複製，也不要給任何人。"), "save-warning"));
  const other = el("p", t("", "Other sites: use their “Export save” and choose the JSON file here.", "其他分站：用那邊的「匯出存檔」下載 JSON，再從這裡選檔案。"), "save-note");
  const area = el("textarea", "", "save-code-text");
  area.id = "save-foreign-text";
  area.setAttribute("aria-label", t("", "Save data", "存檔內容"));
  area.placeholder = '{"rev":…,"doc":{…}}';
  area.spellcheck = false;
  area.autocomplete = "off";
  area.onkeydown = event => event.stopPropagation();
  const file = el("input");
  file.type = "file";
  file.accept = ".json,.txt,application/json,text/plain";
  file.hidden = true;
  file.id = "save-foreign-file";
  const pick = button(t("", "Choose file", "選擇檔案")), read = button(t("", "Preview", "讀取並預覽"), true);
  read.id = "save-foreign-read";
  const status = el("p", "", "save-warning"), row = el("div", "", "save-copy-actions");
  status.setAttribute("role", "status");
  row.append(pick, read);
  const open = text => {
    status.textContent = "";
    try {
      if (!text.trim()) throw Error("Empty");
      if (text.length > maxBytes) throw Error("Save too large");
      accept(text);
    } catch (error) {
      console.warn("[import]", error.message);
      status.textContent = t("", "This is not a save this version can read. Copy the whole Response, starting with { and ending with }.",
        "讀不出存檔。請確認有複製到完整內容，開頭是 {、結尾是 }。");
    }
  };
  read.onclick = () => open(area.value);
  pick.onclick = () => file.click();
  file.onchange = async () => {
    const chosen = file.files[0];
    file.value = "";
    if (!chosen) return;
    if (chosen.size > maxBytes) { status.textContent = t("", "File too large.", "檔案太大。"); return; }
    open(await chosen.text());
  };
  panel.replaceChildren(lead, help, other, area, row, file, status);
}

/** 第二頁：勾選角色。apply(data) 收到併好的完整進度。 */
export function showForeignPreview(panel, text, { rules, current, describe, apply, t }) {
  const incoming = convert(readForeign(text), rules);
  if (!incoming.characters.length) throw Error("No usable characters");
  const mine = current["ro-survivors.characters.v1"] ?? [], owned = new Set(mine.map(c => c.id));
  let free = rules.maxCharacters - mine.length;
  const count = Object.values(incoming.cards).reduce((sum, n) => sum + n, 0);
  panel.replaceChildren(
    el("p", t("", "Choose the characters to add. Your current save is backed up first.", "勾選要加入的角色。匯入前會先自動備份目前進度。")));
  const list = el("div", "", "save-preview-characters"), boxes = [];
  for (const hero of incoming.characters) {
    const row = el("label", "", "save-foreign-row"), box = el("input"), again = owned.has(hero.id);
    box.type = "checkbox";
    box.value = hero.id;
    box.checked = !again && free-- > 0;
    row.append(box, ` ${hero.name} · ${describe(hero)} · Lv ${hero.level}`);
    if (again) row.append(el("small", t("", " Imported before. Ticking it overwrites that character.", "　已匯入過，勾選會用這份資料覆蓋那個角色"), "save-warning"));
    boxes.push(box);
    list.append(row);
  }
  const { skipped } = incoming, missing = [
    skipped.characters && t("", `${skipped.characters} characters`, `${skipped.characters} 個角色`),
    skipped.gear && t("", `${skipped.gear} gear pieces`, `${skipped.gear} 件裝備`),
    skipped.cards && t("", `${skipped.cards} cards`, `${skipped.cards} 張卡片`),
  ].filter(Boolean);
  panel.append(list, el("p", t("", `Shared by all characters: ${incoming.inventory.length} gear, ${count} cards, ${Object.keys(incoming.pets).length} pets.`,
    `一起帶入：裝備 ${incoming.inventory.length} 件、卡片 ${count} 張、寵物 ${Object.keys(incoming.pets).length} 隻。`)));
  if (missing.length) panel.append(el("p", t("", "Not available in this version, left out: ", "這個版本沒有、不會帶入：") + missing.join(t("", ", ", "、")), "save-note"));
  const status = el("p", "", "save-warning"), go = button(t("", "Back up and add", "備份並加入"), true);
  status.setAttribute("role", "status");
  go.id = "save-foreign-apply";
  const update = () => {
    const chosen = boxes.filter(box => box.checked), added = chosen.filter(box => !owned.has(box.value)).length;
    const full = mine.length + added > rules.maxCharacters;
    go.disabled = !chosen.length || full;
    status.textContent = full ? t("", `Up to ${rules.maxCharacters} characters in total.`, `角色最多 ${rules.maxCharacters} 個，請少勾幾個。`) : "";
  };
  list.onchange = update;
  go.onclick = () => {
    go.disabled = true;
    try {
      apply(merge(current, incoming, new Set(boxes.filter(box => box.checked).map(box => box.value)), rules.maxCharacters));
    } catch (error) {
      console.error("[import]", error);
      status.textContent = t("", "Could not add them. Nothing was changed.", "加入失敗，目前進度沒有變更。");
    }
  };
  panel.append(go, status);
  update();
}
