// Ability card, chapter title and banner (chapter2.md R-4/R-6, R-11, T-1), in the game's visual language: the
// ability card is a centre panel with a cyan frame (3 s); the chapter title uses the opening title's display font,
// smaller (4 s); the banner is a quiet line at the top centre (3 s). Times count play time (they hold while paused).
// The texts come from content; this module only lays them out.
import { CARDS_CH2, SAVE_V2 } from '../config/tuning';
import { reduced } from '../game/state';
import { chapterText } from '../game/chapters';
import { pdelay } from '../story/timing';

function layer(cls: string): HTMLElement {
  let el = document.querySelector<HTMLElement>('.' + cls);
  if (!el) {
    el = document.createElement('div');
    el.className = cls;
    el.hidden = true;
    el.setAttribute('aria-live', 'polite');
    document.getElementById('stage')?.appendChild(el);
  }
  return el;
}

/** Whatever card stands there goes at once (its chapter is left). */
export function clearCards(): void {
  for (const el of document.querySelectorAll<HTMLElement>('.ch2-ability,.ch2-chtitle,.ch2-banner')) {
    el.classList.remove('show');
    el.hidden = true;
  }
}
/** The chapter's name goes softly before its time: what he does now is what is looked at. */
export function endChapterTitle(): void {
  document.querySelector('.ch2-chtitle')?.classList.remove('show');
}
async function present(el: HTMLElement, ms: number): Promise<void> {
  el.classList.toggle('ch2-still', reduced());
  el.hidden = false;
  void el.offsetWidth; // restart the fade-in
  el.classList.add('show');
  await pdelay(ms, ms); // the card stays its full time even with reduced motion (only the fades go)
  el.classList.remove('show');
  if (!reduced()) await pdelay(450);
  if (!el.classList.contains('show')) el.hidden = true;
}

/** 「ミラの目　ボルトが見たものに、ミラが気づく」: a new ability, centre screen, cyan frame. */
export function showAbility(o: { title: string; sub: string }, ms: number = CARDS_CH2.ability): Promise<void> {
  const el = layer('ch2-ability');
  el.innerHTML = '<div class="ch2-ability-in"><b></b><span></span></div>';
  (el.querySelector('b') as HTMLElement).textContent = o.title;
  (el.querySelector('span') as HTMLElement).textContent = o.sub;
  return present(el, ms);
}

/** 「第2章　凍ったクレーター」 in the opening title's font, smaller (the number line's format is content's; null: without it). */
export function showChapterTitle(no: number | null, name: string, ms: number = CARDS_CH2.chapterTitle): Promise<void> {
  const el = layer('ch2-chtitle');
  el.innerHTML = '<p></p><h2></h2>';
  (el.querySelector('p') as HTMLElement).textContent = no === null ? '' : chapterText.chapterNo(no);
  (el.querySelector('h2') as HTMLElement).textContent = name;
  return present(el, ms);
}

/** A short line at the top centre (「第1章　ミラの声　クリア」, 「BOLT-7　いちばん古い記録」). */
export function showBanner(text: string, ms: number = CARDS_CH2.banner): Promise<void> {
  const el = layer('ch2-banner');
  el.textContent = text;
  return present(el, ms);
}

/** The resume greeting's "dark to bright in 1 s" (7.3). With reduced motion the screen is simply bright. */
export async function fadeFromDark(ms: number = SAVE_V2.fadeMs): Promise<void> {
  if (reduced()) return;
  const el = layer('ch2-fade');
  el.removeAttribute('aria-live');
  el.style.transition = 'none';
  el.style.opacity = '1';
  el.hidden = false;
  void el.offsetWidth;
  el.style.transition = `opacity ${ms}ms ease`;
  el.style.opacity = '0';
  await pdelay(ms + 50, ms + 50);
  el.hidden = true;
}
