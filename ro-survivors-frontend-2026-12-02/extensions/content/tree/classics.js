// 每個職業多一條「經典流派」：iRO Wiki 上玩家常用、原本三條推薦路線沒涵蓋到的打法。純資料，不匯入主程式。
// 寫法和 data.js 的 routes 相同；targets 寫 .3 的只點到小星、不走到終點，主招才會排第一。
const T = "third_", A = "advanced_";
const route = (key, zh, en, use, play, ...targets) => Object.freeze({ key, zh, en, use, play, targets, classic: true });
export const CLASSICS = Object.freeze({
  // Soul Destroyer + Enchant Deadly Poison
  guillotine_cross: route("soul", "靈魂毀滅", "Soul Destroyer", ["爆發", "Burst"], ["塗上致命毒藥，遠遠撕碎敵人的靈魂。", "Coat your blades in deadly poison and tear souls apart from range."],
    A + "soul_rend.a", A + "deadly_poison.b", "sonic_blow.b", T + "dark_claw.3"),
  // Tetra Vortex / 雷系
  warlock: route("thunder", "雷霆", "Thunderstorm", ["清怪", "Crowds"], ["雷雲不停落雷，四道漩渦各找一個敵人。", "Lightning never stops while four vortexes pick their own targets."],
    T + "tetra_vortex.a", "lord_of_vermilion.b", "lightning.a", "thunderstorm.a"),
  // Wind Cutter Build
  rune_knight: route("wind", "風刃", "Wind Cutter", ["邊跑邊打", "On the move"], ["轉著刀走進怪群，把敵人吸過來砍。", "Spin into the crowd and drag everyone onto your blade."],
    T + "wind_cutter.b", "brandish_spear.a", A + "aura_blade.a", A + "concentration.a"),
  // Focused Arrow Strike Build
  ranger: route("sharp", "銳利射擊", "Focused Arrow", ["打王", "Bosses"], ["站穩屏息，一箭貫穿整排敵人。", "Hold your breath and pierce the whole line with one arrow."],
    A + "sharpshot.b", A + "true_sight.b", "phantasmic_arrow.a", T + "arrow_storm.3"),
  // ME Spammer
  arch_bishop: route("exorcist", "驅魔", "Magnus Exorcismus", ["守點", "Hold ground"], ["站在十字驅魔陣裡，敵人走進來就燒。", "Stand inside the holy cross and let them walk into it."],
    "magnus_exorcismus.a", "holy_light.a", A + "mana_recharge.a", T + "adoramus.3", A + "lex_aeterna.1"),
  // Guillotine Fist（阿修羅霸凰拳）
  sura: route("asura", "阿修羅", "Guillotine Fist", ["一擊", "One big hit"], ["站穩蓄氣，瞬移過去一拳打死。", "Gather your strength, appear beside them and end it in one punch."],
    "asura_strike.a", A + "investigate.a", A + "glacier_fist.a", T + "tiger_cannon.3"),
  // Sacrifice + Cannon Spear
  royal_guard: route("martyr", "犧牲", "Sacrifice", ["近戰", "Melee"], ["撲到敵人身邊捨命連擊，砲火往四面八方開。", "Throw yourself at them while the cannon fires in every direction."],
    A + "martyr.b", A + "pressure.a", "spear_quicken.a", T + "cannon_spear.3", T + "inspiration.1"),
  // Axe / HSCR
  mechanic: route("axe", "旋風斧", "Axe Tornado", ["清怪", "Crowds"], ["邊走邊甩斧頭，殘血的用推車撞飛。", "Swing the axe as you walk and ram the weak ones with your cart."],
    "axe_tornado.a", A + "cart_termination.a", A + "shatter.a", T + "cold_slower.3"),
  // Spore Explosion
  genetic: route("spore", "孢子", "Spore Explosion", ["清怪", "Crowds"], ["孢子一個傳一個，地上到處是火和地雷。", "Spores jump from enemy to enemy over fire and mines."],
    T + "spore_explosion.a", "demonstration.a", A + "sphere_mine.a", T + "acid_demonstration.3", "acid_terror.1"),
  // Spell Fist Build
  sorcerer: route("bolt", "魔法箭", "Spell Fist", ["快節奏", "Fast"], ["火箭和冰箭一發接一發，不用等大魔法。", "Fire and ice bolts in quick succession, no long casts."],
    "firebolt.a", "hindsight.b", A + "double_casting.b", "coldbolt.b", T + "elemental_spirit.3"),
  // Double Strafe / Triangle Shot
  shadow_chaser: route("shot", "三角射擊", "Triangle Shot", ["遠攻", "Ranged"], ["放好分身地雷，躲在後面放追魂箭。", "Lay your decoys and shoot from behind them."],
    T + "triangle_shot.b", T + "feint_bomb.a", "steal_coin.a", A + "strip_armor.b"),
  // Arrow Vulcan + Tarot Card of Fate
  minstrel: route("vulcan", "箭矢塔羅", "Vulcan and Tarot", ["打王", "Bosses"], ["對著敵人狂射，抽一張命運塔羅補刀。", "Empty your quiver into them, then draw a card of fate."],
    "arrow_vulcan.b", A + "tarot.b", "drum_battlefield.a", T + "severe_rainstorm.3"),
  // Magic
  kagerou: route("magic", "忍術", "Ninjutsu", ["魔法", "Magic"], ["帶著符咒跑，火遁和雷遁跟著你放。", "Run with your charms while fire and lightning follow."],
    T + "spirit_charm.a", "flaming_petals.a", "lightning_strike.b", "mirror_image.b"),
  // ASPD Build
  rebellion: route("chain", "連射", "Chain Action", ["快節奏", "Fast"], ["雙槍不停扣扳機，子彈飛出去還會回來。", "Both guns never stop, and the bullets come back."],
    T + "round_trip.a", "rapid_shower.b", "triple_action.b", "desperado.b", "tracking.1"),
  // Lunar stance
  star_emperor: route("lunar", "朔望", "New and Full Moon", ["近戰", "Melee"], ["新月貼身連踢，滿月把敵人拉回來再炸。", "Chain new moon kicks, pull them back with the full moon and blow them up."],
    T + "nova_explosion.a", "new_moon_kick.a", "full_moon_kick.b", "heel_drop.a"),
  // Espa 為主的靈魂術
  soul_reaper: route("arrow", "靈箭", "Soul Arrows", ["遠攻", "Ranged"], ["靈體貫穿一整排，靈箭各找一個敵人。", "Spirits pierce the line while soul arrows find their own targets."],
    T + "espa.b", "esma.a", "estun.b", "estin.a"),
  // Physical I: Magnum Break
  super_novice: route("magnum", "怒爆", "Magnum Break", ["近戰", "Melee"], ["走到哪炸到哪，近身再補重擊和毒刃。", "Leave explosions wherever you walk, then bash and poison up close."],
    "magnum.a", "bash.b", "envenom.a", "fan_of_knives.a", T + "sn_breakthrough.3"),
});
