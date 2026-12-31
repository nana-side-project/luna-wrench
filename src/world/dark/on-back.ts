// What he brings into the dark crater on his back: his basket, of any size, full of iron. Down here nothing is gathered, so the iron in it
// and the small lamps that count it are not drawn; the numbers stay as they are. A mirror or the globe hangs behind it.
import { bolt } from '../../actors/bolt';
import { tools } from '../../game/tools';

/** m the basket of each level reaches back from his pack (the sizes are those of actors/bolt-load.ts). */
const DEPTH = [0.3, 0.3, 0.35, 0.4, 0.44] as const;
/** How much further out than without a basket something hangs behind it, and how much higher over the two large ones. Only in the picture. */
export function basketDepth(): { out: number; up: number } {
  const lv = Math.min(DEPTH.length - 1, tools.lv.basket);
  return { out: DEPTH[lv]! - 0.3, up: lv >= 3 ? 0.1 : 0 };
}
/** The iron and its lamps away (or back again). Their own code shows and hides them as before; here no eye looks at the layer they are on. */
export function hideLoad(away: boolean): void {
  for (const n of ['Load', 'LoadLamps']) {
    const o = bolt.group.getObjectByName(n);
    if (o) away ? o.layers.set(30) : o.layers.set(0);
  }
}
