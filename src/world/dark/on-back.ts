// What he brings into the dark crater on his back: his basket, of any size, full of iron. Down here nothing is gathered, so the iron in it
// and the small lamps that count it are not drawn; the numbers stay as they are. A mirror or the globe stands on its rim.
import { bolt } from '../../actors/bolt';
import { tools } from '../../game/tools';

/** For each level of the basket: how much further out than on his bare pack a mirror or the globe rides, and how much higher, so that it stands on the rim of the basket and not in its wall (m; the sizes are those of actors/bolt-load.ts). */
const RIDES = [[0, 0], [0.29, 0], [0.31, 0.05], [0.34, 0.14], [0.36, 0.23]] as const;
/** Only in the picture: the light knows nothing of it. */
export function rides(): { out: number; up: number } {
  const [out, up] = RIDES[Math.max(0, Math.min(RIDES.length - 1, tools.lv.basket))]!;
  return { out, up };
}
/** The iron and its lamps away (or back again). Their own code shows and hides them as before; here no eye looks at the layer they are on. */
export function hideLoad(away: boolean): void {
  for (const n of ['Load', 'LoadLamps']) {
    const o = bolt.group.getObjectByName(n);
    if (o) away ? o.layers.set(30) : o.layers.set(0);
  }
}
