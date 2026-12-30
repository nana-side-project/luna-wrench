// Everything that is said and written in the dark crater (docs/design/dark-crater.md 6). Content. Lines marked 案 are drafts of this
// trial; the others are from docs/design/chapter2.md. Nothing here names the next thing to do; only the third answer to whoever asks does.
export const SAY = {
  frost: ['……霜。何十億年も、ここで光を待ってたのかな。'],
  face: ['……あなた？', 'ふふ。そんな顔、してたのね。'],
  vein: ['わ……足もとを、光が。'], // 案
  globe: ['ふふ。あなたが、明かりみたい。'], // 案
  inner: ['……きれい。ひとつ、起きた。'], // 案
  hand: ['……その手の、あと。'],
  end: ['……ぜんぶ、ともった。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。', 'この景色……前にも、見た。'], // 1つ目は案
  lost: ['光って、まっすぐしか行けないのね。'], // 案
} as const;

export const TITLE = '凍ったクレーター';
/** The card. Once he has seen the ice answer it says what the ice wants, never how: first the one he saw, then, when one has woken from within, all of them. After the end.
 * It stands in `lead`, the one line of the card that a phone shows too. */
export const GOAL = {
  first: { t: TITLE, p: '' },
  seen: { t: TITLE, p: '', lead: 'あの氷を、根もとまで光らせたい' }, // 案
  one: { t: TITLE, p: '', lead: '七枚の氷、ぜんぶに光を' }, // 案
  done: { t: '氷に、光がともった', p: '', lead: '試遊はここまで。このまま歩けます' }, // 案
} as const;
export const HOW = { touch: 'スティックで、光が動く', keys: '<kbd>A</kbd><kbd>D</kbd>で、光が動く', keysRim: '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd>で、光が動く' }; // 案

/** 「ミラに聞く」: by what is still unseen. What she sees; what light does; and, for whoever asks a third time, plainly. All 案. */
export const HINTS = {
  dark: ['まっくらな底で、何か光ったね。', '鏡って、光が来ると、きらっとするの。', '縁の鏡の光を、底で光っている所へ。'],
  vein: ['届くのは、先っぽだけ。', 'この床の氷、ずっと奥まで続いてる。', '下の鏡から、すきとおった氷へ。光は、氷の中も通るの。'],
  free: ['雪の中に、鏡が埋まってる。', '光が当たった霜は、すぐに消えてた。', '下の鏡の光を、雪に埋もれた鏡へ。'],
  bend: ['光が、氷の前を通りすぎてる。', '鏡を持って光をくぐると、ほら、とんでいく。', '持てる鏡を、下の光の中に置いて、氷の輪の口へ。'],
  ring: ['ひとつ起きると、ひとつ眠っちゃう。', 'あの丸いランプは、まわりじゅうを照らすのね。', '丸いランプを、輪のまんなかに。そこへ光を。'],
} as const;

/** The pause menu's own rows here. */
export const MENU = { bright: '暗さ', steps: ['くらい', 'ふつう', 'あかるめ'], ask: 'ミラに聞く', askNow: '聞く' } as const;
