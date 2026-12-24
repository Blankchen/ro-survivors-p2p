// 三轉特效：遊戲既有元件加上兩種用 Graphics 畫的線條（光束與揮砍弧光）。不需要新圖。
export function createFx(native) {
  const { Graphics } = native;
  const draw = (game, ms, paint) => {
    const g = new Graphics();
    g.blendMode = "add";
    game.fxLayer.addChild(g);
    let t = 0;
    return { view: new Graphics(), update(dt) {
      t += dt;
      const p = Math.min(1, t / ms);
      g.clear();
      if (p < 1) { paint(g, p); return false; }
      g.destroy();
      return true;
    } };
  };
  const trace = (g, points) => points.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
  return {
    ...native,
    beam(game, from, to, color, width, ms) {
      return draw(game, ms, (g, p) => {
        const head = Math.min(1, p * 2.4), tail = Math.max(0, p * 1.7 - 0.7);
        const at = k => game.screenPos(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, 34);
        const line = [at(tail), at(head)], scale = game.pixelScale(to.x, to.y);
        trace(g, line); g.stroke({ width: width * 2.2 * scale, color, alpha: 0.35 * (1 - p), cap: "round" });
        trace(g, line); g.stroke({ width: width * 0.8 * scale, color: 0xffffff, alpha: 0.9 * (1 - p), cap: "round" });
      });
    },
    // size 是世界距離；sweep 超過一圈即為旋轉斬。
    slash(game, at, size, angle, sweep, color, ms) {
      const spot = { x: at.x, y: at.y };
      return draw(game, ms, (g, p) => {
        const end = angle - sweep / 2 + sweep * Math.min(1, p * 1.5), start = Math.max(angle - sweep / 2, end - Math.PI * 0.9);
        const arc = r => Array.from({ length: 19 }, (_, i) => {
          const a = start + (end - start) * i / 18;
          return game.screenPos(spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r, 26);
        });
        const fade = 1 - p, inner = arc(size * 0.72).reverse(), outer = arc(size);
        g.poly([...outer, ...inner].flatMap(q => [q.x, q.y])).fill({ color, alpha: 0.32 * fade });
        trace(g, outer); g.stroke({ width: 3 * game.pixelScale(spot.x, spot.y), color: 0xffffff, alpha: 0.85 * fade, cap: "round", join: "round" });
      });
    },
  };
}
