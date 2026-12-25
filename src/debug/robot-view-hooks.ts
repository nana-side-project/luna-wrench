// Debug hooks for Bolt's sight (window.__lw): the scenes that are not in the game yet (sleep, wake without the
// self-check) can be looked at, and tests can read its state.
import { robotView } from '../ui/robot-view';
import { addHooks } from './hooks';

addHooks({
  robotView: () => robotView.mode(),
  robotSleep: (ms?: number) => robotView.sleep(ms),
  robotWake: () => robotView.wake(),
  robotOff: () => robotView.off(),
});
