// What is said and written beside the ship in chapter 2 (docs/design/story-script.md 2-1, 2-3 and the beginning of 2-4). Content.
export const SAY = {
  // rest
  fuel: '……あら。燃料が、3%しかないわ。',
  battery: 'あなたの電池も、もう空っぽね。少し、休んで。',
  record: '眠ってるあいだに、あなたの記録、見せてもらってもいい？',
  // prints2
  morning: 'おはよう、ボルト。……あ。あなたの見てるもの、わたしにも見える。',
  mountain: '……あの山へは、まだ行ってないわよね。',
  // crack
  cold: '船の下のほうが、なんだか寒いの。……見てくれる？',
  mended: '……ふさがった。これで、また、ためられるね。',
} as const;

/** On the screen, in the dark: the touch that opens his eyes, and what he writes as he starts. */
export const WAKE = { tap: '画面をタップして 目を開ける', name: 'BOLT-7', again: '再起動 眠りから3日' } as const;

export const CRACK = {
  title: '船の割れ目',
  goal: { t: '船の下のほうが、寒い', p: '' }, // 案
  mend: '直す',
  /** For whoever asks: what she feels, what cold looks like, and where. All 案. */
  hints: ['下のほうが、すうすうするの。', '白い霜は、寒いところにつくのよ。', '船の日かげのほう。……足もとの近く。'],
} as const;
