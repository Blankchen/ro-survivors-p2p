// 主程式與「套裝／卡片特殊能力」之間的接點。主程式在載入時就把下面的函式掛好；
// 規則與執行程式由 ./index.js 稍後才載入。還沒載入、停用（?nomod=sets）或沒有任何生效的規則時，全部不做事。
let engine = null;
const reported = new Set();
export const errors = [];

export function activate(next) { engine = next; }
// 開戰前等規則載入，否則網路慢時整場都沒有套裝效果。最多等 8 秒，載入失敗也照常開戰。
let loading = Promise.resolve();
export function loadingRules(promise) { loading = Promise.resolve(promise).catch(() => {}); return promise; }
export const contentReady = (limit = 8000) => Promise.race([loading, new Promise(done => setTimeout(done, limit))]);
export const contentSets = () => engine;

// 規則出錯只影響這個效果，不能讓戰鬥停下來。同一個錯誤只回報一次。
function guarded(name, fallback, run) {
  if (!engine) return fallback;
  try { return run(engine); } catch (error) {
    const key = `${name}:${error?.message}`;
    if (!reported.has(key)) { reported.add(key); errors.push(key); console.error("[content-sets]", name, error); }
    return fallback;
  }
}

// equipped：[{ item: 裝備 ID, cards: [卡片 ID] }]。沒有任何規則生效時傳回 null。
export const contentActive = equipped => guarded("resolve", null, e => e.resolve(equipped));
export const contentStats = (stats, active) => { if (active) guarded("stats", undefined, e => e.applyStats(stats, active)); };
export const contentDodge = game => guarded("dodge", undefined, e => e.dodge(game));
export const contentCrit = (game, enemy, damage, hit) => guarded("crit", undefined, e => e.crit(game, enemy, damage, hit));
export const contentCapture = game => guarded("capture", {}, e => e.capture(game));
export const contentRestore = (game, saved) => guarded("restore", undefined, e => e.restore(game, saved));
// 說明視窗：卡片能力的文字、裝備所屬套裝的件數與效果。
export const contentCardHtml = id => guarded("card text", "", e => e.cardHtml(id));
export const contentItemHtml = (item, character, equipped) => guarded("set text", "", e => e.itemHtml(item, character, equipped));

// 套裝總覽。規則還沒載入時傳回 null。
export const contentOverview = (worn, bag, known) => guarded("overview", null, e => {
  const rows = e.overview(worn, bag, known);
  return { live: e.liveSets(rows), html: (tab, view, open) => e.overviewHtml(rows, tab, view, open) };
});

// 主程式會檢查掛鉤數量有沒有在開機後變多，所以掛鉤必須在載入時就全部掛上。
export function installContentSets(hooks, fx) {
  hooks.damageMult.push((game, enemy, hit) => guarded("damageMult", 1, e => e.damageMult(game, enemy, hit)));
  hooks.hit.push((game, enemy, damage, hit) => guarded("hit", undefined, e => e.hit(game, enemy, damage, hit)));
  hooks.kill.push((game, enemy) => guarded("kill", undefined, e => e.kill(game, enemy)));
  hooks.cast.push((game, weapon) => guarded("cast", undefined, e => e.cast(game, weapon)));
  hooks.tick.push((game, dt) => guarded("tick", undefined, e => e.tick(game, dt, fx)));
  hooks.hurt.push((game, damage, attacker) => guarded("hurt", damage, e => e.hurt(game, damage, attacker)));
}
