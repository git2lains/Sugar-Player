import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';

/** Detect whether the frontend is running inside the Tauri desktop shell. */
export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Show or hide the standalone transparent desktop lyric window. */
export function setDesktopLyricVisible(visible: boolean): void {
  if (!isTauriDesktop()) return;
  void invoke('set_desktop_lyric_visible', { visible }).catch(() => {});
}

/** Toggle click-through locking on the desktop lyric window. */
export function setDesktopLyricLocked(locked: boolean): void {
  if (!isTauriDesktop()) return;
  void invoke('set_desktop_lyric_locked', { locked }).catch(() => {});
}

/** Push the current lyric line, translation, and style config to the desktop lyric window. */
export function updateDesktopLyric(payload: unknown): void {
  if (!isTauriDesktop()) return;
  void invoke('update_desktop_lyric', { payload }).catch(() => {});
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
