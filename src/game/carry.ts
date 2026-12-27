// Does the part Bolt has dug up take both his hands? Speed, jump, pose and rake ask here. (Whether he has it at all is S.carry:
// throwing, handing in and digging ask that.) Pure: no scene.
import { S } from './state';
import { tools } from './tools';

/** at: he is at work on her, so what lies on his back comes into his hands. actors/bolt.ts keeps it. */
export const work = { at: false };
/** It lies strapped on the rim of his basket, from the first one on. */
export const strapped = (): boolean => S.carry && tools.lv.basket > 0 && !work.at;
/** He holds the part in his arms. */
export const carriesInArms = (): boolean => S.carry && !strapped();
