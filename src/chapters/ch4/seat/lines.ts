// Everything that is said and written in 「いない席」 (docs/design/story-script.md, c4-seat and c4-two). Content. The lines in SAY are the
// script's own words. Nothing here names what the hole wants; the third answer to whoever asks says what his shadow can do.
export const SAY = {
  begin: '灯りがもどったら、少し、思い出せたの。……映してみるね。',
  us: '落ちる前の、わたしたち。',
  lamp: 'あなたの席の灯りだけは、残したのに。',
  held: '柱、折れなかったの。……どうしてか、分からなかった。',
  you: '…………あなた、だったの。',
} as const;
/** Seen, not said: the buckle of the empty seat. */
export const CLICK = 'カチ';
/** 「ミラに聞く」. She never answers unasked. */
export const ANSWERS = [
  'あのとき、灯りを消したの。だから、わたしには見えてない所があるの。',
  '柱の、いちばん下。……そこだけ、記憶が抜けてる。',
  '丸くて、うでが2本。……大きさは、灯りとの近さで変わるのね。',
] as const;
export const REACH = '手をのばす';
export const TITLE = 'いない席';
/** The card at the end of the trial. */
export const END = { t: TITLE, p: '', lead: '試遊はここまで。このまま歩けます' } as const;
export const MENU = { ask: 'ミラに聞く', askNow: '聞く' } as const;
