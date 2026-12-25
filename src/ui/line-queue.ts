// The lines Mira still has to say: one after the other, none lost. Pure (tests/unit/line-queue.test.ts); ui/text.ts
// says them.
// - A line waits behind the one on the screen. A reaction (`now`) goes first.
// - A line belongs to its moment: once the puzzle has moved on (or a new scene has begun) it is not said any more, and
//   a `brief` one (an answer to what Bolt did just then) not after a few seconds either.
import { TEXT } from '../config/tuning';

/** How a line takes its place. */
export interface LinePlace {
  /** a reaction: before everything that waits, and the line on the screen gives way to it */
  now?: boolean;
  /** it only makes sense at once: it is not said late, and not again after another line cut it short */
  brief?: boolean;
}
export interface Waiting<O extends LinePlace = LinePlace> {
  text: string;
  speed?: number;
  o: O;
  /** the scene and the moment of the puzzle it was meant for */
  scene: number;
  moment: string;
  /** playNow() when it was asked for */
  t: number;
  /** its place in the order of asking (set by add) */
  n: number;
  /** said, or given up */
  done: () => void;
}

export class LineQueue<O extends LinePlace = LinePlace> {
  private items: Waiting<O>[] = [];
  private asked = 0;
  get length(): number {
    return this.items.length;
  }
  /** False when all these words wait already: they are said once. */
  add(lines: Waiting<O>[]): boolean {
    const fresh: Waiting<O>[] = [];
    for (const l of lines) {
      if (this.items.some((w) => w.text === l.text)) l.done();
      else fresh.push(l);
      l.n = ++this.asked;
    }
    if (fresh[0]?.o.now) this.items.unshift(...fresh);
    else this.items.push(...fresh);
    return fresh.length > 0;
  }
  /** A line that was cut short: next again, after the reaction that cut in. */
  putBack(l: Waiting<O>): void {
    const i = this.items.findIndex((w) => !w.o.now || w.n < l.n);
    // lines asked for together with it come after it
    const at = this.items.findIndex((w) => w.n > l.n && w.o === l.o), to = i < 0 ? this.items.length : i;
    this.items.splice(at < 0 ? to : Math.min(at, to), 0, l);
  }
  /** The next line whose moment has not passed; those whose moment has are given up. */
  take(t: number, scene: number, moment: string): Waiting<O> | null {
    for (let w = this.items.shift(); w; w = this.items.shift()) {
      if (w.scene === scene && w.moment === moment && !(w.o.brief && t - w.t > TEXT.briefMs)) return w;
      w.done();
    }
    return null;
  }
  clear(): void {
    for (const w of this.items.splice(0)) w.done();
  }
}

/**
 * ms a line of `n` characters stands on the screen in play, from its first character on: about three seconds, longer
 * lines longer.
 */
export const readMs = (n: number): number => TEXT.readBase + TEXT.readChar * n;
/** The least time for lines whose scene sets their pace (films, the test fire): only a long one stays longer than it did. */
export const beatMs = (n: number): number => TEXT.beatBase + TEXT.beatChar * n;
