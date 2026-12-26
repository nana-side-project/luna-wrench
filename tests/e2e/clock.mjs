// A page whose clock can be held still and moved on by hand, for tests and films on a machine that draws one picture a second.
// page.addInitScript(heldClock); later in the page: __film.hold(), then __film.step(ms) for every picture. performance.now() and
// requestAnimationFrame follow it; inputs stay real, and so do timers, unless __film.timers = true. __film.blind = true: the game does all its work, but nothing is drawn;
// a picture that nobody looks at then costs a slow machine nothing.
export const heldClock = () => {
  const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), F = (window.__film = { on: false, t: 0, q: [] });
  performance.now = () => (F.on ? F.t : now());
  window.requestAnimationFrame = (f) => (F.on ? F.q.push(f) : raf((t) => (F.on ? F.q.push(f) : f(t))));
  F.blind = false;
  const G = WebGL2RenderingContext.prototype;
  for (const k of ['clear', 'clearBufferfv', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
    const f = G[k];
    G[k] = function (...a) {
      if (!F.blind) f.apply(this, a);
    };
  }
  F.timers = false;
  const later = window.setTimeout.bind(window), never = window.clearTimeout.bind(window), due = new Map();
  let id = 1e9;
  window.setTimeout = (f, ms = 0, ...a) => (F.on && F.timers && typeof f === 'function' ? (due.set(++id, { at: F.t + ms, f: () => f(...a) }), id) : later(f, ms, ...a));
  window.clearTimeout = (n) => void (due.delete(n) || never(n));
  F.hold = () => ((F.t = now()), (F.on = true));
  F.step = (ms) => {
    F.t += ms;
    for (const [n, d] of [...due].sort((a, b) => a[1].at - b[1].at)) if (d.at <= F.t && due.delete(n)) d.f();
    for (const f of F.q.splice(0)) f(F.t);
  };
};
