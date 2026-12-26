// The words of the interface in the gathering time (docs/design/gathering.md, D). Content: main.ts registers them once.
// No line here is new: Mira's calls are words she already has. New ones are shown to the owner first.
import { gatherText, type GatherCall } from '../../game/gather';
import { benchText } from '../../ui/bench-menu';

/** After a quiet minute, by the part that comes next. */
const CALLS: Readonly<Record<number, GatherCall>> = {
  2: { text: '……ボ……ル……ト？', speed: 150 }, // the first word she ever said to him (story/first-word.ts)
  3: { text: '……ボルト？　いるよね。', speed: 70 }, // these two from chapters/common/lines.ts
  4: { text: 'ゆっくりでいいよ。わたし、ここにいるから。', speed: 70 },
};

/** 「0.8 → 1.3m」, or only what it will be when he has none yet. */
const step = (unit: string, digits = 0) => (from: number, to: number): string => (from ? `${from.toFixed(digits)} → ` : '') + (digits ? to.toFixed(digits) : to.toLocaleString('en-US')) + unit;

export function registerGatherText(): void {
  Object.assign(benchText, {
    tools: {
      width: { what: '歩くだけで、砂が集まる', gives: step('m', 1) },
      basket: { what: '一度に、たくさん運べる', gives: step('つぶ') },
      throw: { what: '遠くから、船にとどく', gives: step('m') },
      pull: { what: 'わきの砂も、集まる', gives: step('m', 1) },
    },
    bank: '船の砂',
    give: '長押しでわたす',
    close: 'とじる',
    missing: (n: number) => `あと${n.toLocaleString('en-US')}`,
    free: 'つくれる',
    later: 'いまは、ここまで',
    max: 'MAX',
  });
  Object.assign(gatherText, {
    goal: { t: 'ミラに、次の部品のことを聞く', p: 'ロケットのそばで聞ける' },
    dig: '鉄を掘る',
    digButton: '長押しで鉄を掘る',
    ask: '次の部品のことを聞く',
    askButton: '次の部品を聞く',
    give: '砂をわたす',
    giveButton: '長押しでわたす',
    full: '背中が、いっぱい',
    back: '背中',
    ship: '船',
    iron: '鉄',
    port: '砂の入れ口',
    bench: '作業台',
    benchOpen: '作業台を開く',
    benchOpenButton: '作業台',
    benchRaise: '作業台をつくる',
    benchRaiseButton: 'つくる',
    remind: '作業台で強化する',
    tools: { width: 'はば', basket: 'かご', throw: '投げる', pull: '引きよせ', legs: 'あし', teeth: '歯', aim: 'ねらい', auto: 'じどう渡し' },
    shelf: '船が直ると、作業台に棚が1つ増える',
    lead: { dig: '黒い砂を掘る', bring: 'ロケットへ、砂をわたす', raise: 'ロケットのわきで、作業台をつくる', open: '作業台で、道具をつくる' },
    throwButton: '投げる',
    ball: '投げた砂',
    ballHint: '玉にさわると、また投げられる',
    centre: 'まんなか',
    view: '視点',
    viewBehind: 'うしろから',
    viewEyes: 'ボルトの目',
    call: (next: number) => CALLS[next] ?? null,
  });
}
