// 天賦樹的圖：每個節點用遊戲原有的技能圖示。
const EFFECT = {
  sweep: "sm_magnum", unbent: "sm_endure", refresh: "lk_aurablade", revenge: "kn_autocounter", lastStand: "lk_berserk", bulwark: "pa_shieldchain",
  grace: "al_blessing", leech: "al_heal", field: "pr_sanctuary", healthy: "pr_gloria", overflow: "pr_magnus", trance: "mo_steelbody",
  resonance: "sa_autospell", quicken: "pr_suffragium", chain: "wz_jupitel", empower: "hw_magicpower", attuned: "sa_elementfire", twin: "pf_doublecasting",
  weakness: "sm_fatalblow", bleed: "as_venomknife", execute: "asc_breaker", ambush: "rg_backstap", allIn: "as_sonicblow", venom: "asc_edp",
  piercing: "sn_sharpshooting", farShot: "ac_owl", mark: "ht_detecting", auto: "ac_double", sniper: "sn_sight", encore: "ba_poembragi",
  heavens: "sg_star_warm", unbound: "sl_kaite", shadow: "nj_utsusemi", barrage: "gs_desperado",
  craft: "ws_weaponrefine", fortune: "mc_zenyrain", focus: "bs_weaponresearch", ally: "am_callhomun", masterpiece: "bs_maximize", handOver: "am_cannibalize",
};
const GAIN = { hp: "sm_recovery", guard: "cr_defender", armor: "cr_autoguard", dmg: "bs_overthrust", crit: "ac_concentration", critDmg: "as_katar", cast: "hp_meditatio",
  flee: "tf_miss", speed: "al_incagi", dot: "tf_poison", discovery: "bs_findingore", heal: "al_heal", mainDmg: "sm_sword", mainArea: "wz_estimation", mainCd: "bs_adrenaline" };
export const nodeIcon = (node, talent) => node.type === "socket" ? null : EFFECT[node.effect] ?? (node.talents ? talent(node.talents[0])?.icon : GAIN[node.to]);
export const ICONS = Object.freeze([...new Set([...Object.values(EFFECT), ...Object.values(GAIN)])]);
