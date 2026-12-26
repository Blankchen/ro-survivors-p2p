import { powerOf } from "./stages/chapters.js";

// 走位要有用：小怪近身攻擊有起手時間，離開就打不到；受傷後有短暫保護，不會同時被好幾隻疊著打。
export const SWING = Object.freeze({ windup: .5, reach: 26 });
export const GRACE = Object.freeze({ seconds: .7 });

/** 小怪碰到玩家：先揮擊，時間到了人還在旁邊才算打中。 */
export function swing(game, enemy) {
  game.schedule(SWING.windup, () => {
    const { player } = game;
    if (enemy.dead || enemy.removed || player.dead || enemy.stopped(game.time) || enemy.blindUntil > game.time || game.hiddenUntil > game.time) return;
    if (Math.hypot(player.x - enemy.x, player.y - enemy.y) < enemy.def.radius + SWING.reach) game.hurtPlayer(enemy.damage, enemy);
  });
}

/**
 * 保護時間內再受傷，只扣比前一下多出來的部分，所以被小怪輕輕碰一下不能拿來擋大招。
 * 對戰與討伐戰有自己的規則，不套用。
 */
export function afterGrace(game, loss) {
  if (game.pvp || game.raid || !(loss > 0)) return loss;
  if (game.graceUntil > game.time) {
    const extra = Math.max(0, loss - game.graceLoss);
    if (extra) game.graceLoss = loss;
    return extra;
  }
  game.graceUntil = game.time + GRACE.seconds;
  game.graceLoss = loss;
  return loss;
}

/** 好幾隻首領同時在場時輪流出招，預告才看得完。討伐戰有自己的節奏，不套用。 */
export const TURN = 2.4;
const turns = new WeakMap();
export function waitsTurn(game, boss) {
  const last = turns.get(game);
  return !game.raid && !!last && last.boss !== boss && !last.boss.dead && game.time - last.at < TURN && game.time >= last.at;
}
export function tookTurn(game, boss) { turns.set(game, { boss, at: game.time }); }

/** 裝備分數剛達到門檻的角色也要撐得住：後段關卡的怪物傷害打折。第四章起改看章節的難度表。 */
export const damageEase = (gsMin, stage) => powerOf(stage)?.dmg ?? (gsMin >= 1000 ? .55 : gsMin >= 490 ? .65 : 1);

/** 這幾關另外調低：剛到這裡的角色（特別是單體傷害低的法師）原本在時限內打不完主王；深淵之湖有三隻頭目，單人也要打得完。 */
const STAGE_BOSS_EASE = Object.freeze({ sunken: .6, byalan: .35, payon_cave: .2, abyss_03: .5 });

/** 剛達到門檻的角色要能在時限內打倒主王：斐揚洞穴（165）以後的頭目血量打折，更前面的本來就夠快。 */
/** 第四章起改看章節的難度表：主王要靠配裝才來得及在時限內打倒，小頭目加得比較少。 */
export const bossHpEase = (gsMin, stage, mini = false) => powerOf(stage)?.[mini ? "mini" : "mvp"] ?? STAGE_BOSS_EASE[stage] ?? (gsMin >= 165 ? .6 : 1);

/** 打主王的時限（秒）在關卡原本的設定上再多給一段；時間到仍會下隕石。 */
export const BOSS_EXTRA_SECONDS = 120;
export const bossTime = seconds => seconds + BOSS_EXTRA_SECONDS;
