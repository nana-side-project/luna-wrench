// Later packs: files the start does not need. They are fetched quietly once play has begun (src/core/packs.ts). One entry per
// set of files that belong together; `?url` keeps each a file of its own beside the page.
// The single-file build cannot fetch and has no room for them: vite.single.config.ts puts packs-none.ts in this file's place.
import cabinUrl from './models/cabin.glb?url';
import workshopUrl from './models/workshop.glb?url';

export const PACKS = {
  /** the ship's cabin: the short movies (src/story/movies) */
  cabin: { cabin: cabinUrl },
  /** Yui's workshop and Yui: the movie of chapter 2 (fetched only once somebody calls onPack() for it) */
  workshop: { workshop: workshopUrl },
} as const satisfies Record<string, Record<string, string>>;
