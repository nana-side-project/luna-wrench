// What is seen when a part has been fitted: the ship mends herself with it (docs/design/healing-ship/build.md, 2.4).
// Numbers: HEAL in config/ship.ts, poses: world/ship-pose.ts. EMPTY for now.

/**
 * The healing of part n (1..4). flow.finishInstall() calls it when the part is on her and the save is made, before the test fire
 * and the reward. It may set S.phase to 'cine' and move Bolt and the camera (OP.cineCam), and has to give S.phase and the
 * camera back. One tap or push of the stick ends it at once; however it ends, she stands as shipPose(n) has her. It never rejects.
 */
export async function heal(_n: 1 | 2 | 3 | 4): Promise<void> {}
