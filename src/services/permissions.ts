import { Capacitor } from '@capacitor/core';
import SugarNativeAudio from '@/native/sugarNativeAudio';
import { idbGet, idbSet } from './storage';

export interface PermissionStateInfo {
  platform: 'android' | 'ios' | 'web' | 'electron';
  granted: boolean;
  canRestoreWebHandle: boolean;
  statusLabel: string;
}

interface PermissionAwareDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

export function detectRuntimePlatform(): 'android' | 'ios' | 'web' | 'electron' {
  if (typeof window !== 'undefined' && (window as unknown as { sugarElectron?: unknown }).sugarElectron) {
    return 'electron';
  }
  const p = Capacitor.getPlatform();
  if (p === 'android') return 'android';
  if (p === 'ios') return 'ios';
  return 'web';
}

export function isIosDevice(): boolean {
  if (Capacitor.getPlatform() === 'ios') return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export async function checkPlatformPermissions(): Promise<PermissionStateInfo> {
  const platform = detectRuntimePlatform();
  if (platform === 'android' || platform === 'ios') {
    try {
      const res = await SugarNativeAudio.checkAudioPermissions();
      return {
        platform,
        granted: res.granted,
        canRestoreWebHandle: false,
        statusLabel: res.status
      };
    } catch {
      return {
        platform,
        granted: false,
        canRestoreWebHandle: false,
        statusLabel: 'prompt'
      };
    }
  }

  // Web / Cloudflare Pages: check if a saved FileSystemDirectoryHandle exists
  const savedHandle = (await idbGet<PermissionAwareDirectoryHandle>('handles', 'last_music_dir').catch(() => undefined));
  let canRestore = false;
  let granted = true;
  if (savedHandle && typeof savedHandle.queryPermission === 'function') {
    try {
      const state = await savedHandle.queryPermission({ mode: 'read' });
      if (state !== 'granted') {
        canRestore = true;
        granted = false;
      }
    } catch {
      canRestore = false;
    }
  }

  return {
    platform,
    granted,
    canRestoreWebHandle: canRestore,
    statusLabel: granted ? 'granted' : 'prompt'
  };
}

export async function requestPlatformPermissions(): Promise<boolean> {
  const platform = detectRuntimePlatform();
  if (platform === 'android' || platform === 'ios') {
    const res = await SugarNativeAudio.requestAudioPermissions();
    return res.granted;
  }

  const savedHandle = await idbGet<PermissionAwareDirectoryHandle>('handles', 'last_music_dir').catch(() => undefined);
  if (savedHandle && typeof savedHandle.requestPermission === 'function') {
    const perm = await savedHandle.requestPermission({ mode: 'read' });
    return perm === 'granted';
  }
  return true;
}

export async function saveLastDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    await idbSet('handles', 'last_music_dir', handle);
  } catch {
    // IndexedDB structured clone of FileSystemHandle may fail on unsupported browsers
  }
}

export async function getLastDirectoryHandle(): Promise<FileSystemDirectoryHandle | undefined> {
  return idbGet<FileSystemDirectoryHandle>('handles', 'last_music_dir').catch(() => undefined);
}
