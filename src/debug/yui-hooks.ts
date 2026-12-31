// The movie of the workshop (docs/design/ch2-run.md): __lw.yuiAt(second): one moment of it, standing still (null: away with it). __lw.yuiState(): where it is.
import { bolt } from '../actors/bolt';
import { actor } from '../actors/bolt-stage';
import { yuiAt, yuiState } from '../story/movies/e-yui';
import { addHooks } from './hooks';

addHooks({
  yuiAt,
  yuiState,
  /** Nothing of a memory is left on Bolt: he stands on the plain with his head on. */
  boltWhole: (): boolean => !actor.on && ['Bolt_Head', 'Bolt_Antenna', 'Bolt_Wrench'].every((n) => bolt.group.getObjectByName(n)!.scale.x > 0.99) && bolt.group.visible,
});
