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
