// Debug hooks for the first iron, in line, and the holds (window.__lw).
import { needOf } from '../game/holds';
import { addHooks } from './hooks';

addHooks({
  /** s the button has to be held. */
  needOf,
});
