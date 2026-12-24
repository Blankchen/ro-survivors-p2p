// 第一章：關卡遊戲原本就有，只補 wiki 有而該關沒有的怪物與頭目。
export default {
  id: "chapter1",
  additions: ["prontera", "orc_village", "pyramid", "labyrinth", "xmas"],
  skills: k => ({
    // 沿用犬妖首領的壓迫感，但招式縮短：牠在獸人村只是客串。
    kobold_leader: [
      ["斷骨斬", "Bonebreaker", 6, 260, k.cone(245, .8, 1000, 1.9)],
      ["獵犬突進", "Hound Rush", 8, 520, k.charge(500, 88, 1200, 1.8, "dust", { streak: true })],
    ],
    skeleton_general: [
      ["骨刃迴旋", "Bone Whirl", 7, 250, k.burst(220, 1200, 1.8)],
      ["墓前衝鋒", "Graveyard Charge", 8, 500, k.charge(460, 84, 1200, 1.8)],
    ],
    leib_olmai: [
      ["巨掌拍擊", "Mauling Paw", 6, 250, k.cone(240, .75, 1000, 2)],
      ["地裂踏", "Quaking Stomp", 10, 420, k.rings([150, 300], 1.2, 1900, 1.7)],
    ],
    sasquatch: [
      ["雪地撲擊", "Snow Pounce", 8, 480, k.repeat(2, 1.1, k.leap(95, 1000, 1.7, "flour"))],
      ["寒息", "Frozen Breath", 7, 320, k.cone(300, .6, 1100, 1.8, "water")],
    ],
    deviling: [
      ["惡作劇瞬身", "Prank Blink", 9, 620, k.blink(125, 1050, 1.9)],
      ["暗羽落擊", "Dark Feathers", 9, 620, k.barrage(4, 72, 1150, .3, 170, 1.5, "dark")],
    ],
    gazeti: [
      ["冰箭齊射", "Ice Arrow Volley", 8, 640, k.barrage(6, 62, 1050, .22, 210, 1.4, "water")],
      ["冰牆推進", "Glacier Rush", 9, 500, k.charge(480, 96, 1300, 1.8)],
    ],
    freezer: [
      ["水壓噴流", "Pressure Jet", 7, 400, k.spray(400, .34, 1000, 1.7)],
      ["甲殼翻滾", "Shell Roll", 9, 480, k.repeat(2, 1, k.leap(90, 950, 1.6, "water"))],
    ],
  }),
};
