// 場內轉職：每一場都從一轉的招式選起，升到指定等級再二轉、三轉，招式一招一招拿到。純邏輯，不匯入主程式。
// 星盤點亮的招式是「這個流派最後會有的招」；點亮的一轉技能太少時，開頭先借幾招同職業的一轉技能來用。
// 進度全部從身上的招式推算，續玩時不必另外記；只有「還欠幾次選招」（owed）要存。
import { TREES } from "./tree/data.js";
import { fullPower } from "./tree/effects.js";
import { skillsInRule } from "./jobs/rules.js";

/** 對戰、公會戰、世界王、討伐與無盡有自己的升級規則，維持一開場就帶齊。 */
export const usesRunCards = game => !!game.loadout?.lit?.length && !game.pvp && !game.guildWar && !game.endless && !game.wbRun && !game.raid && !game.isStory && !game.isSkillTest;

/** 第 5 級起每 4 級拿一招，和戰場卡（3、7、11…）錯開。 */
export const SKILL_FIRST = 5, SKILL_EVERY = 4;
export const isSkillLevel = level => level >= SKILL_FIRST && (level - SKILL_FIRST) % SKILL_EVERY === 0;
/** 幾級轉職，依職業有幾階；第一個數字是開場。 */
export const PROMOTE = Object.freeze({ 2: [1, 13], 3: [1, 9, 17] });
/** 幾級選這一場的流派：三階職業在二轉時，兩階職業在拿第三招時。 */
export const DIRECTION = Object.freeze({ 2: 5, 3: 9 });
/** 一轉階段至少要有幾招。 */
const FIRST_SKILLS = 2;

let kit = null;
export const installRunJobs = parts => { kit = parts; };
const say = (zh, en) => kit ? kit.text(en, zh) : zh;

const treeOf = game => usesRunCards(game) ? TREES[game.stats?.ext?.trait] : undefined;
const tiersOf = new WeakMap();
function tierOf(tree, id) {
  if (!tiersOf.has(tree)) tiersOf.set(tree, new Map(tree.skills.map(row => [row[2], row[1]])));
  return tiersOf.get(tree).get(id) ?? 0;
}
/** 這一階有技能的階段數；忍者、槍手與超級初心者只有兩階。 */
const stagesOf = tree => tree.tiers.length;
export const treeTiers = id => TREES[id] ? stagesOf(TREES[id]) : 0;
export const stageAt = (tree, level) => PROMOTE[stagesOf(tree)].filter(from => level >= from).length;

const carried = game => (game.weapons ?? []).map(w => w.id).filter(id => id !== game.basicAttack);
const attack = id => !!kit?.skills[id]?.create && !["buff", "orbit"].includes(kit.skills[id].type);
/** 身上的招式：點亮的排前面（投入最多的是主招），借來的排後面。 */
export function ownSkills(game) {
  if (!treeOf(game)) return game.loadout.lit;
  const have = carried(game), { lit } = game.loadout;
  return [...lit.filter(id => have.includes(id)), ...have.filter(id => !lit.includes(id))];
}
const borrowed = game => treeOf(game) ? carried(game).filter(id => !game.loadout.lit.includes(id)) : [];
/** 技能格數：點亮的加上借來的；不是星盤職業傳回 0。 */
export const runSlots = game => game.loadout?.lit?.length ? game.loadout.lit.length + borrowed(game).length : 0;

/** 可以借的招式：同一階、拿得到、武器用得了、會造成傷害的攻擊招。 */
function lendable(game, tree, stage) {
  const { weapon, shield } = game.loadout, list = tree.skills.filter(row => row[1] === stage && row[3].includes("d") && !/^(third|advanced)_/.test(row[2])).map(row => row[2]).filter(id => attack(id) && !carried(game).includes(id));
  const fits = list.filter(id => { const s = kit.skills[id]; return !(s.needsShield && !shield) && !(s.weapons && !s.weapons.includes(weapon?.wtype ?? "")); });
  return fits.length ? fits : list;
}
const solo = game => !!game.stats.ext.cores?.has("solo");
/** 現在可以拿的招式。 */
export function openSkills(game, level = game.level) {
  const tree = treeOf(game);
  if (!tree) return [];
  const stage = stageAt(tree, level), have = carried(game), here = have.filter(id => tierOf(tree, id) === stage).length;
  const open = game.loadout.lit.filter(id => !have.includes(id) && tierOf(tree, id) <= stage);
  // 獨奏一次只有一招，每次轉職換一招；主招到手後就不再換。
  if (solo(game) && (here || have.some(id => game.loadout.lit.includes(id)))) return [];
  // 開頭要有得選：點亮的一轉技能不夠三招時，把可以借的也擺上來。
  if (stage === 1 && !solo(game) && here < FIRST_SKILLS && open.length < 3) return [...open, ...lendable(game, tree, stage).filter(id => !open.includes(id))];
  if (open.length) return open;
  return here < 1 ? lendable(game, tree, stage) : [];
}

// ───── 選招 ─────
const debts = new WeakMap();
export const owedSkills = game => debts.get(game) ?? 0;
export const setOwed = (game, n) => debts.set(game, n);
const cardFor = id => ({ id, rank: 1, isNew: true, rarity: 0, power: 1 });
export const isSkillCard = (game, card) => !!card?.isNew && !!treeOf(game) && !!tierOf(treeOf(game), card.id);
/** 輪到選招時的卡片；沒有就傳回空的。 */
export function rollSkillCards(game, n = 3) {
  if (pathOf(game).due) return pathCards(game, n);
  if (!owedSkills(game)) return [];
  const all = openSkills(game), out = [];
  if (!all.length) setOwed(game, 0);
  // 流派的招式一定先擺出來，剩下的位置才放借用的。
  for (const own of [true, false]) for (const list = all.filter(id => game.loadout.lit.includes(id) === own).map(cardFor); list.length && out.length < n;) out.push(game.takeChoice(list));
  return out;
}
export function learnSkill(game, id) {
  setOwed(game, Math.max(0, owedSkills(game) - 1));
  if (carried(game).includes(id)) return;
  const others = game.weapons.filter(w => w.id !== game.basicAttack);
  if (solo(game)) {
    for (const w of others) w.destroy?.(game);
    game.weapons = game.weapons.filter(w => !others.includes(w));
    game.slots = game.slots.filter(key => !others.some(w => w.id === key));
  }
  game.addWeapon(id);
  // 晚拿到的招式直接跟上目前的強化程度，不會一拿到就落後。
  const made = game.weapons.find(w => w.id === id), goal = others.length ? Math.ceil(others.reduce((sum, w) => sum + w.rank, 0) / others.length) : 1;
  while (made && made.rank < goal) { const up = made.rollUpgrade(game); if (!up) break; made.applyUpgrade(up); }
  game.recomputeStats();
}

// ───── 選流派 ─────
// 換流派只換這一場的星盤，存檔裡的不動。主程式的 wardrobe 提供 game.paths：{ own, list, take(key) }。
const paths = new WeakMap();
const pathOf = game => { if (!paths.has(game)) paths.set(game, { key: null, due: false }); return paths.get(game); };
const PATH = "path:";
export const isPathCard = card => typeof card?.id === "string" && card.id.startsWith(PATH);
/** 自己的星盤一定在第一張，其他流派抽兩個，重抽可以換。 */
function pathCards(game, n) {
  const others = game.paths.list.map(r => ({ id: PATH + r.key, rank: 1, isNew: false, rarity: 1 })), out = [{ id: PATH, rank: 1, isNew: false, rarity: 3 }];
  while (others.length && out.length < n) out.push(game.takeChoice(others));
  return out;
}
export function takePath(game, card) {
  const path = pathOf(game), key = card.id.slice(PATH.length);
  path.due = false;
  if (key && game.paths?.take(key)) { path.key = key; game.recomputeStats(); }
  // 接著選招；只剩一招可拿就直接給。
  const open = openSkills(game);
  if (!owedSkills(game) || open.length > 1) return;
  if (open.length) learnSkill(game, open[0]); else setOwed(game, 0);
  game.pendingLevelUps--;
}
export function pathCardView(game, card) {
  const key = card.id.slice(PATH.length), tree = treeOf(game), own = !key, route = own ? game.paths.own : tree.routes.find(r => r.key === key);
  const lit = own ? game.loadout.lit : route.targets.map(id => id.replace(/\.\w$/, "")), main = lit[0];
  return { icon: kit.icon(kit.skills[main]?.icon) ?? "", badge: own ? say("你的星盤", "Your chart") : say(route.use[0], route.use[1]), name: route ? say(route.zh, route.en) : say("自訂流派", "Custom build"),
    sub: own ? say("照你點好的打", "Play the chart you set") : say("這一場改走這條", "Switch for this run"), lines: [...route ? [say(route.play[0], route.play[1])] : [], `<small>${lit.map(id => nameOf(game, id)).join(say("、", ", "))}</small>`] };
}
/** 存檔用：選過的流派與是否還沒選。 */
export const savedPath = game => { const { key, due } = pathOf(game); return { ...key ? { path: key } : {}, ...due ? { pathDue: true } : {} }; };
/** 要在還原招式之前呼叫，換過流派的招式才認得。 */
export function restorePath(game, saved) {
  const path = pathOf(game);
  if (typeof saved?.path === "string" && game.paths?.take(saved.path)) { path.key = saved.path; game.recomputeStats(); }
  path.due = saved?.pathDue === true && !!game.paths?.list.length;
}
/** 可以改走的流派：扣掉和自己的星盤最像的那一條。 */
export function otherPaths(tree, lit, ownKey) {
  const like = r => r.key === ownKey ? 99 : r.targets.filter(id => lit.includes(id.replace(/\.\w$/, ""))).length, near = [...tree.routes].sort((a, b) => like(b) - like(a))[0];
  return tree.routes.filter(r => r !== near);
}
/** 重抽也換不出別的卡。 */
export const fixedHand = (game, cards) => isSkillCard(game, cards?.[0]) && openSkills(game).length <= cards.length || isPathCard(cards?.[0]) && (game.paths?.list.length ?? 0) < cards.length;

// ───── 進場與轉職 ─────
/** 換上那一階的外觀與職業名稱（主程式的 wardrobe）。 */
const dress = (game, stage) => { const [zh, en] = treeOf(game).tiers[stage - 1]; game.dressStage?.(stage, say(zh, en).split(/[・·]/).pop().trim()); };
/** 開場選兩招（獨奏一招）；不適用的模式傳回 false，照舊一次帶齊。 */
export function beginRun(game) {
  if (!openSkills(game).length) return false;
  dress(game, 1);
  let open;
  // 只有一招可拿就直接給，不用選。
  while ((open = openSkills(game)).length === 1) learnSkill(game, open[0]);
  if (!open.length) return true;
  const picks = solo(game) || open.length < 3 ? 1 : Math.max(1, FIRST_SKILLS - carried(game).length);
  setOwed(game, picks);
  game.pendingLevelUps += picks;
  // 開場演出還沒結束就再等一下。
  const ask = () => { if (!owedSkills(game) || game.pendingLevelUps <= 0 || game.state === "levelup") return; if (game.state === "playing") game.openLevelUp(); else game.schedule(.4, ask); };
  game.schedule(.4, ask);
  return true;
}
/** 續玩時換回目前階段的外觀。 */
export function resumeRun(game) { const tree = treeOf(game); if (tree) dress(game, stageAt(tree, game.level)); }
/** 升到 level 級：剛好轉職就公告，輪到拿招就給。傳回 "wait" 要停下來選、"done" 已經直接給了、null 這一級沒有招式。 */
export function reachLevel(game, level) {
  const tree = treeOf(game);
  if (!tree) return null;
  const stage = stageAt(tree, level);
  if (stage > 1 && PROMOTE[stagesOf(tree)][stage - 1] === level) {
    const [zh, en] = tree.tiers[stage - 1];
    game.events?.onAnnounce?.(say(`轉職！${zh}`, `Job change! ${en}`));
    kit?.ring?.(game, { x: game.player.x, y: game.player.y }, 170, 0xffe08a, 700);
    dress(game, stage);
  }
  if (!isSkillLevel(level)) return null;
  if (level === DIRECTION[stagesOf(tree)] && game.paths?.list.length) {
    // 先選流派，緊接著選那個流派的招式，所以多欠一次。
    pathOf(game).due = true;
    game.pendingLevelUps++;
    setOwed(game, owedSkills(game) + 1);
    return "wait";
  }
  if (owedSkills(game)) { setOwed(game, owedSkills(game) + 1); return "wait"; }
  const open = openSkills(game, level);
  if (!open.length) return null;
  if (open.length > 1) { setOwed(game, 1); return "wait"; }
  learnSkill(game, open[0]);
  game.events?.onAnnounce?.(say(`學會「${nameOf(game, open[0])}」`, `Learned ${nameOf(game, open[0])}`));
  return "done";
}
const nameOf = (game, id) => game.skillDef?.(id)?.name ?? kit?.skills[id]?.name ?? id;

/** 自動強化只給流派的招式；一招都還沒有時才給借來的。 */
export function growable(game, cards) {
  const own = treeOf(game) ? cards.filter(card => game.loadout.lit.includes(card.id)) : [];
  return own.length ? own : cards;
}

// ───── 能力 ─────
const swaps = new WeakMap();
const swap = (rule, main) => {
  const kept = swaps.get(rule);
  if (kept?.owner === main) return kept;
  const next = Object.assign(rule.map(x => x === rule.owner ? main : x), { owner: main, core: true });
  swaps.set(rule, next);
  return next;
};
/** 還沒學到的招式先不發動它的連動；借來的招式給它點滿時的威力。 */
export function applyRunJobs(game, stats) {
  const tree = usesRunCards(game) ? TREES[stats.ext.trait] : undefined;
  if (!tree || !game.weapons) return;
  const have = carried(game), stage = stageAt(tree, game.level ?? 1), { lit } = game.loadout, lent = have.filter(id => !lit.includes(id));
  if (lit.some(id => !have.includes(id))) {
    const main = [...lit.filter(id => have.includes(id)), ...lent].find(attack), missing = id => lit.includes(id) && !have.includes(id);
    stats.ext.rules = (stats.ext.rules ?? []).flatMap(rule => {
      if (rule.core && rule.owner) return main ? [rule.owner === main ? rule : swap(rule, main)] : [];
      return missing(rule.owner) || skillsInRule(rule).some(id => tierOf(tree, id) > stage) ? [] : [rule];
    });
  }
  if (lent.length) stats.ext.styleMore = new Map([...stats.ext.styleMore ?? [], ...lent.map(id => [id, fullPower(id, "a", stats.ext.trait)])]);
}

// ───── 選招畫面 ─────
/** 標題與說明；不是選招時傳回 null。 */
export function skillPickHead(game, cards) {
  if (isPathCard(cards?.[0])) { const tree = treeOf(game), [zh, en] = tree.tiers[stageAt(tree, game.level) - 1]; return { title: say(zh, en), gain: "", subtitle: say("選這一場要走的流派", "Choose your build for this run") }; }
  if (!isSkillCard(game, cards?.[0])) return null;
  const tree = treeOf(game), stage = stageAt(tree, game.level), at = PROMOTE[stagesOf(tree)], [zh, en] = tree.tiers[stage - 1], next = at[stage];
  return { title: say(zh, en), gain: next ? say(`Lv ${next} 轉職：${tree.tiers[stage][0]}`, `Next job at Lv ${next}: ${tree.tiers[stage][1]}`) : "", subtitle: carried(game).length ? say("再學一招", "Learn another skill") : say("選第一招", "Pick your first skill") };
}
export const skillNote = (game, card) => !isSkillCard(game, card) ? "" : `<small>${game.loadout.lit.includes(card.id) ? say("你的星盤流派", "From your star chart") : say("這一場借用", "Borrowed for this run")}</small>`;
