// 召喚王的戰場：單人、限時，只有那一關的主王，沒有小怪。用那一關原本的地圖與王的招式。
// 這場不存檔、不給經驗與一般掉落（isSkillTest 讓主程式略過進度存檔），獎勵由結算統一發，所以中途離開不會多拿或多扣。
import { practiceChoices } from "../../../standalone-skill-test.js";
import { SUMMON_TIME } from "./card-uses.js";

export const UPGRADES = 8; // 進場時每招先強化幾次；沒有小怪可以升級，所以直接給
const ENTER = 2, LEAVE = 1.6;

/** 只留地圖、音樂與主王數值，拿掉小怪、劇情與原本的出場時間。 */
export function summonScript(script, boss) {
  const { story, storyOnly, start, spawnAt, rare, guests, twin, throne, gate, events, ...rest } = script;
  return { ...rest, bosses: [], runLength: SUMMON_TIME, waves: [{ from: 0, to: SUMMON_TIME + 60, pool: [boss], perSecond: 0, maxAlive: 0 }] };
}

export function summonBattle(Game) {
  return class SummonBattle extends Game {
    get isSkillTest() { return true; }
    snapshot() { throw Error("Summon battles cannot be saved"); }
    recordHit() {}
    gainExp() {}
    collect() {}
    dropGem() {}
    dropPickup() {}
    dropMeat() {}
    spawnJewelPickup() {}
    tryOpenChest() {}
    zenyPayout() {}
    spawn() {}

    /** plan：{ boss, wager, skills } */
    prepare(plan) {
      this.plan = plan;
      this.result = null;
      this.localStageLoot = this.serverLoot = this.serverDrops = false;
      this.grantSkills(plan.skills);
      for (const weapon of this.weapons) if (weapon.id !== this.basicAttack) for (let i = 0; i < UPGRADES; i++) {
        const choices = practiceChoices(this, weapon);
        if (!choices.length) break;
        weapon.applyUpgrade(choices[i % choices.length].upgrade);
      }
      this.recomputeStats();
      this.hp = this.stats.maxHp;
      this.mvpUntil = SUMMON_TIME;
    }

    callBoss() {
      const at = this.time * 2 + Math.PI / 4, spot = [this.player.x + Math.cos(at) * 260, this.player.y + Math.sin(at) * 260];
      const [x, y] = this.walk?.nearestWalkable(...spot) ?? spot, boss = this.spawnBoss(this.plan.boss, x, y);
      if (!boss) return;
      const { hp, dmg } = this.plan.wager;
      boss.maxHp = boss.hp = Math.max(1, Math.round(boss.maxHp * hp * this.plan.ease));
      boss.damage = Math.round(boss.damage * dmg);
      this.called = boss;
    }

    /** 結束只算一次。why：win、dead、time、quit */
    finish(why) {
      if (this.result) return;
      if (this.called?.dead) why = "win"; // 王已經倒下，後來才倒地或離開也算贏
      this.result = why;
      this.releaseKeys();
      this.state = "over";
      this.onFinish(why);
    }

    step(dt) {
      super.step(dt);
      if (this.result || this.state !== "playing") return;
      if (this.player.dead) return this.finish("dead");
      if (!this.called) { if (this.time >= ENTER) this.callBoss(); return; }
      if (this.called.dead) {
        this.wonAt ??= this.time;
        if (this.time >= this.wonAt + LEAVE) this.finish("win");
      } else if (this.time >= SUMMON_TIME) this.finish("time");
    }
  };
}
