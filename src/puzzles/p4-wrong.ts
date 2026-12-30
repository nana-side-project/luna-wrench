// Puzzle 4: what Mira answers in a shadow that is not the one, in turn. The first says that it is cold; only then can there be
// another place that is cold too. Pure (tests/unit/words.test.ts).
const WRONG = ['寒い……足元も、きらきらしてる。でも、地球が見えるわ。ここじゃない。', 'ここも寒いね。……でも、地球がこっちを見てる。違うみたい。'] as const;

/** n: how many she has said since the puzzle began. */
export const wrongShadow = { n: 0, next: (): string => WRONG[wrongShadow.n++ % 2]! };
