// A homing arrow or magic bolt. It always reaches its target; `land` checks the rest.
export function shot(kit, game, from, target, magic, land) {
  const view = new kit.Container(), speed = magic ? 520 : 780;
  let drawing;
  if (magic) {
    drawing = new kit.Graphics();
    drawing.circle(0, 0, 9).fill({ color: 0x8fc4ff, alpha: .45 });
    drawing.circle(0, 0, 5).fill(0xffffff);
    drawing.blendMode = "add";
  } else {
    drawing = new kit.Sheet(kit.assets.sheet("fx_arrow"), "a2");
    drawing.scale.set(.9);
  }
  view.addChild(drawing);
  let { x, y } = from, age = 0;
  const effect = { view, upright: true, lift: 35, anchor: { x, y }, update(ms) {
    age += ms;
    const dx = target.x - x, dy = target.y - y, far = Math.hypot(dx, dy), step = speed * ms / 1000;
    if (far <= step + target.def.radius * .5 || age > 1500) { land(); return true; }
    x += dx / far * step; y += dy / far * step;
    effect.anchor = { x, y };
    if (!magic) {
      const a = game.world3d.project(x, y), b = game.world3d.project(x + dx / far * 20, y + dy / far * 20);
      drawing.rotation = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI;
    }
    return false;
  } };
  return effect;
}
