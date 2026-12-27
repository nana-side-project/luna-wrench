// Debug hook for the clock of a lost player (window.__lw): lost() how far it is and what holds it; S().lost may be set.
import { headingThere, lostOut } from '../game/lost';
import { S } from '../game/state';
import { addHooks } from './hooks';

addHooks({ lost: () => ({ t: S.lost, step: S.hintLv, free: lostOut.free(), speaking: lostOut.speaking(), gathering: lostOut.gathering(), quiet: lostOut.quiet(false), heading: headingThere() }) });
