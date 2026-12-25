import '../styles/main.css';
import './loop.css';
import { loadModels } from '../core/models';
const start = document.getElementById('start') as HTMLButtonElement;
async function boot(): Promise<void> {
  start.disabled = true;
  try {
    await loadModels((d, n) => (start.textContent = `準備中… ${Math.round((d / n) * 100)}%`));
    await new Promise((r) => setTimeout(r, 20));
    await (await import('./main')).ready;
    start.textContent = '▶　はじめる';
    start.disabled = false;
    document.body.dataset.ready = '1';
  } catch (e) {
    console.error(e);
    start.textContent = '読み込めませんでした。もう一度ためす';
    start.disabled = false;
    start.addEventListener('click', () => location.reload(), { once: true });
  }
}
void boot();
