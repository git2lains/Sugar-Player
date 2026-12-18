import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { DesktopCloseAction } from '@/types/music';

let lyricOpQueue: Promise<void> = Promise.resolve();

function enqueueLyricOp(task: () => Promise<void>): void {
  lyricOpQueue = lyricOpQueue
    .then(task)
    .catch((err) => {
      console.error('[SugarDesktop] lyric bridge error:', err);
    });
}

/** Detect whether the frontend is running inside the Tauri desktop shell. */
export function isTauriDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as { isTauri?: boolean; __TAURI_INTERNALS__?: unknown };
  return Boolean(win.isTauri || win.__TAURI_INTERNALS__);
}

/** Show or hide the standalone transparent desktop lyric window. */
export function setDesktopLyricVisible(visible: boolean): void {
  if (!isTauriDesktop()) return;
  enqueueLyricOp(() => invoke<void>('set_desktop_lyric_visible', { visible }));
}

/** Toggle click-through locking on the desktop lyric window. */
export function setDesktopLyricLocked(locked: boolean): void {
  if (!isTauriDesktop()) return;
  enqueueLyricOp(() => invoke<void>('set_desktop_lyric_locked', { locked }));
}

/** Push the current lyric line, translation, and style config to the desktop lyric window. */
export function updateDesktopLyric(payload: unknown): void {
  if (!isTauriDesktop()) return;
  enqueueLyricOp(() => invoke<void>('update_desktop_lyric', { payload }));
}

/** Subscribe to global media key events forwarded from the Tauri backend. */
export function onDesktopMediaKey(callback: (cmd: string) => void): void {
  if (!isTauriDesktop()) return;
  void listen<string>('media-key', (event) => {
    if (typeof event.payload === 'string') {
      callback(event.payload);
    }
  }).catch(() => {});
}

/** Sync the remembered window close behavior ('ask' | 'minimize' | 'exit') to the Tauri backend. */
export function setDesktopCloseBehavior(behavior: DesktopCloseAction): void {
  if (!isTauriDesktop()) return;
  void invoke<void>('set_desktop_close_behavior', { behavior }).catch(() => {});
}

/** Hide the main desktop window into the system tray. */
export function hideMainWindowToTray(): void {
  if (!isTauriDesktop()) return;
  void invoke<void>('hide_main_window').catch(() => {});
}

/** Quit the desktop application cleanly and stop all playback. */
export function exitDesktopApp(): void {
  if (!isTauriDesktop()) return;
  void invoke<void>('exit_desktop_app').catch(() => {});
}

/** Subscribe to main window close-button requests when behavior is set to 'ask'. */
export function onDesktopCloseRequested(callback: () => void): () => void {
  if (!isTauriDesktop()) return () => {};
  let unlisten: (() => void) | undefined;
  let disposed = false;
  void listen('close-requested', () => {
    callback();
  })
    .then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    })
    .catch(() => {});
  return () => {
    disposed = true;
    unlisten?.();
  };
}

/** Subscribe to desktop quit notifications (e.g. from tray Quit) so audio stops immediately. */
export function onDesktopAppQuitting(callback: () => void): void {
  if (!isTauriDesktop()) return;
  void listen('app-quitting', () => {
    callback();
  }).catch(() => {});
}
