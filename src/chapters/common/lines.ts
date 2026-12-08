// Lines shared by every chapter from chapter 2 on (chapter2.md 7.1-7.3). Content: systems never import this file;
// main.ts calls registerCommonLines() once and the systems keep what is registered.
import { registerNudgeLines, registerPhrasing } from '../../game/hints';
import { chapterText } from '../../game/chapters';

/** 7.2 ひと声: Mira's idle nudge after 40 s without input (not a hint; also when hints are off). */
export const IDLE_NUDGES = [
  '月って、静かね。',
  '……ボルト？　いるよね。',
  'ゆっくりでいいよ。わたし、ここにいるから。',
  'ねえ、いま何を見てるの？',
  '地球は、いまごろ朝かな。',
];

/** 4 / 7.1: directions in hints are told from where Bolt is facing ({向き}), 8 sectors clockwise from the front. */
export const REL_DIRS = ['正面', '右ななめ前', '右', '右ななめうしろ', 'うしろ', '左ななめうしろ', '左', '左ななめ前'];
/** {距離} under 6 m. */
export const NEAR = 'すぐそこ';

/** 7.3: the first line of every resume greeting (never 「おかえり」: that word is kept for the ending). */
export const RESUME_FIRST = '……ボルト？　よかった、つながった。';

/** 3.8: the checklist card's title when a chapter gives none. */
export const CHECKLIST_TITLE = 'ここでやること';
/** R-11: the chapter title card's first line (「第2章」, then the chapter's name). */
export const chapterNo = (no: number): string => `第${no}章`;

export function registerCommonLines(): void {
  registerNudgeLines(IDLE_NUDGES);
  registerPhrasing({ sectors: REL_DIRS, near: NEAR });
  chapterText.resumeFirst = RESUME_FIRST;
  chapterText.checklistTitle = CHECKLIST_TITLE;
  chapterText.chapterNo = chapterNo;
}
