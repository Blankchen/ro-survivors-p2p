// The small part of the mercenary system the engine needs at all times: which
// pieces mercenaries are wearing, and how the buffs they cast are shown.
// Everything else (window, combat) is loaded when it is first needed.

import { separateBuffs } from "../../../standalone-stealth.js";

// What each kind casts on its employer: name, icon, seconds, and the engine's buffs.
export const AIDS = Object.freeze({
  warrior: { name: ["Guard Stance", "守護架式"], icon: "cr_autoguard", secs: 22, buffs: { reduction: .18 } },
  mage: { name: ["Amplify Magic", "魔力增幅"], icon: "hw_magicpower", secs: 22, buffs: { damage: .15 } },
  archer: { name: ["Focus", "集中"], icon: "ac_concentration", secs: 22, buffs: { crit: .12 } },
  thief: { name: ["Swift Step", "疾風步"], icon: "mer_incagi", secs: 22, buffs: { speed: .12, flee: .12 } },
  priest: { name: ["Blessing", "祝福"], icon: "mer_blessing", secs: 22, buffs: { blessing: .12 } },
});
// Slots of their own: a mercenary never replaces a stronger buff of the player, the higher one counts.
export const aidSkill = kind => `mercenary_${kind}`;
for (const [kind, aid] of Object.entries(AIDS)) separateBuffs(aidSkill(kind), Object.keys(aid.buffs));
export const mercenaryAid = skill => AIDS[/^mercenary_(\w+)$/.exec(skill)?.[1]];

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
