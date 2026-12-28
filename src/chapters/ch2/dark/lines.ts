// Everything that is said and written in the dark crater (docs/design/dark-crater.md 6). Content. Lines marked 案 are drafts of this
// trial; the others are from docs/design/chapter2.md. Nothing here names the next thing to do; only the third answer to whoever asks does.
export const SAY = {
  frost: ['……霜。何十億年も、ここで光を待ってたのかな。'],
  face: ['……あなた？', 'ふふ。そんな顔、してたのね。'],
  blade: ['いま……奥で、何か光った。'], // 案
  vein: ['わ……足もとを、光が。'], // 案
  globe: ['ふふ。あなたが、明かりみたい。'], // 案
  inner: ['……きれい。ひとつ、起きた。'], // 案
  end: ['……ぜんぶ、ともった。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。', 'この景色……前にも、見た。'], // 1つ目は案
  lost: ['光って、まっすぐしか行けないのね。'], // 案
} as const;

export const TITLE = '凍ったクレーター';
/** The card: the first line, and the second once he has seen a blade answer; after the end. */
export const GOAL = {
  first: { t: TITLE, p: '' },
  seen: { t: TITLE, p: 'あの氷が、光るところ' }, // 案
  done: { t: '氷に、光がともった', p: '試遊はここまで。このまま歩けます' }, // 案
} as const;
export const HOW = { touch: 'スティックで、光が動く', keys: '<kbd>A</kbd><kbd>D</kbd>で、光が動く', keysRim: '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd>で、光が動く' }; // 案

/** 「ミラに聞く」: by what is still unseen. What she sees; what light does; and, for whoever asks a third time, plainly. All 案. */
export const HINTS = {
  dark: ['下の鏡、まっくらね。', '上から来てた光、いまはどこかな。', '縁の鏡で、下の鏡をもう一度照らしてみて。'],
  vein: ['上からだと、届くのは先っぽだけ。', 'この床の氷、ずっと奥まで続いてる。', '明るい鏡から、すべすべの氷のこぶへ。光は、氷の中も通るの。'],
  free: ['あのくぼみ、どこからも光が入らないのね。', '白い玉は、まわりじゅうを照らしてた。', '白い玉を、くぼみの見える所に立てて、そこへ鏡の光を。'],
  bend: ['光が、氷の前を通りすぎてる。', '鏡を持って光をくぐると、ほら、とんでいく。', '持てる鏡を、下の光の中に置いて、氷の輪の口へ。'],
  ring: ['ひとつ起きると、ひとつ眠っちゃう。', 'みんな、内がわを向いてるのね。', '白い玉を、輪のまんなかに。そこへ光を。'],
} as const;

/** The pause menu's own rows here. */
export const MENU = { bright: '暗さ', steps: ['くらい', 'ふつう', 'あかるめ'], ask: 'ミラに聞く', askNow: '聞く' } as const;
