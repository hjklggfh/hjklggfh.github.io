import type { SavePayload } from '../types/game';

export const SAVE_STORAGE_KEY = 'xiuxian-open-world-v2';
export const SAVE_VERSION = 2;

function getStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // 隐私模式或无 DOM 环境
  }
  return null;
}

export function saveGameState(payload: SavePayload): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadGameState(): SavePayload | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavePayload;
    if (!parsed || parsed.version !== SAVE_VERSION || !parsed.player) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasSavedGame(): boolean {
  return loadGameState() !== null;
}

export function clearSavedGame(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
