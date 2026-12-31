// The work on the crack as sums: the runner's lists begin at a broken ship, but she stands mended here, and nothing in this one moves her.
import { CRACK_WORK } from '../../../config/ch2-ship';
import { DUST } from '../../../config/ship';
import { prepare, valuesAt, type Play } from '../../../story/mend-score';

export function crackPlay(): Play {
  const p = prepare(4, CRACK_WORK), whole = { ...valuesAt(4, 0), dust: DUST.at[4] };
  return { ...p, after: p.after.map(() => ({ ...whole })) };
}
