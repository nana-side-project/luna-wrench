// What the single-file build knows of the later packs: their names and nothing else. An empty address means "not in this
// build"; whoever asks for the pack gets a clean no at once (src/core/packs.ts).
export const PACKS = { cabin: { cabin: '' }, workshop: { workshop: '' } } as const satisfies Record<string, Record<string, string>>;
