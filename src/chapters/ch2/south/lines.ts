// Every word of 2-4 from the ship to the rim (docs/design/story-script.md 2-4; not a letter may change). 案: drafts, the owner sees them on the test page.
/** What she says on the way south, in this order; the photo comes after the second. */
export const WAY = [
  'あなたの記録、どこも、こわれてなかったわ。',
  '……でも、場所の分からない写真が、1枚だけ。',
  '『となりの船』って、わたしのことね。……わたし、何をあげたのかしら。',
  '水があれば、燃料は作れるの。……氷があるのは、南。',
  '行ってみましょうか。……何を引きずったあとなのか、わたしも知りたい。',
] as const;
export const REACHED = '届いた。';
export const SMALL_STEPS = '……帰りだけ、歩幅が、こんなに小さい。';
export const DARK_IS_FINE = 'わたしは、暗いの平気よ。';

/** 案 */
export const GOAL = { relay: 'ミラの声を、谷のおくまで', trail: '何を引きずったあとか、たしかめる' } as const;
/** 案: 立ててみる. The other is the game's own word for it. */
export const ACT = { try: '立ててみる', set: '立てる' } as const;
/** 案: only for who is lost and asks. */
export const RELAY_HELP = {
  straight: '声は、まっすぐしか届かないみたい。',
  jumped: '跳んだとき、ランプがついたね。',
  high: '高いところだと、どうかしら。',
  hill: 'となりの丘の上、よく見えそう。',
} as const;
/** 案 */
export const TRAIL_HELP = {
  which: '何かを引いた あとは、どれかしら。',
  stone: '石のまわりのは……足あとだけ、ね。',
  dark: '溝、暗いほうへ続いてる。',
  jump: 'ここで、跳んだのね。',
  out: '……跳べば、出られそう。',
  on: '溝、もっと先まで続いてる。',
} as const;
export const TITLE = { relay: '声の届くところ', trail: '古い足あと' } as const;
/** What the photo and the card are to one who has them read out. */
export const LABEL = { photo: '場所の分からない写真。押すと大きさが変わる' } as const;
