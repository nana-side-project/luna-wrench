// Entry: load the models, then import the game. The game's modules build the world as they are imported, so
// nothing that touches a model may be imported here.
import './styles/main.css';
import { loadModels } from './core/models';

const start = document.getElementById('start') as HTMLButtonElement, label = start.textContent;

async function boot(): Promise<void> {
  let failed = false; // the other files still come in after one has not: none of them writes over the word on the button
  start.disabled = true;
  start.textContent = '準備中…';
  try {
    await loadModels((done, total) => {
      if (!failed) start.textContent = `準備中… ${Math.round((done / total) * 100)}%`;
    });
    await new Promise((r) => setTimeout(r)); // let 100% paint before the world is built
    await (await import('./main')).ready;
    start.textContent = label;
    start.disabled = false;
  } catch (e) {
    failed = true;
    console.error(e);
    start.textContent = '読み込めませんでした。もう一度ためす';
    start.disabled = false;
    start.addEventListener('click', () => location.reload(), { once: true });
  }
}
void boot();
