// How gathering feels: what is seen and heard when dark sand is scooped up, lies on Bolt's back, runs into the ship, and
// how the ship answers. It only listens to game/iron.ts and never changes an amount. For now the least that plays.
import { cue } from '../audio/sfx';
import { onIron } from '../game/iron';
import { callOut } from '../world/mira-lights';

export function initGatherFeel(): void {
  onIron('pourStart', () => cue('scoop'));
  onIron('pourEnd', (e) => {
    if (e.n) callOut(0.35);
  });
}

/** Once a frame, with the frame's real time (not while the game is paused). */
export function stepGatherFeel(_rdt: number): void {}
