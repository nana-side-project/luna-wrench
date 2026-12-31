// 「ユイの工房」, chapter 2: BOLT-7's record #0001, through his own eyes (story-script.md 2-2). STUB (package yui).
import type { Movie } from './index';

export const yui: Movie = {
  id: 'c2-yui',
  chapter: 2,
  after: 0,
  title: 'ユイの工房',
  body: async (q) => {
    await q.hold(300);
  },
};
