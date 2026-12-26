// The words of the interface in the gathering time (docs/design/gathering.md, D). Content: main.ts registers them once.
// No line here is new: Mira's calls are words she already has. New ones are shown to the owner first.
import { gatherText, type GatherCall } from '../../game/gather';

/** After a quiet minute, by the part that comes next. */
const CALLS: Readonly<Record<number, GatherCall>> = {
  2: { text: '……ボ……ル……ト？', speed: 150 }, // the first word she ever said to him (story/first-word.ts)
  3: { text: '……ボルト？　いるよね。', speed: 70 }, // these two from chapters/common/lines.ts
  4: { text: 'ゆっくりでいいよ。わたし、ここにいるから。', speed: 70 },
};

export function registerGatherText(): void {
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
    lead: { dig: '黒い砂を掘る', bring: 'ロケットへ砂を投げる', raise: '作業台をつくる', open: '作業台で、道具をつくる' },
    throwButton: '投げる',
    ball: '投げた砂',
    centre: 'まんなか',
    view: '視点',
    viewBehind: 'うしろから',
    viewEyes: 'ボルトの目',
    call: (next: number) => CALLS[next] ?? null,
  });
}
