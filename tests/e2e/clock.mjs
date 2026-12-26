// A page whose clock can be held still and moved on by hand, for tests and films on a machine that draws one picture a second.
// page.addInitScript(heldClock); later in the page: __film.hold(), then __film.step(ms) for every picture. performance.now() and
// requestAnimationFrame follow it; timers and inputs stay real.
export const heldClock = () => {
  const now = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), F = (window.__film = { on: false, t: 0, q: [] });
  performance.now = () => (F.on ? F.t : now());
  window.requestAnimationFrame = (f) => (F.on ? F.q.push(f) : raf((t) => (F.on ? F.q.push(f) : f(t))));
  F.hold = () => ((F.t = now()), (F.on = true));
  F.step = (ms) => {
    F.t += ms;
    for (const f of F.q.splice(0)) f(F.t);
  };
};
