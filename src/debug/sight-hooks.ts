// Debug hooks for the words and circles on the picture (window.__lw):
// sight(): what Bolt's sight frames now; sightState(): why a thing has no circle; headWords(): where the words above his head stand; bolt: his box on the screen.
// words(): what 「ミラのことば」 lists, newest first. lampAt() / lastHint(): what the work lamp and the last hint point at; lampLight(): how
// bright the lamp's light is. lookAz(): the azimuth the view is turned to (degrees).
import { sightMarks, sightState } from '../ui/sight';
import { headWords } from '../ui/overhead';
import { boltBox } from '../ui/view';
import { words } from '../ui/words';
import { lampAt, lastHintAt } from '../puzzles/last-hint';
import { LAMP } from '../world/lamp';
import { cam } from '../camera/state';
import { addHooks } from './hooks';

addHooks({
  sight: sightMarks,
  sightState,
  headWords: () => ({ box: headWords.box, bolt: { ...boltBox } }),
  words,
  lampAt,
  lampLight: () => LAMP.spot.intensity,
  lastHint: lastHintAt,
  lookAz: () => (((-cam.yaw * 180) / Math.PI) % 360 + 360) % 360,
});
