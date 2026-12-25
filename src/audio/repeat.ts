// How a sound that repeats stays bearable: the same thing said again is softer each time, a change is heard in full, and
// while the player does nothing it only reminds now and then. Pure; used by sfx.ts (levels) and follow.ts (attention).

/** What a repeating sound said last. */
export interface Said {
  key: number;
  pan: number;
  n: number;
  at: number;
}
export const unsaid = (): Said => ({ key: -1, pan: 0, n: 0, at: -1e9 });

/** Each repeat has this share of the level before it. */
const FADE = 0.78;
/** The direction moved by this much (pan, -1..1): news again. */
const PAN_NEWS = 0.25;
/** Level (floor..1) for saying `key` at `pan` now (s): 1 when anything changed or it was silent for longer than `gap`. */
export function sayAgain(m: Said, key: number, now: number, floor: number, pan = 0, gap = Infinity): number {
  if (key !== m.key || Math.abs(pan - m.pan) > PAN_NEWS || now - m.at > gap) {
    m.key = key;
    m.pan = pan;
    m.n = 0;
  } else m.n++;
  m.at = now;
  return Math.max(floor, FADE ** m.n);
}

/** The same place and the same view for this long (s): the signal steps back. */
const HEARD_ENOUGH = 6;
/** While it has stepped back: seconds between reminders, and how loud they are. */
const REMIND = 5, REMIND_LEVEL = 0.4;
/** Turned (rad) or gone (m) this far in all since the last time: the player is looking for something. */
const TURNED = (2 * Math.PI) / 180, GONE = 0.3;

/**
 * Whether the player is searching. Movement adds up from a fixed point instead of being judged per frame, so a slow turn
 * counts the same at 30 and at 120 frames per second.
 */
export class Attention {
  private x = 1e9;
  private z = 0;
  private yaw = 0;
  private pitch = 0;
  private still = 0;
  private clock = 0;
  private told = -1e9;

  /** Per frame. busy: something else shows that the player acts (a key, a finger, a jump). */
  tick(dt: number, x: number, z: number, yaw: number, pitch: number, busy: boolean): void {
    this.clock += dt;
    if (busy || Math.hypot(x - this.x, z - this.z) > GONE || Math.abs(yaw - this.yaw) > TURNED || Math.abs(pitch - this.pitch) > TURNED) {
      this.x = x;
      this.z = z;
      this.yaw = yaw;
      this.pitch = pitch;
      this.still = 0;
    } else this.still += dt;
  }

  /** A repeating signal is due: how loud (0 = not this time). insist: it may not step back now (it is being explained). */
  due(insist: boolean): number {
    const level = insist || this.still < HEARD_ENOUGH ? 1 : this.clock - this.told >= REMIND ? REMIND_LEVEL : 0;
    if (level) this.told = this.clock;
    return level;
  }
}
