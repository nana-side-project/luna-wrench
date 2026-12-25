// The words of the interface in the gathering time (docs/design/gathering.md, D). Content: main.ts registers them once.
// No line of Mira's is here: new ones are shown to the owner first.
import { gatherText } from '../../game/gather';

export function registerGatherText(): void {
  Object.assign(gatherText, {
    goal: { t: 'ミラに、次の部品のことを聞く', p: 'ロケットのそばで聞ける' },
    ask: '次の部品のことを聞く',
    askButton: '次の部品を聞く',
    give: '砂をわたす',
    giveButton: '砂をわたす',
    full: '背中が、いっぱい',
    back: '背中',
    ship: '船',
  });
}
