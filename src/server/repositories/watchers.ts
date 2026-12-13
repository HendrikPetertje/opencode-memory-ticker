import { type FSWatcher, watch } from 'node:fs';
import { projectDir } from './memory-file.ts';

const DEBOUNCE_MS = 150;

/** One watcher per memory folder that was asked about: any change tells the TUI and the desktop to refresh. */
export function createWatchers(globalDir: string) {
  const watchers = new Map<string, FSWatcher>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let notify = () => {};

  const watchDir = (dir: string | undefined) => {
    if (!dir || watchers.has(dir)) return;
    try {
      watchers.set(
        dir,
        watch(dir, () => {
          clearTimeout(timer);
          timer = setTimeout(() => notify(), DEBOUNCE_MS);
        }),
      );
    } catch {}
  };

  return {
    /** Watches the global folder and the project's `.aim` folder for the project at `directory`. */
    watchFor: (directory: string | undefined) => {
      watchDir(globalDir);
      watchDir(projectDir(directory, globalDir));
    },
    /** What to do when a watched folder changed; set once the RPC is registered. */
    onChange: (handler: () => void) => {
      notify = handler;
    },
    close: () => {
      clearTimeout(timer);
      for (const watcher of watchers.values()) watcher.close();
      watchers.clear();
    },
  };
}
