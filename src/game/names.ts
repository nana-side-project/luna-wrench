// What the game calls her. Until she has said her own name (the reward of puzzle 1) she is only 「ロケット」: the player
// must first understand that the rocket is the one speaking. Labels, not lines; the pure parts are unit-tested.
import { inLaterChapter } from './chapters';
import { S } from './state';

export type Stage = 'unnamed' | 'new' | 'known';
/** unnamed: the opening and puzzle 1. new: puzzle 2, where the name is still explained. known: from puzzle 3 on. */
export const stageOf = (p: number, later: boolean): Stage => (later || p >= 3 ? 'known' : p === 2 ? 'new' : 'unnamed');

/** The name tag over Mira's subtitle. first: the first line after 「つづきから」, which explains her once more. */
export const tagFor = (stage: Stage, first: boolean): string => (stage === 'unnamed' ? 'ロケット' : stage === 'new' || first ? 'ミラ　ロケットのAI' : 'ミラ');

/** The next line is the first one after 「つづきから」. */
export const greeting = { first: false };
/** A movie may be ahead of the puzzle count: right after puzzle 1's reward she has said her name. */
export const cast = { stage: null as Stage | null };
const stage = (): Stage => cast.stage ?? stageOf(S.p, inLaterChapter());
export const miraTag = (): string => tagFor(stage(), greeting.first);
/** She has not said her name yet. */
export const unnamed = (): boolean => stage() === 'unnamed';
/** 「ロケットの声」, later 「ミラの声」. */
export const rocketName = (): string => (unnamed() ? 'ロケット' : 'ミラ');
