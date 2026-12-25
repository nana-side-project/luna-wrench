// The words above Bolt's head: what he can do here (#prompt), and in the opening what to press (#cue). They stand in the
// upper middle, a little over his head, never on his body nor on the ground before him; when he hops and there is no
// room they wait. A thin line under the words fills while a button is held.
import { SIGHT } from '../config/tuning';
import { D } from './dom';
import { overHead, type Box } from './sight-rules';
import { boltBox, tipBox, view } from './view';

/** Where the words stand now (null: there are none); Bolt's sight keeps clear of them. */
export const headWords = { box: null as Box | null };

interface Place {
  el: HTMLElement;
  y: number;
  text: string;
  w: number;
  h: number;
  t: string;
  room: boolean;
}
const place = (el: HTMLElement): Place => ({ el, y: 0, text: '', w: 0, h: 0, t: '', room: true });
const prompt = place(D.prompt), cue = place(D.cue);
/**
 * The lowest edge of what stands at the top in the middle: read now and then, not every frame. arc: the same, with the
 * words inside the open arc of puzzle 2's signal, for a low screen.
 */
const top = { y: 0, arc: 0 };

function readTop(): void {
  const o = D.stage.getBoundingClientRect().top, wide = view.w * 0.2;
  top.y = top.arc = 0;
  for (const el of [D.compass, D.sig, D.clock, D.hint, D.toast]) {
    if (el.hidden || getComputedStyle(el).visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width && Math.abs((r.left + r.right) / 2 - view.w / 2) < wide) {
      top.y = Math.max(top.y, r.bottom - o + 4);
      top.arc = Math.max(top.arc, el === D.sig ? r.top - o + r.height * 0.36 : r.bottom - o + 4);
    }
  }
}

function put(p: Place, on: boolean): Box | null {
  const { el } = p;
  if (!on) {
    p.y = 0;
    return null;
  }
  const text = el.textContent || '';
  if (text !== p.text || !p.w) {
    p.text = text;
    el.classList.add('over-head'); // its letters and margins are part of the size
    p.w = el.offsetWidth;
    p.h = el.offsetHeight;
  }
  const b = boltBox, mid = view.w / 2, bx = (b.x0 + b.x1) / 2, head = Math.min(b.y0, tipBox.y0);
  const high = b.there && overHead(head, top.y, view.h, p.h) === null ? Math.max(top.arc, Math.min(top.arc + 16, head - SIGHT.headGap - p.h)) : top.y; // inside the arc as low as he leaves room
  const want = b.there ? overHead(head, high, view.h, p.h) : Math.max(top.y, view.h * SIGHT.headRest);
  // no room over him: beside him is as good
  const clear = !b.there || Math.abs(bx - mid) > (p.w + b.x1 - b.x0) / 2 + 8;
  if (want !== null) p.y = p.y ? p.y + (want - p.y) * 0.35 : want;
  else if (clear) p.y = Math.max(top.y, view.h * SIGHT.headRest);
  // easing never carries them onto him, or into what stands above
  if (want !== null && b.there) p.y = Math.max(high, Math.min(p.y, Math.max(want, head - 2 - p.h)));
  const x = !b.there || Math.abs(bx - mid) < SIGHT.headSnap ? mid : Math.max(p.w / 2 + SIGHT.headSide, Math.min(view.w - p.w / 2 - SIGHT.headSide, bx));
  const room = want !== null || clear;
  if (room !== p.room) {
    p.room = room;
    el.classList.toggle('no-room', !room);
  }
  const x0 = (want === null && clear ? mid : x) - p.w / 2, t = `translate(${x0.toFixed(1)}px,${p.y.toFixed(1)}px)`;
  if (t !== p.t) el.style.transform = p.t = t;
  return room ? { x0, y0: p.y, x1: x0 + p.w, y1: p.y + p.h } : null;
}

const read = { n: 0, on: false };
/** Per frame, after updateView(). */
export function placeHeadWords(): void {
  // while he is not on the picture (his eyes are still shut) the cue keeps its place in the middle
  const say = !D.prompt.hidden, call = !D.cue.hidden && boltBox.there;
  if (!call && cue.t) {
    D.cue.style.transform = cue.t = '';
    D.cue.classList.remove('over-head');
  }
  if (!say && !call) {
    read.on = false;
    headWords.box = null;
    prompt.y = cue.y = 0;
    return;
  }
  if (!read.on || --read.n <= 0) {
    read.on = true;
    read.n = 20;
    readTop();
  }
  headWords.box = put(prompt, say) ?? put(cue, call);
}
