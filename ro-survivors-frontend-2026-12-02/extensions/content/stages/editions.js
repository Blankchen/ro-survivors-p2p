// 併掉的關卡：地圖和別關重複，所以不再單獨列出；牠們的小怪、小頭目與主王改在併入的關卡隨機輪替。
// 每場只換「誰出場」，節奏、地圖與強度都照併入的那一關，所以卡片與掉落照樣拿得到，難度不會忽高忽低。
// 關卡資料仍留著：舊存檔的進度、進行中的戰鬥與裝備來源都還會用到。
import { ORDER, progressAt } from "./chapters.js";

/** 併掉的關卡：into 是併入哪一關；reach 是原本順序裡，它前面最近一張還留著的關卡（舊紀錄打過它，進度就算走到那裡）。 */
export const RETIRED = Object.freeze({
  goblin_throne: { into: "goblin_camp", reach: "goblin_camp", same: true }, // 同樣是哥布靈王，而且牠的打法綁著王座那張圖，所以不輪替
  c2_glast: { into: "glast_heim", reach: "gl_prison1" },
  c4_biolab3: { into: "c4_biolab", reach: "c4_biolab" },
  c4f_dongzhi: { into: "c5f_frost" },
  c4f_newyear: { into: "c5f_lunar" },
  bd1_ma_buwaya: { into: "bd1_ma_fild", reach: "bd1_ma_fild" },
  bd1_ma_turtle: { into: "bd1_ma_fild", reach: "bd1_ma_fild" },
  bd1_lava_f1: { into: "c3_thor", reach: "bd1_ma_lake" },
  bd1_lava_b: { into: "c3_thor", reach: "bd1_ma_lake" },
  bd1_relic_f1: { into: "glast_heim", reach: "bd1_marsh_b" },
  bd1_phant_f1: { into: "c3_thanatos", reach: "bd1_relic_b" },
  bd1_phant_b: { into: "c3_thanatos", reach: "bd1_relic_b" },
});
export const isRetired = id => Object.hasOwn(RETIRED, id);
/** 這一關會輪到哪些併進來的班底。 */
export const guestsOf = id => Object.keys(RETIRED).filter(key => RETIRED[key].into === id && !RETIRED[key].same);

/** 打過併掉的關卡時，進度至少算到主線第幾關；沒打過就是 -1。 */
export const reachedAt = cleared => Math.max(-1, ...Object.entries(RETIRED).filter(([id, { reach }]) => reach && cleared(id)).map(([, { reach }]) => ORDER.indexOf(reach)));

/** 輪替要先走到原本的位置才會出現：第一次過關一定是原班底，後期的掉落也不會提早拿到。支線看併入的那一關打過沒有。 */
export const guestReady = (id, cleared) => RETIRED[id].reach ? progressAt(cleared) >= ORDER.indexOf(RETIRED[id].reach) : cleared(RETIRED[id].into);

const average = (monsters, pool, key) => pool.reduce((sum, id) => sum + monsters[id][key], 0) / pool.length;
const mobsOf = (script, monsters) => [...new Set(script.waves.flatMap(wave => wave.pool))].filter(id => monsters[id] && !monsters[id].boss);

/** 換上 guest 的班底：小怪逐波對應，平均強度貼齊 host；頭目照 host 的時間登場，數值用 host 同一順位的頭目。 */
export function buildEdition(host, guest, id, monsters) {
  const hostLast = host.bosses.length - 1, last = guest.bosses.length - 1, bossStats = {}, bossDmg = {}, mobStats = {};
  const bosses = guest.bosses.map((boss, i) => {
    // 主王對主王，小頭目按順位對小頭目。
    const slot = i === last ? hostLast : Math.max(0, Math.min(hostLast - 1, Math.round(i * (hostLast - 1) / Math.max(1, last - 1))));
    const like = host.bosses[slot].id, own = host.bossStats?.[like];
    const { level, damage, exp, hp } = { ...monsters[like], ...own };
    bossStats[boss.id] = { level, damage, exp, hp: own ? hp : Math.max(1, Math.round((host.bossHp?.[like] ?? hp) * .95)) };
    if (host.bossDmg?.[like]) bossDmg[boss.id] = host.bossDmg[like];
    return { id: boss.id, t: i === last ? host.bosses[hostLast].t : Math.min(boss.t, host.bosses[hostLast].t) };
  });
  const waves = host.waves.map((wave, i, all) => ({ ...wave, pool: guest.waves[Math.round(i * (guest.waves.length - 1) / Math.max(1, all.length - 1))].pool }));
  const mine = mobsOf(host, monsters), theirs = mobsOf(guest, monsters);
  const ratio = Object.fromEntries(["hp", "damage", "exp"].map(key => [key, average(monsters, mine, key) / average(monsters, theirs, key)]));
  for (const mob of new Set([...theirs, ...guest.summons ?? []])) if (monsters[mob] && !monsters[mob].boss) {
    mobStats[mob] = { level: monsters[mob].level };
    for (const key in ratio) mobStats[mob][key] = Math.max(1, Math.round(monsters[mob][key] * ratio[key]));
  }
  const { mobLevels, enemyLevels, bossHp, rareMob, guests, summons, ...rest } = host;
  const script = { ...rest, edition: id, waves, bosses, bossStats, bossDmg, mobStats, ...(guest.summons ? { summons: guest.summons } : {}) };
  // 只給畫面查原關卡用；不可列舉，載入圖集時才不會連原班底一起抓。
  return Object.defineProperty(script, "base", { value: host });
}

const hash = text => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
/**
 * 這一場由誰出場；null 是原班底。saved 是續玩的存檔（照存檔），seed 是隊伍這一場共用的代號（每位隊員算出來一樣）。
 */
export function pickEdition(id, { saved, seed, cleared = () => true, random = Math.random } = {}) {
  const list = [null, ...guestsOf(id).filter(guest => seed !== undefined || saved || guestReady(guest, cleared))];
  if (saved && seed === undefined) return list.includes(saved.edition) ? saved.edition ?? null : null;
  if (list.length === 1) return null;
  return list[seed === undefined ? Math.min(list.length - 1, Math.floor(random() * list.length)) : hash(`${id}:${seed}`) % list.length];
}

const lastOf = (scripts, id) => scripts[id]?.bosses.at(-1).id;
/** 過關紀錄一律記在併入的那一關：打倒輪替來的主王，等於打倒原本的主王。 */
export function creditedMvps(mvps, stage, scripts) {
  const guests = new Set(guestsOf(stage).map(id => lastOf(scripts, id)));
  return [...new Set((mvps ?? []).map(id => guests.has(id) ? lastOf(scripts, stage) : id))];
}
/** 打倒的是哪一批班底（給成就用）；同一隻主王的關卡也算，原班底是空的。 */
export const guestsBeaten = (mvps, stage, scripts) => Object.keys(RETIRED).filter(id => RETIRED[id].into === stage && mvps?.includes(lastOf(scripts, RETIRED[id].same ? stage : id)));
