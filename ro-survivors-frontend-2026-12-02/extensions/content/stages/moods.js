// 沿用既有地圖時的色調。tint 乘在場景上，fog 是霧色，void 是地圖外的底色。
const mood = (tint, fog, fogAmount, wisp, extra = {}) => ({ tint, fog, fogAmount, wisp, wispAlpha: .45,
  void: fog.reduce((n, c) => n * 256 + Math.round(c * 90), 0), lightRadius: 420, lightBoost: 1.3, noVignette: true, ...extra });
export const MOODS = {
  dusk: mood([.72, .66, .9], [.13, .1, .24], .42, 0x7b6bb8),
  nether: mood([.92, .58, 1.12], [.12, .14, .24], .56, 0x7fa8c8, { wispAlpha: .7 }),
  violet: mood([.78, .66, .98], [.16, .08, .28], .36, 0xa070d8),
  rose: mood([.98, .7, .92], [.3, .1, .26], .34, 0xe080c0),
  ember: mood([1.08, .72, .56], [.34, .1, .03], .42, 0xff7a38),
  moon: mood([.66, .76, 1], [.06, .1, .24], .42, 0x7fa0e8),
  cyan: mood([.7, .96, 1], [.04, .2, .26], .32, 0x60d8e8),
  amber: mood([1.02, .86, .62], [.22, .14, .05], .32, 0xe0a850),
  crimson: mood([.96, .64, .68], [.24, .04, .07], .38, 0xd05060),
  lantern: mood([1.06, .84, .74], [.24, .08, .06], .26, 0xffb070),
  sand: mood([1.08, .92, .66], [.46, .34, .16], .4, 0xe8c888, { wispAlpha: .75 }),
  gold: mood([1.04, .92, .66], [.22, .16, .05], .28, 0xf0d080),
  abyss: mood([.62, .5, .82], [.12, .03, .18], .5, 0x9048c0, { wispAlpha: .6 }),
  jungle: mood([.74, .94, .72], [.05, .16, .07], .34, 0x78c080),
  lagoon: mood([.74, .94, 1.02], [.06, .2, .28], .28, 0x80d0e0),
  sick: mood([.78, .94, .76], [.1, .17, .09], .4, 0xa0c890),
  storm: mood([.68, .74, .86], [.12, .14, .22], .46, 0xc8c870, { wispAlpha: .6 }),
};
