// 每週挑戰的文字：選關入口的說明與結算畫面。S 依（西、英、中、葡、日）取目前語言。
import { RULES, weekEnds } from "./weekly.js";

const escape = text => String(text).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export const clock = secs => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`;
export const weeklyTitle = S => S("Desafío semanal", "Weekly challenge", "每週挑戰", "Desafio semanal", "週間チャレンジ");
export const ruleNames = (challenge, S) => challenge.rules.map(id => S(...RULES[id].text));

function remaining(week, now, S) {
  const hours = Math.max(1, Math.ceil((weekEnds(week) - now) / 36e5)), days = Math.floor(hours / 24), h = hours % 24;
  return S(`Quedan ${days} d ${h} h`, `${days}d ${h}h left`, `剩 ${days} 天 ${h} 小時`, `Faltam ${days} d ${h} h`, `残り${days}日${h}時間`);
}

/** @param stage { name, levels, mvp, art } @param best 本週紀錄 @param locked 不能進場的原因 */
export function weeklyHtml(challenge, stage, best, locked, now, S) {
  const rows = challenge.rules.map(id => `<li data-rule="${id}"><b>${S(...RULES[id].text)}</b><span>${S(...RULES[id].note)}</span></li>`).join("");
  const record = best
    ? `${S("Mejor marca", "Personal best", "個人最佳", "Melhor marca", "自己ベスト")} <b>${clock(best.time)}</b>${best.name ? ` · ${escape(best.name)}` : ""}`
    : S("Aún sin superar esta semana", "Not cleared yet this week", "本週還沒通關", "Ainda não vencido nesta semana", "今週は未クリア");
  return `<div class="weekly">
    <div class="weekly-stage">${stage.art ? `<img src="${escape(stage.art)}" alt="">` : ""}<span><b>${escape(stage.name)}</b><small>Lv ${escape(stage.levels)} · MVP ${escape(stage.mvp)}</small></span></div>
    <ul class="weekly-rules">${rows}</ul>
    <p class="weekly-best">${record}</p>
    <p class="muted">${S("En solitario, con dificultad estándar", "Solo, at standard difficulty", "單人、標準難度", "Solo, na dificuldade padrão", "ソロ・標準難易度")} · ${remaining(challenge.week, now, S)}</p>
    ${locked ? `<p class="weekly-locked">${escape(locked)}</p>` : ""}</div>`;
}

/** 結算畫面的一格。result 是 recordClear 的結果，沒通關時為 null。 */
export function weeklyResultHtml(challenge, result, S) {
  const state = !result ? S("No superado", "Not cleared", "未通關", "Não vencido", "未クリア")
    : `${S("Mejor marca", "Personal best", "個人最佳", "Melhor marca", "自己ベスト")} <b>${clock(result.best)}</b>`;
  const fresh = result?.improved ? `<b class="weekly-new">${S("¡Nueva marca!", "New record!", "新紀錄！", "Novo recorde!", "新記録！")}</b>` : "";
  return `<section class="go-box weekly-result"><div class="go-box-title"><span>${weeklyTitle(S)}</span>${fresh}</div><p>${state}</p><small>${ruleNames(challenge, S).join("、")}</small></section>`;
}

export const abyssTitle = S => S("Abismo", "Abyss", "深淵", "Abismo", "深淵");
const floorName = (n, S) => S(`Piso ${n}`, `Floor ${n}`, `第 ${n} 層`, `Andar ${n}`, `${n} 層`);

/** @param stage { name, mvp, art, twin } @param info { top 能挑戰的最高層, loot 通貨石倍率 } @param locked 還沒開放的原因 */
export function abyssHtml(now, stage, record, { top, loot }, locked, S) {
  const twin = now.twin ? `<li><b>${S("Dos jefes", "Twin bosses", "雙王", "Dois chefes", "双王")}</b><span>${S(`También aparece ${escape(stage.twin)}`, `${escape(stage.twin)} joins the fight`, `「${escape(stage.twin)}」會一起出現`, `${escape(stage.twin)} também aparece`, `「${escape(stage.twin)}」も同時に出現`)}</span></li>` : "";
  const rows = twin + now.rules.map(id => `<li data-rule="${id}"><b>${S(...RULES[id].text)}</b><span>${S(...RULES[id].note)}</span></li>`).join("");
  const step = (n, off) => `<button type="button" class="ro-btn" data-abyss-step="${n}" ${off ? "disabled" : ""}>${n > 0 ? "+" : "−"}${Math.abs(n)}</button>`;
  return `<div class="weekly abyss">
    <div class="abyss-pick">${step(-5, now.floor <= 1)}${step(-1, now.floor <= 1)}<b>${floorName(now.floor, S)}</b>${step(1, now.floor >= top)}${step(5, now.floor >= top)}</div>
    <div class="weekly-stage">${stage.art ? `<img src="${escape(stage.art)}" alt="">` : ""}<span><b>${escape(stage.name)}</b><small>MVP ${escape(stage.mvp)}</small></span></div>
    ${rows ? `<ul class="weekly-rules">${rows}</ul>` : ""}
    <p>${S("Récord", "Best", "最高紀錄", "Recorde", "最高記録")} <b>${record?.best ? floorName(record.best, S) : "—"}</b> · ${S("Orbes", "Orbs", "通貨石", "Orbes", "オーブ")} ×${loot.toFixed(1)}</p>
    <p class="muted">${S("Partidas de unos 5 minutos. Cuanto antes caiga el jefe, más pisos saltas (hasta 3). Cada 5 pisos nuevos dan una reliquia que te falte.", "Runs take about 5 minutes. The faster the MVP falls, the more floors you skip (up to 3). Every 5 new floors give a relic you are missing.", "一場約 5 分鐘。主王倒得越快，一次跳越多層（最多 3 層）；每突破 5 層，送一件還沒收集到的聖物。", "Partidas de uns 5 minutos. Quanto antes o chefe cair, mais andares você pula (até 3). A cada 5 andares novos, uma relíquia que falta.", "1回約5分。MVPを早く倒すほど多く進み（最大3層）、5層ごとに未収集の聖遺物を獲得。")}</p>
    ${locked ? `<p class="weekly-locked">${escape(locked)}</p>` : ""}</div>`;
}
/** 結算畫面的一格。result 是 settle 的結果，沒通關時為 null。 */
export function abyssResultHtml(challenge, result, S) {
  const state = !result ? S("No superado", "Not cleared", "未通關", "Não vencido", "未クリア")
    : S(`+${result.up} pisos`, `+${result.up} floors`, `往上 ${result.up} 層`, `+${result.up} andares`, `${result.up} 層上昇`) + ` → <b>${floorName(result.record.next, S)}</b>`;
  const fresh = result?.improved ? `<b class="weekly-new">${S("¡Nueva marca!", "New record!", "新紀錄！", "Novo recorde!", "新記録！")}</b>` : "";
  return `<section class="go-box weekly-result"><div class="go-box-title"><span>${abyssTitle(S)} ${floorName(challenge.abyss, S)}</span>${fresh}</div><p>${state}</p></section>`;
}
/** 挑戰獎勵。list：[{ icon, name（已是 HTML）, count, relic }] */
export function rewardHtml(list, S) {
  if (!list.length) return "";
  return `<section class="go-box challenge-reward"><div class="go-box-title"><span>${S("Recompensa del desafío", "Challenge reward", "挑戰獎勵", "Recompensa do desafio", "挑戦報酬")}</span></div><div class="go-orb-list">${list.map(row => `<span><img src="${escape(row.icon)}" alt=""><span class="${row.relic ? "is-relic" : ""}">${row.name}</span>${row.count ? ` <b>+${row.count}</b>` : ""}</span>`).join("")}</div></section>`;
}
/** 聖物圖鑑。rows：[{ name, icon, found, fits, power, from: [{ stage, boss, open }] }] */
export function codexHtml(rows, S) {
  const found = rows.filter(row => row.found).length;
  return `<div class="codex"><p><b>${found}／${rows.length}</b> · ${S("Cada reliquia cae de dos MVP. Las que te faltan caen mucho más.", "Each relic drops from two MVPs. Ones you are missing drop far more often.", "每件聖物由兩隻主王掉落，還沒收集到的掉落率高很多。", "Cada relíquia cai de dois MVPs. As que faltam caem muito mais.", "各聖遺物は2体のMVPが落とす。未収集のものは出やすい。")}</p>
    ${[...rows].sort((a, b) => a.found - b.found || b.fits - a.fits).map(row => `<div class="codex-row${row.found ? " found" : ""}"><img src="${escape(row.icon)}" alt=""><div><b class="is-relic">${escape(row.name)}</b>${row.found ? " ✓" : ""}${row.fits ? "" : ` <small class="muted">${S("otra clase", "other class", "其他職業", "outra classe", "他職業")}</small>`}
      ${row.power ? `<small>${escape(row.power)}</small>` : ""}<small>${row.from.map(f => `${f.open ? "" : "🔒 "}${escape(f.boss)}（${escape(f.stage)}）`).join("、")}</small></div></div>`).join("")}</div>`;
}
