// 招式光圈的亮度上限：招式多、三倍速時，大光圈疊在一起會整片發白、一直閃。
// 大光圈調暗，同時最多留幾圈；只影響畫面，不影響傷害與範圍。
export const BIG = 110, MOST = 3, DIM = .55;
const alive = new WeakMap();
export const dim = (color, by = DIM) => [16, 8, 0].reduce((sum, shift) => sum | Math.round((color >> shift & 255) * by) << shift, 0);
export const softRing = ring => (game, at, size, color = 0xffffff, ms = 380) => {
  if (!(size >= BIG)) return ring(game, at, size, color, ms);
  const now = game.time, list = (alive.get(game) ?? []).filter(until => until > now && until < now + 2);
  if (list.length >= MOST) { alive.set(game, list); return undefined; }
  list.push(now + ms / 1000); alive.set(game, list);
  return ring(game, at, size, dim(color), ms);
};
