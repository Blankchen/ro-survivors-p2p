// 同一場打越久越難：不選難度，每關都一樣開始，第三章起時間越晚敵人越難纏。打倒主王就過關，之後自己決定離開，還是留下來一波一波打。
//   第 1、2、3 波的強度與掉落就是 items/difficulty.js 的三級，第 4 波起敵人再逐波變強，掉落機率不再升。
// 標記是 difficulty.waves === 1；沒有標記的舊對局照舊規則打完。這裡只有規則與場上欄位的更新，不碰畫面。
import { applyLevel, dropLines, HELL, LEVELS, playLines } from "../items/difficulty.js";
import { pressureAt } from "../fairness.js";
import { chapterIndex } from "./chapters.js";

/** 秒：留下後多久頭目出場（加上打倒頭目的時間，一波大約兩分鐘）；組隊時隊長有多久可以決定。 */
export const GAP = 75, DECIDE = 20;
/** 第 4 波起每一波的血量與傷害再乘多少。場內每一波自己也會變強兩三成，要比它快，滿配才會有撐不住的一波。 */
export const STEP = 1.5;
/** 第三章起：幾秒後菁英變多、怪物混著來；幾秒後出場的小頭目多一招。337 剛好在各關頭目的出場時間之間，隊伍裡時鐘差一點也不會判斷不同。 */
export const MIXED = 180, HARDER = 337, ELITE_GAP = .7;
/** 提早叫主王：這一關打贏過、過了幾秒、這場升到幾級，而且場上沒有頭目。 */
export const CALL = Object.freeze({ from: 180, level: 30, delay: 4, late: 20 });
/** 每多撐過一波，結算的通貨石多算這麼多份。 */
const WAVE_SHARE = .2;

/** 單人與組隊的一般遠征才有。 */
export const hasWaves = game => game.difficulty?.waves === 1 && !game.challenge && !game.endless && !game.isStory && !game.glastStory && !game.raid && !game.pvp && !game.guildWar && !game.script?.season && !game.script?.arena;
const grown = game => hasWaves(game) && pressureAt(game.stageId) !== null;
export const waveLevel = n => Math.min(n, HELL);
export const waveScale = n => STEP ** Math.max(0, n - HELL);
const levelled = (difficulty, n) => applyLevel({ ...difficulty, level: waveLevel(n) });

// ───── 過關前 ─────
export const eliteGap = game => grown(game) && (game.waveNo > 0 || game.time >= MIXED) ? ELITE_GAP : 1;
/** 第一段只出這個時段原本的怪，之後才混在一起。mix 是整關的怪，沒有就是 null。 */
export const mobPool = (game, mix, own) => mix && !(grown(game) && !(game.waveNo > 0) && game.time < MIXED) ? mix : own;
/** 這隻頭目有沒有多一招、半血後換不換打法。早就在場上的小頭目看牠出場的時間，中途不會變。 */
export function bossMoves(game, enemy) {
  const { boss } = enemy.def, on = grown(game);
  return { extra: !!game.t3Boss || on && boss === "mini" && (enemy.bornAt ?? game.time) >= HARDER, form: !!game.bossForms || on && boss === "mvp" && chapterIndex(game.stageId) >= 3 };
}

// ───── 場上的狀態 ─────
/** game.waveNo：0 還沒過關或正在決定，n 是正在打（或剛打完）的第 n 波。game.waves 是其餘要記的。main 是原本那幾隻主王的代號，cap 是牠們的出場時間。 */
export function startWaves(game, { known = false } = {}) {
  if (!hasWaves(game)) return;
  const last = game.script.bosses.at(-1);
  if (!last) return;
  game.waveNo = 0;
  game.waves = { main: game.script.bosses.filter(b => b.t === last.t).map(({ id, paired }) => ({ id, ...paired ? { paired } : {} })), cap: last.t, known, cleared: false, called: 0, marks: null, bosses: null };
}
const LISTS = ["runLoot", "runCards", "runEggs", "runJewels", "runBalls"];
/** 決定留下時手上有多少東西，倒下時就回到這裡。 */
const marksOf = game => Object.fromEntries(LISTS.map(key => [key, game[key]?.length ?? 0]));
const scriptNow = game => game.time - (game.hostLag ?? 0);
/** 接下來要打的頭目換成這幾隻。 */
function setBosses(game, bosses, twin) {
  const { throne, keepWaves, ...script } = game.script, limit = 720;
  game.script = { ...script, bosses, climbLength: script.climbLength ?? script.runLength, runLength: Math.max(script.runLength, bosses[0].t + limit), ...twin ? { twin } : {} };
  game.nextBoss = 0; game.bossArena = false; game.waves.bosses = bosses;
}
/** 開始第 n 波。第 3 波起再多一隻別關的主王（script.waveTwin，關卡開始時就載好圖）。 */
export function enterWave(game, n, delay = GAP) {
  const { waves } = game, t = scriptNow(game) + delay, twin = n >= HELL ? game.script.waveTwin : null;
  game.waveNo = n;
  Object.assign(waves, { cleared: true, marks: marksOf(game) });
  Object.assign(game, { closeAt: -1, lootUntil: -1, mvpUntil: -1, meteorsOn: false, lullUntil: game.time + 2 });
  setBosses(game, [...twin ? [{ id: twin, t }] : [], ...waves.main.map(b => ({ ...b, t }))], twin);
  game.setDifficulty(levelled(game.difficulty, n));
}
/** 主王（或這一波的頭目）全倒了。 */
export function clearedNow(game) { if (hasWaves(game) && game.waves) game.waves.cleared = true; }
/** 收完東西後要不要問留不留。 */
export const canStay = game => hasWaves(game) && !!game.waves?.cleared && !game.player.dead;

// ───── 提早叫主王 ─────
export function canCall(game) {
  const { waves } = game;
  if (!hasWaves(game) || !waves?.known || waves.cleared || waves.called || game.waveNo > 0 || game.coop?.replica || game.player.dead) return false;
  if (game.script.throne || game.gate && !game.gate.crossed || game.time < CALL.from || game.level < CALL.level || scriptNow(game) > waves.cap - CALL.late) return false;
  return !game.bosses.some(b => !b.dead) && game.nextBoss <= game.script.bosses.length - waves.main.length;
}
/** 主王馬上出場，還沒出場的小頭目這一場不會再來。at 是叫的時間（組隊時由隊長告訴大家）。 */
export function callBoss(game, at = scriptNow(game)) {
  game.waves.called = Math.max(1, Math.round(at));
  setBosses(game, game.waves.main.map(b => ({ ...b, t: scriptNow(game) + CALL.delay })));
}
/** 提早叫出來的那隻主王，經驗與掉落照叫的時間打折：4 分半叫就是一半。之後每一波照給。 */
export const callShare = (game, enemy) => game.waves?.called && !game.waves.cleared && !(game.waveNo > 0) && (!enemy || enemy.def.boss === "mvp") ? Math.min(1, game.waves.called / game.waves.cap) : 1;

// ───── 結算 ─────
/**
 * 結束時整理結果：過關後怎麼結束都算過關，正在打的那一波沒打完就少掉那一波撿到的東西。
 * 傳回 { win, banked: 撐過幾波, lost: 少了幾件, fell }；沒有波次的對局傳回 null。難度跟著改成撐過的那一波，後面的獎勵照它算。
 */
export function settleWaves(game, win) {
  const { waves } = game;
  if (!hasWaves(game) || !waves) return null;
  if (!waves.cleared) return { win, banked: 0, lost: 0, fell: false };
  const done = win || !(game.waveNo > 0) || game.closeAt >= 0 || game.lootUntil >= 0, banked = done ? game.waveNo : game.waveNo - 1;
  let lost = 0;
  if (!done) for (const key of LISTS) if (Array.isArray(game[key]) && game[key].length > waves.marks[key]) { lost += game[key].length - waves.marks[key]; game[key] = game[key].slice(0, waves.marks[key]); }
  game.difficulty = levelled(game.difficulty, banked);
  return { win: true, banked, lost, fell: !done };
}
/** 手上正在冒險的東西有幾件。 */
export const atRisk = game => game.waveNo > 0 && game.waves?.marks ? LISTS.reduce((n, key) => n + Math.max(0, (game[key]?.length ?? 0) - game.waves.marks[key]), 0) : 0;
export const waveShare = banked => 1 + WAVE_SHARE * banked;
/** 撐過 banked 波時，結算掉聖物的機率：每一波各算一次。 */
export const waveRelic = banked => 1 - Array.from({ length: Math.max(0, banked) }, (_, i) => 1 - LEVELS[waveLevel(i + 1)].relic).reduce((a, b) => a * b, 1);

// ───── 存檔 ─────
export const captureWaves = game => hasWaves(game) && game.waves ? { waves: { ...game.waves, n: game.waveNo } } : {};
const isList = list => Array.isArray(list) && list.length > 0 && list.length <= 4 && list.every(b => typeof b?.id === "string" && Number.isFinite(b.t ?? 0));
/** 在還原難度與頭目之前呼叫。存檔不完整就照這一關原本的樣子重新開始算。 */
export function restoreWaves(game, saved) {
  if (saved?.difficulty?.waves !== 1) return;
  const { n = 0, ...waves } = saved.waves ?? {};
  if (!isList(waves.main) || !Number.isInteger(n) || n < 0 || !Number.isFinite(waves.cap) || n > 0 && !(isList(waves.bosses) && waves.marks)) return;
  game.waveNo = n;
  game.waves = { main: waves.main, cap: waves.cap, known: waves.known === true, cleared: waves.cleared === true, called: Number(waves.called) || 0, marks: waves.marks ?? null, bosses: null };
  if (isList(waves.bosses)) setBosses(game, waves.bosses, n >= HELL ? game.script.waveTwin : null);
}

/** 放棄一場還沒打完的存檔時入帳用：和場內結束一樣，正在打的那一波不算。沒有波次就原樣傳回。 */
export function settleSaved(saved) {
  if (saved?.difficulty?.waves !== 1 || !saved.waves) return { run: saved, win: false };
  const { n = 0, ...waves } = saved.waves, run = { ...saved, waves, waveNo: n, script: {}, closeAt: saved.closeAt ?? -1, lootUntil: -1 };
  return { run, win: settleWaves(run, false)?.win ?? false };
}

// ───── 說明 ─────
export const waveName = (n, text) => n > 0 ? text(`Wave ${n}`, `第 ${n} 波`, `Onda ${n}`) : text("Cleared", "過關", "Concluída");
/** 第 n 波怎麼打、掉什麼，一行一句。 */
export function waveLines(n, text, { tier, twin = "" } = {}) {
  const row = LEVELS[waveLevel(n)], more = n > HELL ? Math.round((waveScale(n) - 1) * 100) : 0;
  return {
    play: [...playLines(row, text, twin), ...more ? [text(`Enemies ${more}% stronger than wave ${HELL}`, `敵人比第 ${HELL} 波再強 ${more}%`, `Inimigos ${more}% mais fortes que na onda ${HELL}`)] : []],
    drops: dropLines(row, text, tier),
  };
}
