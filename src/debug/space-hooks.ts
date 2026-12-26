// Debug hooks for the space set of the movies (window.__lw).
import { playSpace } from '../world/space';
import { addHooks } from './hooks';

addHooks({
  /** One shot, now; false when the set is not there. */
  space: playSpace,
});
