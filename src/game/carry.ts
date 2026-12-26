// Does the part Bolt has dug up take both his hands? Speed, jump, pose and rake ask here. (Whether he has it at all is S.carry:
// throwing, handing in and digging ask that.)
import { S } from './state';

/** He holds the part in his arms. Later: not when it lies strapped on his basket. */
export const carriesInArms = (): boolean => S.carry;
