// 遊戲文字依語言分檔（build/lang/<語言>.js）。開站時 index.html 先排好玩家的語言；這裡負責查詢，以及切換時再載另一種。
// 西班牙文是程式裡的原文，沒有檔案。
const FILES = Object.freeze(["en", "ja", "pt-BR", "zh-TW"]), NONE = Object.freeze({}), loading = new Map();
const packs = () => globalThis.roLang ?? NONE;
/** 不用載（西班牙文、沒有檔案的語言）也算有。 */
export const hasLang = lang => !FILES.includes(lang) || !!packs()[lang];
/** 原文 → 這個語言；西班牙文是 null。還沒載到時給空的，先顯示原文，不會是空字。 */
export const langText = lang => FILES.includes(lang) ? packs()[lang]?.text ?? NONE : null;
/** 這個語言沒有的句子的英文版。 */
export const langRest = lang => packs()[lang]?.rest ?? NONE;
const attempt = (lang, again) => new Promise(done => {
  const script = document.createElement("script");
  script.src = new URL(`../build/lang/${lang}.js${again ? "?again=" + Date.now() : ""}`, import.meta.url).href;
  script.onload = () => { script.remove(); done(hasLang(lang)); };
  script.onerror = () => { script.remove(); done(false); };
  document.head.append(script);
});
/** 載一種語言，失敗再試一次。回傳有沒有載到。 */
export function loadLang(lang) {
  if (hasLang(lang)) return Promise.resolve(true);
  if (!globalThis.document?.head) return Promise.resolve(false); // 在 Node 裡讀資料的測試與腳本用不到文字
  if (!loading.has(lang)) loading.set(lang, attempt(lang).then(ok => ok || attempt(lang, true)).finally(() => loading.delete(lang)));
  return loading.get(lang);
}
