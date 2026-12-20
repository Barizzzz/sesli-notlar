/**
 * Cihazlar arası LAN senkronizasyonu.
 *
 * Windows/Android Tauri uygulaması aynı ağda küçük bir HTTP merkezi (hub) çalıştırır.
 * Aynı ağdaki diğer cihazlar UDP keşfiyle bu merkezi bulur, notlarını gönderir ve
 * birleşik listeyi geri alır. Tarayıcıda çalışırken kullanıcı hub adresini elle girer.
 */

export const DEFAULT_HUB_PORT = 8787;
const HUB_URL_STORAGE = 'vsn_hub_url';

export interface HubInfo {
  port: number;
  localIp: string | null;
}

export interface HubSnapshot {
  notes: unknown[];
  exportedAt: number;
  /** Silinen notların izleri (opsiyonel; eski istemcilerle uyumlu). */
  tombstones?: unknown[];
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/** Android uygulaması içinde miyiz? */
export function isAndroidApp(): boolean {
  return typeof window !== 'undefined' && typeof window.AndroidSpeech !== 'undefined';
}

async function tauriInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

export async function getHubInfo(): Promise<HubInfo> {
  if (isTauri()) {
    try {
      return await tauriInvoke<HubInfo>('sync_hub_info');
    } catch {
      // ignore and fall through
    }
  }
  return { port: DEFAULT_HUB_PORT, localIp: null };
}

export async function discoverHubs(): Promise<string[]> {
  if (!isTauri()) return [];
  try {
    return await tauriInvoke<string[]>('sync_discover');
  } catch {
    return [];
  }
}

export function getSavedHubUrl(): string | null {
  return localStorage.getItem(HUB_URL_STORAGE);
}

export function saveHubUrl(url: string): void {
  localStorage.setItem(HUB_URL_STORAGE, url.replace(/\/$/, ''));
}

export function clearHubUrl(): void {
  localStorage.removeItem(HUB_URL_STORAGE);
}

export function normalizeHubUrl(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    url = `http://${url}`;
  }
  if (!/:\d+$/.test(url)) {
    url = url.replace(/\/$/, '') + `:${DEFAULT_HUB_PORT}`;
  }
  return url.replace(/\/$/, '');
}

export async function fetchSnapshot(hubUrl: string): Promise<HubSnapshot | null> {
  const response = await fetch(`${hubUrl}/api/snapshot`);
  if (!response.ok) return null;
  const data = await response.json();
  if (!data || !Array.isArray(data.notes)) return null;
  return data as HubSnapshot;
}

export async function pushSnapshot(hubUrl: string, snapshot: HubSnapshot): Promise<boolean> {
  const response = await fetch(`${hubUrl}/api/snapshot`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot),
  });
  return response.ok;
}

export async function pingHub(hubUrl: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(`${hubUrl}/api/ping`, { signal: controller.signal });
    clearTimeout(timer);
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Merkezin içerik sürümünü okur. İçerik her değiştiğinde artar; istemciler
 * bunu sık aralıkla yoklayıp değişikliği hızlıca fark eder.
 */
export async function fetchHubVersion(hubUrl: string): Promise<number | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(`${hubUrl}/api/version`, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return null;
    const data = await response.json();
    return typeof data?.version === 'number' ? data.version : null;
  } catch {
    return null;
  }
}
