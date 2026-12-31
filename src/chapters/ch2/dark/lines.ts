// Everything that is said and written in the dark crater (docs/design/dark-crater.md 6). Content. Lines marked 案 are drafts;
// the others are those of the approved script, letter for letter. Nothing here names the next thing to do; only the third answer to whoever asks does.
export const SAY = {
  frost: ['……霜。何十億年も、ここで光を待ってたのかな。'],
  face: ['……あなた？', 'ふふ。そんな顔、してたのね。'],
  hand: ['……その手の、あと。'],
  alone: ['……ひとりで、ここまで。'],
  end: ['……ぜんぶ、ともった。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。'],
  lost: ['光って、まっすぐしか行けないのね。'], // 案: only for whoever is lost for long
} as const;

export const TITLE = '凍ったクレーター', TITLE_PUZZLE = 'くらやみの光';
/** The card. Once he has seen the ice answer it says what the ice wants, never how: first the one he saw, then, when one has woken from within, all of them. After the end nothing.
 * It stands in `lead`, the one line of the card that a phone shows too. */
export const GOAL = {
  first: { t: TITLE, p: '' },
  seen: { t: TITLE, p: '', lead: 'あの氷を、根もとまで光らせたい' }, // 案
  one: { t: TITLE, p: '', lead: '七枚の氷、ぜんぶに光を' }, // 案
  done: { t: '', p: '' },
} as const;
export const HOW = { touch: 'スティックで、光が動く', keys: '<kbd>A</kbd><kbd>D</kbd>で、光が動く', keysRim: '<kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd>で、光が動く' }; // 案
/** ... and at a glass that no light falls on: it turns all the same, and that is all it does. */
export const HOW_DARK = { touch: 'スティックで、鏡が回る', keys: '<kbd>A</kbd><kbd>D</kbd>で、鏡が回る' }; // 案

const BEND = ['光が、氷の前を通りすぎてる。', '鏡を持って光をくぐると、ほら、とんでいく。', '持てる鏡を、下の光の中に置いて、氷の輪の口へ。'] as const;
/**
 * 「ミラに聞く」: by the first link that is missing now (ask.ts says which row, and which of its lines are so). What she sees; what light does; and, for
 * whoever asks a third time, plainly. dark: up on the rim, no light below yet. up: the same, asked from below. down: up on the rim, and the light has gone on
 * without him. sleep: the lamp stands in the ring, and nothing falls on it. All 案.
 */
export const HINTS = {
  dark: ['まっくらな底で、何か光ったね。', '鏡って、光が来ると、きらっとするの。', '縁の鏡の光を、底で光っている所へ。'],
  vein: ['届くのは、先っぽだけ。', 'この床の氷、ずっと奥まで続いてる。', '下の鏡から、すきとおった氷へ。光は、氷の中も通るの。'],
  free: ['雪の中に、鏡が埋まってる。', '光が当たった霜は、すぐに消えてた。', '下の鏡の光を、雪に埋もれた鏡へ。'],
  bend: BEND,
  ring: ['ひとつ起きると、ひとつ眠っちゃう。', 'あの丸いランプは、まわりじゅうを照らすのね。', '丸いランプを、輪のまんなかに。そこへ光を。'],
  up: ['お日さまの光、ここまで来てないね。', '鏡って、光が来ると、きらっとするの。', '縁の鏡の光を、下の大きな鏡へ。', '上まで、歩いて登れる坂がある。'],
  down: ['あの光、下ではどう見えるのかな。'],
  sleep: ['丸いランプ、まだ眠ってるね。', BEND[1], BEND[2]],
} as const;
/** Asked beside a glass without light, the first of `up`. */
export const UP_AT_GLASS = '……この鏡、お日さまの光が来てないね。'; // 案
/** The second of `vein`, asked in the bowl: that floor is over him, behind the ridge. */
export const VEIN_IN_BOWL = '上の床の氷、こっちまで続いてる。'; // 案

/** The pause menu's own rows here. */
export const MENU = { bright: '暗さ', steps: ['くらい', 'ふつう', 'あかるめ'], ask: 'ミラに聞く', askNow: '聞く' } as const;
