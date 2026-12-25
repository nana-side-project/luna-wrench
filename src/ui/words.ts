// 「ミラのことば」: the lines she has said and that stood there whole, for reading them again in the pause menu
// (ui/menu.ts). Kept in the save. The words of others (the ship's alarm, Yui) are not hers.
import { WORDS } from '../config/tuning';

let said: string[] = [];

/** She has said this. Words said again are not listed twice: they move to the end. */
export function keepWord(text: string): void {
  const t = text.trim();
  if (!t) return;
  said = said.filter((w) => w !== t);
  said.push(t);
  if (said.length > WORDS.keep) said.splice(0, said.length - WORDS.keep);
}
/** Newest first. */
export const words = (): string[] => [...said].reverse();
export function clearWords(): void {
  said = [];
}
/** For the save, oldest first. */
export const wordsData = (): string[] => [...said];
/** From a save (anything that is not a list of short texts is left out). */
export function loadWords(v: unknown): void {
  said = [];
  if (Array.isArray(v)) for (const w of v) if (typeof w === 'string' && w.length <= WORDS.longest) keepWord(w);
}
