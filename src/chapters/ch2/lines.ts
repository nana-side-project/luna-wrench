// The few words of chapter 2's own frame (package flow). Everything that is said stands with its station.
import { rocketName } from '../../game/names';

/** Chapter 1's words for the edge of her voice (actors/controller.ts), for the evening's rules. */
export const EDGE = (): string => `これ以上離れると、${rocketName()}との通信が届かない`;
/** The chapter's name: its card stands once, where he first looks down into the crater. */
export const TITLE = '凍ったクレーター';
/** Rows of the pause menu. */
export const MENU = {
  ask: 'ミラに聞く', askNow: '聞く',
  record: 'ボルトの記録', recordNow: '見る',
  /** what the old print has told him: how long he was awake each time */
  records: [['1回目', '記録なし'], ['2回目', '停止から14日'], ['3回目', '眠りから3日']] as [string, string][],
};
/** The card at the end of this run. */
export const END = {
  title: 'つづく',
  text: 'まっくらな底に、光がともった。',
  walk: 'このまま歩く',
  again: 'オープニングから遊ぶ',
  sure: { q: 'いまの続きは消えます。はじめから遊びますか？', yes: 'はじめから遊ぶ', no: 'やめる' },
  memories: '思い出を見る',
};
