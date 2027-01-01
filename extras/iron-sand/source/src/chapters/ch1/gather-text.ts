// The words of the interface for gathering iron, the first of it in line, and the workbench (docs/design/gathering.md, D;
// docs/design/healing-ship/build.md, section 3). Content: main.ts registers them once. New ones are shown to the owner first.
import { gatherText } from '../../game/gather';
import { benchText } from '../../ui/bench-menu';

/** 「0.8 → 1.3m」, or only what it will be when he has none yet. */
const step = (unit: string, digits = 0) => (from: number, to: number): string => (from ? `${from.toFixed(digits)} → ` : '') + (digits ? to.toFixed(digits) : to.toLocaleString('en-US')) + unit;

export function registerGatherText(): void {
  Object.assign(benchText, {
    tools: {
      width: { what: '歩くだけで、砂が集まる', gives: (from: number, to: number) => `はば ${step('m', 1)(from, to)}` },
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
    goal: { t: '船の穴を、鉄でふさぐ', p: '' },
    dig: '鉄を掘る',
    digButton: '長押しで鉄を掘る',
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
    tools: { width: '熊手', basket: 'かご', throw: '投げる', pull: '引きよせ', legs: 'あし', teeth: '歯', aim: 'ねらい', auto: 'じどう渡し' },
    shelf: '船が直ると、作業台に棚が1つ増える',
    lead: { dig: '黒い砂を掘る', bring: 'ロケットへ、砂をわたす', raise: '作業台をつくる', open: '作業台で、道具をつくる', comb: '黒い砂の上を歩く', seal: 'ロケットへ、砂をわたす' },
    torn: '……コエ……ガ……ザザッ……',
    throwButton: '投げる',
    ball: '投げた砂',
    ballHint: '玉にさわると、また投げられる',
    centre: 'まんなか',
    view: '視点',
    viewBehind: 'うしろから',
    viewEyes: 'ボルトの目',
  });
}
