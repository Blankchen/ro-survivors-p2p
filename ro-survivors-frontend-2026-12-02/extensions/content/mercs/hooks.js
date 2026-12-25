// The small part of the mercenary system the engine needs at all times: which
// pieces mercenaries are wearing, and which monsters go for one in battle.
// Everything else (window, combat) is loaded when it is first needed.

const wornBy = character => Object.values(character?.equipped ?? {}).filter(Boolean);

// Adds the pieces lent to mercenaries to a uid -> wearer map. A piece stays in the
// shared inventory; this makes selling, refining, taking apart and equipping treat
// it exactly like a piece another character wears. Characters come first if a
// damaged save lists one piece twice.
export function addMercenaryGear(worn, characters) {
  const taken = new Set(characters.flatMap(wornBy));
  for (const hero of characters)
    for (const uid of wornBy(hero.mercenary)) if (!taken.has(uid)) {
      taken.add(uid);
      worn.set(uid, `${hero.name}的傭兵`);
    }
  return worn;
}

// Common monsters fight whoever is nearest. Bosses always follow the player.
export const GUARDING_REACH = 170;
export function mercenaryTarget(game, enemy, target) {
  const merc = game.mercenary?.decoy;
  if (!merc || merc.dead || enemy.def.boss || target !== game.player) return null;
  const mine = Math.hypot(merc.x - enemy.x, merc.y - enemy.y);
  return mine < GUARDING_REACH && (game.player.dead || mine < Math.hypot(target.x - enemy.x, target.y - enemy.y)) ? merc : null;
}

// Solo expeditions and solo raids. Parties already have company, and one more fighter
// per player would have to be simulated by the host and sent to everybody. The castle is
// a story map that everybody passes through like any other stage, so it counts as one.
export function mercenaryAllowed({ standalone, coop, replay, endless, stage, stageId }) {
  return !!standalone && !coop && !replay && !endless && (!stage?.story || stageId === "prt_castle") && !stage?.arena && !stage?.noMercenary;
}

let failures = 0;
export async function loadMercenaries() {
  try {
    // A failed module stays failed under the same address until the page reloads.
    return await (failures ? import(new URL(`./index.js?retry=${failures}`, import.meta.url).href) : import("./index.js"));
  } catch (error) {
    failures++;
    throw error;
  }
}
