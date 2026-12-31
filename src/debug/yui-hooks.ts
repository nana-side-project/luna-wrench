// The movie of the workshop (docs/design/ch2-run.md): __lw.yuiAt(second): one moment of it, standing still (null: away with it). __lw.yuiState(): where it is.
import { yuiAt, yuiState } from '../story/movies/e-yui';
import { addHooks } from './hooks';

addHooks({ yuiAt, yuiState });
