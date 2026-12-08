// Camera state shared by input, the controller, the camera rig and the story.
import { rad } from '../core/math';

export interface CamState {
  /** third person: the camera sits at this yaw around Bolt; first person: Bolt looks along -yaw */
  yaw: number;
  /** third-person elevation (radians) */
  pitch: number;
  /** third-person distance (m) */
  dist: number;
  /** first-person view on */
  fp: boolean;
  /** first-person look up/down */
  fpPitch: number;
}

/** Initial values are the prototype's; the opening and puzzles overwrite them. */
export const cam: CamState = { yaw: rad(-15), pitch: 0.26, dist: 7.5, fp: false, fpPitch: 0.1 };
