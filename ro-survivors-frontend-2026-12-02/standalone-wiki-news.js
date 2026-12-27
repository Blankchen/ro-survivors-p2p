// 這一版的改動，新的放最前面。每個字串是 [中, 英, 葡]。
export const EDITION_NEWS = [
  { date: "2026-12-27", title: ["場內升級改成戰場卡", "Level-ups are now battle cards", "Melhorias agora são cartas de batalha"], lines: [
    ["用星盤的職業，招式的傷害、冷卻和範圍改成升級時自動強化，不再一直停下來選。每 4 級選一張戰場卡：擊倒 50 隻就放一次主招、敵人倒下會爆炸、連放另一招等，只在這一場有效。",
      "With a star chart, skill damage, cooldown and area now grow on their own as you level. Every 4 levels you pick a battle card for this run only: a free main skill every 50 kills, exploding enemies, chained casts and more.",
      "Com mapa estelar, dano, recarga e área melhoram sozinhos. A cada 4 níveis você escolhe uma carta de batalha válida só nesta partida."],
    ["戰場卡預設由自己選。想自動選的話，在選卡畫面按「自動」，或在出發前的「開場技能」勾選。畫面下方多一格，點開可以看這一場拿到的卡。",
      "You pick battle cards yourself by default. Press Auto on the card screen or tick the box under Starting skills to automate it. A new slot at the bottom lists the cards of this run.",
      "Por padrão você escolhe as cartas. Toque em Auto para automatizar. Um novo espaço embaixo mostra as cartas desta partida."] ] },
  { date: "2026-12-27", title: ["全部三轉職業都有自己的星盤", "Every third job has its own star chart", "Todas as terceiras classes têm mapa estelar"], lines: [
    ["新增修羅、皇家禁衛隊、機械工匠、基因學者、元素使、魅影追蹤者、宮廷樂師與浪姬舞者、影狼與朧、叛亂者、拳皇、獵靈士和超級初心者。每招有兩種終點，三轉攻擊招多半會換一種打法。",
      "Added Sura, Royal Guard, Mechanic, Genetic, Sorcerer, Shadow Chaser, Minstrel and Wanderer, Kagerou and Oboro, Rebellion, Star Emperor, Soul Reaper and Super Novice. Each skill ends in one of two play styles, and most third job attacks change how they work.",
      "Novos mapas: Sura, Royal Guard, Mechanic, Genetic, Sorcerer, Shadow Chaser, Minstrel e Wanderer, Kagerou e Oboro, Rebellion, Star Emperor, Soul Reaper e Super Novice. Cada habilidade termina em um de dois estilos."],
    ["每個職業三條推薦路線，各有一件核心聖物。原本的角色到「天賦」頁按一下就能改用星盤，隨時可以換回舊的天賦，配點都會留著。",
      "Each job has three suggested routes with a core relic. Existing characters can switch on the Talents page and go back at any time; both setups are kept.",
      "Cada classe tem três rotas sugeridas com uma relíquia principal. Personagens existentes podem trocar na página de Talentos e voltar quando quiserem."] ] },
  { date: "2026-12-26", title: ["流派搭配：聖物改變招式", "Builds: relics that change your skills", "Builds: relíquias que mudam habilidades"], lines: [
    ["刺客與巫師的六條路線各有一件核心聖物：點亮那一招又穿上聖物時，多一個搭配效果。流派卡會寫去哪一關打、詞條和卡片找什麼，也能存下或切換整套流派。",
      "Each of the six Guillotine Cross and Warlock routes has a core relic that adds an effect to its lit skill. Build cards show where to get it and what to look for, and can save or switch whole builds.",
      "Cada uma das seis rotas de Guillotine Cross e Warlock tem uma relíquia que dá um efeito extra à habilidade acesa. Os cartões mostram onde consegui-la e salvam ou trocam builds inteiras."],
    ["星盤職業的場內升級跟著星盤走：格數等於點亮的招數，普攻不佔卡片，沒買事蹟也有基本的重抽與放逐次數。",
      "Level-ups now follow the star chart: one slot per lit skill, no basic attack cards, and some rerolls and banishes even without deeds.",
      "As melhorias seguem o mapa estelar: um espaço por habilidade acesa, sem cartas de ataque básico, e alguns sorteios e banimentos mesmo sem feitos."] ] },
  { date: "2026-12-26", title: ["五個職業有自己的星盤", "Five jobs have their own star chart", "Cinco classes com mapa estelar próprio"], lines: [
    ["十字斬首者、咒術士、盧恩騎士、遊俠與大主教的一轉到三轉招式合成一張星盤，每招有兩種打法可選，隨時免費重點。",
      "Guillotine Cross, Warlock, Rune Knight, Ranger and Arch Bishop have all their skills on one chart, with two play styles per skill and free changes.",
      "Guillotine Cross, Warlock, Rune Knight, Ranger e Arch Bishop têm todas as habilidades num só mapa, com dois estilos por habilidade."] ] },
];

// Balance notes shown in the wiki. Figures are a record of the day they shipped,
// so a later change gets its own entry instead of rewriting an old one.
export const ADVANCED_DAMAGE_NEWS = {
  date: "2026-12-23",
  // Skill, base damage per hit before, after.
  raised: [
    ["advanced_spiral", 18, 45.9],
    ["advanced_shield_chain", 16, 45.6],
    ["advanced_pressure", 83, 124.5],
    ["advanced_soul_burn", 72, 108],
    ["advanced_mind_breaker", 53, 95.4],
    ["advanced_spider_web", 30, 81],
    ["advanced_fog", 15, 31.5],
    ["advanced_falcon_assault", 20, 51],
    ["advanced_sharpshot", 74, 210.9],
    ["advanced_ankle_snare", 28, 84],
    ["advanced_freezing_trap", 31, 74.4],
    ["advanced_marionette", 38, 57],
    ["advanced_moonlit", 24, 36],
    ["advanced_tarot", 59, 115.1],
    ["advanced_frost_joke", 42, 126],
    ["advanced_scream", 42, 126],
    ["advanced_basilica", 24, 46.8],
    ["advanced_lex_aeterna", 24, 72],
    ["advanced_investigate", 88, 250.8],
    ["advanced_chain_crush", 17, 39.5],
    ["advanced_glacier_fist", 73, 109.5],
    ["advanced_palm_strike", 80, 120],
    ["advanced_create_poison", 21, 31.5],
    ["advanced_meteor_assault", 73, 109.5],
    ["advanced_close_confine", 31, 83.7],
    ["advanced_full_strip", 47, 91.7],
    ["advanced_strip_armor", 49, 88.2],
    ["advanced_cart_termination", 68, 102],
    ["advanced_shatter", 76, 114],
    ["advanced_hammer_fall", 48, 108],
    ["advanced_cultivation", 18, 27],
  ],
  unchanged: [
    "advanced_ganbantein", "advanced_gravity", "advanced_napalm_vulcan", "advanced_magic_crasher", "advanced_soul_drain",
    "advanced_soul_rend", "advanced_acid_bomb", "advanced_sphere_mine", "advanced_martyr", "advanced_preserve",
  ],
  // Best advanced attack ÷ best second-job attack at max level with ten upgrades:
  // job, single target before and after, forty targets before and after.
  strength: [
    ["knight", 1.0, 2.5],
    ["crusader", 0.8, 1.6, 1.4, 1.6],
    ["wizard", 0.2, 0.2, 0.2, 0.2],
    ["sage", 0.3, 0.4, 0.9, 1.5],
    ["hunter", 0.8, 1.9, 0.4, 1.2],
    ["bard", 0.6, 1.2, 1.3, 2.3],
    ["priest", 0.6, 1.2, 0.6, 1.2],
    ["monk", 0.7, 1.6, 1.6, 2.3],
    ["assassin", 0.6, 0.7, 1.7, 2.3],
    ["rogue", 1.4, 1.4, 0.8, 1.6],
    ["blacksmith", 1.3, 1.7, 1.0, 1.7],
    ["alchemist", 1.5, 1.6, 1.7, 2.4],
  ],
};
