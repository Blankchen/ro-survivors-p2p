// A mercenary on a solo expedition: moves, fights and supports the player.
// Monsters ignore it: nothing here ever takes damage.
// `kit` is what the engine lends (see mercenaryKit in the main module).
import {
  KINDS, BAND, FIELD, AID_EVERY,
  mercenaryOf, levelGrowth, bandFor, adjustPower, limitHit, fieldOf, chooseTarget, restoreState,
} from "./rules.js";
import { mercenaryLook, loadStyle } from "./look.js";
import { shot } from "./fx.js";
import { AIDS, aidSkill } from "./hooks.js";

const SOURCE = "mercenary";
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

class Mercenary {
  constructor(game, hero, kit, avatar, stats, saved) {
    const merc = mercenaryOf(hero), state = restoreState(saved);
    Object.assign(this, { game, hero, kit, avatar, stats, kind: KINDS[merc.kind], stance: saved?.stance === "hunt" || saved?.stance === "guard" ? saved.stance : merc.stance });
    Object.assign(this, { aidIn: state.aidIn, power: state.power, aid: AIDS[merc.kind] });
    this.band = bandFor(merc.kind, stats.damageMult / Math.max(.01, kit.stats(hero).damageMult));
    this.attackIn = .5; this.skillIn = 3; this.checkIn = BAND.every; this.stuck = 0;
    this.dealt = this.played = 0; this.seen = this.totals();
    this.level = 0; this.grow();
    const near = state.x !== null && Math.hypot(state.x - game.player.x, state.y - game.player.y) < FIELD.lost;
    this.place(...near ? [state.x, state.y] : this.beside());
    game.entityLayer.addChild(avatar.view);
    this.mountHud();
  }

  // --- state ---
  grow() {
    if (this.level === this.game.level) return;
    this.level = this.game.level;
    this.base = this.stats.damageMult * levelGrowth(this.level);
  }
  totals() {
    let player = 0, own = 0;
    for (const [source, parts] of this.game.dmgLog) for (const amount of parts.values()) source === SOURCE ? own += amount : player += amount;
    return { player, own };
  }
  // Follow what the player really deals, looking back about fifteen seconds.
  balance() {
    const now = this.totals();
    this.played = this.played * BAND.keep + now.player - this.seen.player;
    this.dealt = this.dealt * BAND.keep + now.own - this.seen.own;
    this.seen = now;
    if (this.game.time > BAND.warmup) this.power = adjustPower(this.power, this.played, this.dealt, this.band);
  }
  // How much more it may deal right now before it would leave the band.
  budget() {
    const now = this.totals();
    return this.band[1] * (this.played + now.player - this.seen.player) - (this.dealt + now.own - this.seen.own);
  }
  snapshot() {
    return { mercenary: { aidIn: Math.max(0, Math.round(this.aidIn * 10) / 10), power: this.power,
      x: Math.round(this.avatar.x), y: Math.round(this.avatar.y), stance: this.stance } };
  }
  setStance(stance) {
    if (this.stance === stance) return;
    this.stance = stance;
    this.path = this.target = null;
    if (this.hero.mercenary) this.hero.mercenary.stance = stance;
    this.kit.saveStance(this.hero.id, stance);
    this.renderHud();
  }

  // --- movement ---
  walkable(x, y) {
    const { walk, bounds } = this.game;
    return walk ? walk.nearestWalkable(x, y) : [clamp(x, bounds.x0, bounds.x1), clamp(y, bounds.y0, bounds.y1)];
  }
  beside() {
    const { player } = this.game;
    // Facing is a raw offset while the player attacks, so only its direction is used.
    const x = player.facingX || 0, y = player.facingY || 1, length = Math.hypot(x, y);
    return this.walkable(player.x - x / length * 50 + 34, player.y - y / length * 30 + 22);
  }
  place(x, y) {
    this.avatar.x = x;
    this.avatar.y = y;
    this.path = null;
    this.stuck = 0;
  }
  // The player was moved to another part of the map.
  arrive() { this.target = null; this.place(...this.beside()); }
  clear(x, y) { return !this.game.walk || this.game.walk.lineClear(this.avatar.x, this.avatar.y, x, y); }
  // One step towards a point, around walls. Returns the direction walked.
  walkTo(x, y, dt, hurry) {
    const { avatar, game } = this;
    let goal = { x, y };
    if (!this.clear(x, y)) {
      this.pathIn = (this.pathIn ?? 0) - dt;
      if (!this.path?.length || this.pathIn <= 0) {
        this.pathIn = .6;
        this.path = game.walk.pathTo(avatar.x, avatar.y, ...game.walk.nearestWalkable(x, y));
      }
      while (this.path?.length > 1 && Math.hypot(this.path[0].x - avatar.x, this.path[0].y - avatar.y) < 8) this.path.shift();
      if (this.path?.length) goal = this.path[0];
    } else this.path = null;
    const dx = goal.x - avatar.x, dy = goal.y - avatar.y, far = Math.hypot(dx, dy);
    if (far < 2) return [0, 0];
    const step = Math.min(far, this.kit.speed * clamp(this.stats.speedMult, .8, 1.6) * (hurry ? 1.35 : 1) * dt);
    const next = [avatar.x + dx / far * step, avatar.y + dy / far * step];
    const [nx, ny] = game.walk ? game.walk.resolveSwept(avatar.x, avatar.y, ...next) : this.walkable(...next);
    this.stuck = Math.hypot(nx - avatar.x, ny - avatar.y) < step * .2 ? this.stuck + dt : 0;
    avatar.x = nx; avatar.y = ny;
    return [dx / far, dy / far];
  }

  update(dt) {
    const { game, avatar, kit } = this, { player } = game;
    if (game.timeStopUntil > game.time) return;
    this.grow();
    if ((this.checkIn -= dt) <= 0) { this.checkIn += BAND.every; this.balance(); }
    this.attackIn -= dt; this.skillIn -= dt;
    const away = Math.hypot(player.x - avatar.x, player.y - avatar.y);
    if (away > FIELD.lost || this.stuck > 3) { this.puff(); this.place(...this.beside()); this.puff(); }

    const field = fieldOf(this.stance, game.hp / game.stats.maxHp);
    // A hunter that ran out of its field first comes back to the player.
    if (away > field.leash + 60) this.returning = true;
    else if (away < field.leash * .6) this.returning = false;
    if ((this.lookIn = (this.lookIn ?? 0) - dt) <= 0 || !this.target || this.target.dead || this.target.removed) {
      this.lookIn = .25;
      const from = this.stance === "hunt" ? avatar : player;
      this.target = player.dead ? null : chooseTarget(this.stance, game.enemiesInRadius(from.x, from.y, field.search), player, avatar, field);
    }
    let move = [0, 0];
    const target = this.returning ? null : this.target;
    if (target) {
      const gap = Math.hypot(target.x - avatar.x, target.y - avatar.y), reach = this.kind.range + target.def.radius * .5;
      const sees = this.clear(target.x, target.y);
      // A guard shoots from the player's side; a hunter closes in.
      if (gap > reach * (this.stance === "hunt" && this.kind.range > 200 ? .5 : .9) || !sees) move = this.walkTo(target.x, target.y, dt, false);
      if (gap <= reach && sees && this.attackIn <= 0) { move = [0, 0]; this.attack(target); }
    } else if (away > field.rest || this.returning) move = this.walkTo(...this.beside(), dt, away > 200);
    this.support(dt);
    avatar.update(dt, ...move);
    this.drawAid();
  }

  // --- fighting ---
  attack(target) {
    const { avatar, kind, kit, game } = this;
    avatar.facingX = target.x - avatar.x; avatar.facingY = target.y - avatar.y;
    this.attackIn = kind.cd / (1 + clamp(this.stats.haste, 0, 2));
    if (kind.skill && this.skillIn <= 0) return this.skill(target);
    avatar.attack();
    const land = () => {
      if (target.dead || target.removed) return;
      this.strike(target, kind.dmg, "普通攻擊");
      if (kind.splash) for (const other of game.enemiesInRadius(target.x, target.y, kind.splash * this.stats.areaMult))
        if (other !== target) this.strike(other, kind.dmg * .5, "普通攻擊");
      game.addFx(kit.hitFx(target.x, target.y, kind.magic));
    };
    if (kind.range < 200) { kit.sound("hit_sword"); land(); }
    else { kit.sound(kind.magic ? "ef_firearrow" : "hit_arrow"); game.addFx(shot(kit, game, avatar, target, kind.magic, land)); }
  }
  skill(target) {
    const { kind: { skill, dmg }, kit, game, avatar } = this;
    this.skillIn = skill.cd / (1 + clamp(this.stats.castHaste, 0, 1));
    skill.self ? avatar.attack() : avatar.cast();
    const at = skill.self ? { x: avatar.x, y: avatar.y } : { x: target.x, y: target.y }, name = skill.name[1];
    if (!skill.radius) {
      for (let i = 0; i < 5; i++) game.schedule(i * .07, () => {
        if (target.dead || target.removed) return;
        this.strike(target, dmg * skill.dmg / 5, name);
        game.addFx(kit.hitFx(target.x + (i - 2) * 6, target.y - i * 3));
      });
      return;
    }
    const radius = skill.radius * this.stats.areaMult;
    kit.ring(game, at, radius, skill.slow ? 0x9fdcff : 0xffd98a, 420);
    game.schedule(skill.self ? .1 : .3, () => {
      for (const enemy of game.enemiesInRadius(at.x, at.y, radius)) {
        this.strike(enemy, dmg * skill.dmg, name);
        if (skill.slow && !enemy.dead) game.applyStatus(enemy, { slow: skill.slow });
        game.addFx(kit.hitFx(enemy.x, enemy.y, skill.slow));
      }
    });
  }
  // Its own sheet and gear decide the hit. Nothing of the player's (buffs, on-hit
  // cards, lifesteal) is triggered; kills, experience and drops go to the player.
  strike(enemy, amount, part) {
    const { game, stats } = this, boss = !!enemy.def.boss;
    if (enemy.dead || enemy.removed || enemy.hiddenUntil > game.time) return;
    let hit = amount * this.base * this.power * (.9 + Math.random() * .2);
    if (Math.random() < stats.critChance) hit *= stats.critMult;
    if (enemy.def.undead || boss) hit *= stats.bossUndeadMult;
    if (enemy.elite || boss) hit *= stats.bossEliteMult;
    if (enemy.guardUntil > game.time) hit *= 1 - enemy.guard;
    if (game.time > BAND.warmup) {
      if (this.roomAt !== game.ticks) { this.roomAt = game.ticks; this.room = this.budget(); }
      hit = limitHit(hit, this.room);
      this.room -= hit;
    }
    const drops = game.pickups.length;
    game.procDamage(enemy, hit, SOURCE, part, 0xbfe3ff);
    // Experience from its kills flies to the player, who would otherwise fall behind in
    // level by having company. Everything else stays on the ground as usual.
    for (let i = drops; i < game.pickups.length; i++) if (game.pickups[i].kind.startsWith("gem_")) game.pickups[i].magnet = true;
  }
  support(dt) {
    const { kind: { id, heal }, aid, game, avatar, kit } = this;
    this.aidIn -= dt;
    this.healIn = (this.healIn ?? 2) - dt;
    if (game.player.dead) return;
    // Works at any distance: a hunter need not run back for it.
    if (this.aidIn <= 0) {
      this.aidIn = AID_EVERY;
      for (const [stat, value] of Object.entries(aid.buffs)) game.addBuff(stat, value, aid.secs, aidSkill(id));
      avatar.cast();
      kit.sound("ef_blessing");
      kit.ring(game, game.player, 60, 0xffe08a, 420);
    }
    if (!heal || this.healIn > 0 || game.hp >= game.stats.maxHp * heal.below) return;
    this.healIn = heal.cd / (1 + clamp(this.stats.castHaste, 0, 1));
    avatar.cast();
    kit.sound("heal");
    kit.ring(game, game.player, 60, 0xa8ffb0, 420);
    game.healPlayer(game.stats.maxHp * heal.amount);
  }
  puff() { this.kit.ring(this.game, { x: this.avatar.x, y: this.avatar.y }, 46, 0xffffff, 300); }

  // --- display ---
  // Fills up until the next support skill.
  drawAid() {
    const share = Math.round((1 - clamp(this.aidIn / AID_EVERY, 0, 1)) * 50);
    if (share === this.drawn || !this.fill) return;
    this.drawn = share;
    this.fill.style.width = `${share * 2}%`;
  }
  mountHud() {
    const { kit } = this, box = document.createElement("div");
    box.id = "merc-hud";
    box.innerHTML = '<div class="merc-hud-top"><b></b><span></span></div><div class="merc-hud-aid"><i></i></div><div class="merc-hud-stance" role="group"></div>';
    this.hud = box;
    this.fill = box.querySelector("i");
    box.querySelector("b").textContent = kit.kindName(this.kind.id);
    box.querySelector("span").textContent = kit.text(...this.aid.name);
    for (const [id, en, zh, tip] of [["guard", "Guard", "守護", "留在你身邊，先打靠近你的怪物"], ["hunt", "Hunt", "狩獵", "主動到附近找怪物，離你太遠才回來"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.stance = id;
      button.textContent = kit.text(en, zh);
      button.title = kit.text(en, tip);
      button.onclick = () => { this.setStance(id); button.blur(); };
      box.querySelector(".merc-hud-stance").append(button);
    }
    document.getElementById("hud").append(box);
    this.renderHud();
  }
  renderHud() {
    if (this.hud) for (const button of this.hud.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.dataset.stance === this.stance));
  }
  destroy() {
    this.hud?.remove();
    this.hud = null;
  }
}

// Load its outfit, then join unless the battle has ended in the meantime.
export async function joinBattle(game, hero, kit, saved, running) {
  const merc = mercenaryOf(hero);
  if (!merc?.active) return null;
  loadStyle();
  const person = mercenaryLook(hero, kit), parts = await kit.parts(person);
  if (!running()) return null;
  game.mercenary = new Mercenary(game, hero, kit, new kit.Avatar(kit.classDef(person), parts), kit.stats(person), saved);
  game.cleanup.push(() => game.mercenary?.destroy());
  return game.mercenary;
}
