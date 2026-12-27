// 影狼的分身與星盤的「幻影」共用。
/** 自己的分身站在 spot 揮刀；pose 秒後消失。follow 傳入函式時會跟著移動。 */
export function shade(game, spot, target, ms, tint) {
  const player = game.player;
  if (!game.fxRoom() || !player.sprite?.sheets) return null;
  const twin = new player.constructor(player.def, player.sprite.sheets);
  twin.x = spot.x; twin.y = spot.y;
  twin.facingX = target.x - spot.x; twin.facingY = target.y - spot.y || 0.01;
  twin.sprite.tint = tint;
  twin.sprite.alpha = 0.7;
  game.entityLayer.addChild(twin.view);
  twin.attack();
  twin.update(0, 0, 0);
  let t = 0;
  const effect = { twin, view: new game.fxLayer.constructor(), update(dt) {
    t += dt;
    twin.sprite.alpha = 0.7 * Math.min(1, Math.max(0, ms - t) / 250);
    twin.update(dt / 1000, 0, 0);
    if (t < ms) return false;
    twin.view.destroy({ children: true });
    return true;
  } };
  game.addFx(effect);
  return effect;
}
