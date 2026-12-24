// A mercenary as the game's own kind of character, so its sheet, outfit and gear
// rules come from the same functions a player's character uses.
import { KINDS, attributes, gearOf, isPromoted, jobOf, mercenaryOf } from "./rules.js";

export const gearRules = (hero, person, kit) => ({
  defs: kit.defs, canWear: def => kit.canWear(person, def), wornBy: uid => kit.wornBy(hero, uid),
});

export function mercenaryLook(hero, kit, merc = mercenaryOf(hero)) {
  const kind = KINDS[merc.kind], job = jobOf(merc.kind, isPromoted(hero, kit.rank(hero.job)));
  const person = { id: `merc:${hero.id}`, name: "", job, look: { ...kind.look }, level: hero.level, jobLevel: 1, talents: {}, cards: {},
    stats: attributes(merc.kind, hero.level, kit.pointsLeft), inventory: hero.inventory, equipped: {} };
  person.equipped = gearOf(hero, merc, gearRules(hero, person, kit));
  return person;
}

export function loadStyle() {
  if (document.getElementById("merc-style")) return;
  const link = document.createElement("link");
  link.id = "merc-style";
  link.rel = "stylesheet";
  link.href = new URL("./mercs.css", import.meta.url).href;
  document.head.append(link);
}
