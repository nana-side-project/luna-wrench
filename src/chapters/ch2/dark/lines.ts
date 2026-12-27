// Everything that is said and written on the visit to the dark crater floor (docs/design/dark-floor.md). Content. Lines marked
// 案 are drafts of this trial; all others are from docs/design/chapter2.md 2-4, 2-6, 3 and 5.1, some of them shortened.
export const SAY = {
  start: ['見て。光が、下まで。'],
  frost: ['……霜。何十億年も、ここで光を待ってたのかな。'],
  floor: ['着いた……。床は、ぜんぶ永久影。'],
  lookUp: ['あの縁の鏡、見える？　日の光を受けてる。'],
  face: ['あ……鏡に、誰か映ってる。', '……あなた？', 'ふふ。そんな顔、してたのね。'],
  glint: ['……あれ？　いま、暗がりで何か光った。'],
  plates: [
    ['反射板！　光を、来た方向にそのまま返す板よ。'],
    ['また、あった。三角の先が、次を指してる。'], // 案
    ['岩のかげにも。……ちゃんと考えて置いたのね。'],
  ],
  /** The fallen mirror comes into the lamp. */
  fallen: ['2枚目の鏡。……倒れてる。'], // 案（後半）
  raised: ['縁の鏡と合わせて、3枚。……だれかが、ここに光の道を作ろうとしてたんだ。'], // 案（「あなた」を「だれか」に）
  aim: ['次は、この光を氷まで。……あそこの、くぼみよ。'], // 案
  first: ['届いた！　次は、奥の鏡ね。'],
  sand: ['わ……砂が舞うと、光の通り道が見えるのね。'],
  rock: ['岩に当たってる。……まわり道させよう。'],
  wall: ['壁に当たってる。'],
  close: ['おしい！　すぐ横。'],
  dry: ['その鏡には、まだ光が来てないよ。まんなかの鏡から、順番に。'],
  ice: ['……光が、届いた。', 'ここに光が当たるのは、何十億年ぶりかな。……もしかしたら、はじめてかも。'],
  grains: ['……白い、湯気みたい。', 'この景色……前にも、見た。'],
} as const;

export const GOAL = {
  down: { t: 'クレーターの底へおりる', p: '光の柱が落ちている所まで' },
  mirror: { t: '光を受けている鏡を見る', p: '床のまんなかの、明るい鏡' },
  find: { t: '暗がりで光るものを探す', p: 'ライトを、ゆっくり左右に向けてみて' },
  go: { t: '光ったほうへ行く', p: '近づくと、何かわかりそう' }, // 案
  follow: (n: number) => ({ t: '反射板をたどる', p: `三角の先が、次の反射板（${n}/3）` }),
  fallen: { t: '三角の先に、何かある', p: '最後の反射板が指すほうへ' },
  raise: { t: '倒れた鏡を起こす', p: '鏡のそばで「起こす」' },
  near: { t: '鏡で、光を氷まで届ける', p: 'まんなかの鏡のそばで「向ける」' },
  far: { t: '鏡で、光を氷まで届ける', p: '奥の鏡のそばで「向ける」' },
  done: { t: '氷に、光が届いた', p: '試遊はここまで。このまま歩けます' },
} as const;

export const TITLE = { chapter: '凍ったクレーター', plates: '暗がりの反射板', mirrors: '光をつなぐ' };
export const HOW = { aim: 'スティックを左右に　鏡が回る', aimKeys: '<kbd>A</kbd><kbd>D</kbd>で鏡が回る　<kbd>E</kbd>で、はなれる' };
export const MARK = { near: 'まんなかの鏡', far: '奥の鏡', ice: '氷' };

/** 「ミラに聞く」, and what she says by herself to somebody who seems lost. {向き}, {距離}: game/hints.ts. */
export const HINTS = {
  plates: {
    lines: [
      '暗がりで、何かが光ったの。ライトを向けて、探してみて。',
      '反射板は、照らした人にだけ、まぶしく光り返すの。ゆっくり回って、「ピン」が速くなるほうへ。',
      '次の反射板は、{向き}。{距離}メートルくらい。',
    ],
    fallen: '三角の先は、{向き}。{距離}メートルくらい。', // 案
  },
  mirrors: {
    lines: [
      '縁の鏡の光を、鏡から鏡へ、氷までリレーするの。',
      '光はまっすぐ進んで、鏡で曲がる。鏡のそばで「向ける」を押して、回してみて。',
    ],
    near: 'まんなかの鏡は、大きな岩をよけて、奥の鏡へ。',
    far: '奥の鏡を、氷のくぼみへ。',
  },
} as const;
