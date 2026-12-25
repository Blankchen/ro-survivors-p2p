// The mercenary walking beside its employer in the plaza and at the south gate.
// Only this player sees it: nothing about it is sent to others.
import { mercenaryOf } from "./rules.js";
import { mercenaryLook } from "./look.js";

const SIDE = 52, HURRY = 170, LOST = 520;

// Puts the saved mercenary next to the player, changes its outfit, or sends it away.
// Call it again after every change; the latest call wins.
export async function accompany(plaza, hero, kit, running) {
  const turn = plaza.companionTurn = (plaza.companionTurn ?? 0) + 1;
  const merc = mercenaryOf(hero);
  if (!merc?.active) return void plaza.companion?.destroy();
  const person = mercenaryLook(hero, kit), parts = await kit.parts(person);
  if (!running() || turn !== plaza.companionTurn) return;
  const old = plaza.companion, { player } = plaza;
  const avatar = new kit.Avatar(kit.classDef(person), parts);
  const reach = (fromX, fromY, x, y) => {
    const to = plaza.inPlaza(x, y);
    return plaza.walk ? plaza.walk.resolve(fromX, fromY, ...to) : to;
  };
  // On the side it already is, so that it never stands behind the player's name.
  const beside = ({ x, y } = player) => reach(x, y, x + (avatar.x < x ? -SIDE : SIDE), y + 10);
  avatar.x = player.x;
  [avatar.x, avatar.y] = old ? [old.avatar.x, old.avatar.y] : beside();
  avatar.facingX = old?.avatar.facingX ?? 0;
  avatar.facingY = old?.avatar.facingY ?? 1;
  old?.destroy();
  avatar.update(0, 0, 0);
  plaza.entityLayer.addChild(avatar.view);
  const label = plaza.addLabel(kit.kindName(merc.kind), "lobby-name merc-name");
  plaza.companion = {
    avatar, kind: merc.kind,
    update(dt) {
      const spot = beside(plaza.player), dx = spot[0] - avatar.x, dy = spot[1] - avatar.y, far = Math.hypot(dx, dy);
      let move = [0, 0];
      if (far > LOST) [avatar.x, avatar.y] = spot;
      else if (far > (this.walking ? 2 : 24)) {
        const { x, y } = avatar, step = Math.min(far, plaza.classDef.speed * kit.stride * (far > HURRY ? 1.35 : 1) * dt);
        [avatar.x, avatar.y] = reach(x, y, x + dx / far * step, y + dy / far * step);
        this.walking = Math.hypot(avatar.x - x, avatar.y - y) > step * .2;
        if (this.walking) move = [dx / far, dy / far];
      } else this.walking = false;
      avatar.update(dt, ...move);
    },
    place() { plaza.place(label, avatar.x, avatar.y, -6); },
    destroy() {
      plaza.companion = null;
      label.remove();
      avatar.view.parent?.removeChild(avatar.view);
      avatar.view.destroy({ children: true });
    },
  };
}
