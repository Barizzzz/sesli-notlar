/**
 * Windows masaüstü widget yardımcıları.
 *
 * Masaüstü uygulamasında pencere çerçevesiz açılır; bu modül pencereyi
 * masaüstü katmanına (WorkerW) gömerek gerçek bir widget davranışı sağlar.
 */

export function isTauriDesktop(): boolean {
  return (
    typeof window !== 'undefined' &&
    '__TAURI_INTERNALS__' in window &&
    !/Android/i.test(navigator.userAgent)
  );
}

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(command, args);
}

/** Pencereyi masaüstü widget'ına dönüştür. */
export async function attachWidget(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return await invoke<boolean>('widget_attach');
  } catch {
    return false;
  }
}

/** Normâl pencereye geri dön. */
export async function detachWidget(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return await invoke<boolean>('widget_detach');
  } catch {
    return false;
  }
}

/** Widget'ı masaüstünde konumlandır. */
export async function placeWidget(
  x: number,
  y: number,
  width: number,
  height: number
): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await invoke('widget_place', { x, y, width, height });
  } catch {
    // yoksay
  }
}

export async function isWidgetAttached(): Promise<boolean> {
  if (!isTauriDesktop()) return false;
  try {
    return await invoke<boolean>('widget_is_attached');
  } catch {
    return false;
  }
}
