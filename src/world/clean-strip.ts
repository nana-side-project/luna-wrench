// The strip of the plain where he lies down at the end of chapter 1 and finds the old prints when he wakes: the player may have dug, raked and
// trodden it. It is smoothed once in a save, behind the dark, so that then only the way he came lies there (docs/design/ch2-parts/flow.md, "Old saves").
import { clearMarks } from '../fx/ground-marks';
import { uncomb } from './comb-lines';
import { smoothDug } from './iron-dug';

/** m: the union of what the shots beside his sleeping place see */
export const STRIP = { x0: -4.5, z0: 24, x1: 3, z1: 46 } as const;
export function cleanStrip(): void {
  const { x0, z0, x1, z1 } = STRIP;
  smoothDug(x0, z0, x1, z1);
  for (let x = x0; x <= x1; x += 0.5) for (let z = z0; z <= z1; z += 0.5) uncomb(x, z, 0.4);
  clearMarks(x0, z0, x1, z1);
}
