// Debug hooks for the dark iron sand and the signs of puzzles 1 to 3 (window.__lw): __lw.iron(x, z) its amount 0..1,
// __lw.filings() grains standing at his boots, __lw.scars() where the pump bounced, __lw.pipe() the pump's pipe,
// __lw.matchMoment() how far the light of a matched photo is,
// __lw.reply() the core's answers, __lw.noticed() 0..1 how far Bolt has turned his eyes to what he noticed.
import { notice } from '../actors/bolt';
import { filingCount } from '../fx/filings';
import { pipeSeen } from '../puzzles/p1-photo';
import { matchMoment } from '../fx/photo-match';
import { coreReply } from '../puzzles/p3-shadow';
import { PUMP_SCARS, ironAt } from '../world/iron';
import { addHooks } from './hooks';

addHooks({
  iron: ironAt,
  filings: filingCount,
  scars: () => PUMP_SCARS.map(({ x, z }) => ({ x, z })),
  pipe: pipeSeen,
  matchMoment,
  reply: coreReply,
  noticed: () => notice.k,
});
