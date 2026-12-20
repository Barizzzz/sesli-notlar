/**
 * Yakındaki cihaz senkronizasyonu (Web Bluetooth / BLE).
 *
 * Cihazlar eşleştirildikten sonra not listesi JSON olarak GATT karakteristiği
 * üzerinden iki yönlü alışveriş edilir. Tarayıcılar BLE peripheral (sunucu)
 * olarak çalışamadığı için, gerçek cihazlar arası aktarımda karşı cihazın da
 * aynı servisi sunması gerekir (Tauri Android tarafında aynı UUID'ler).
 */

export const SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const CHARACTERISTIC_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';

const STORAGE_DEVICE_ID = 'vsn_bt_device_id';
const STORAGE_DEVICE_NAME = 'vsn_bt_device_name';
const CHUNK_SIZE = 512;
const MAX_PAYLOAD = 200 * 1024; // 200 KB

export interface SyncStatus {
  isSupported: boolean;
  isPaired: boolean;
  deviceName: string | null;
  isSyncing: boolean;
  lastSyncTime: number | null;
  error: string | null;
}

class BluetoothSyncManager {
  private device: BluetoothDevice | null = null;
  private server: BluetoothRemoteGATTServer | null = null;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  getPairedDeviceName(): string | null {
    return localStorage.getItem(STORAGE_DEVICE_NAME);
  }

  isPaired(): boolean {
    return !!localStorage.getItem(STORAGE_DEVICE_ID);
  }

  private async connect(): Promise<BluetoothRemoteGATTServer> {
    if (this.server?.connected) return this.server;

    const device = this.device ?? (await this.getStoredDevice());
    if (!device) throw new Error('Eşleşmiş cihaz bulunamadı. Lütfen eşleştirin.');

    if (!device.gatt) throw new Error('Cihaz BLE desteklemiyor.');
    this.device = device;
    this.server = await device.gatt.connect();
    return this.server;
  }

  private async getStoredDevice(): Promise<BluetoothDevice | null> {
    const id = localStorage.getItem(STORAGE_DEVICE_ID);
    if (!id) return null;
    const nav = navigator.bluetooth as unknown as {
      getDevices?: () => Promise<BluetoothDevice[]>;
    };
    if (!nav.getDevices) return null;
    try {
      const devices = await nav.getDevices();
      return devices.find((d) => d.id === id) ?? null;
    } catch {
      return null;
    }
  }

  async pairDevice(): Promise<string> {
    if (!this.isSupported()) {
      throw new Error('Web Bluetooth bu tarayıcıda desteklenmiyor. (Chrome/Edge kullanın)');
    }

    let device: BluetoothDevice;
    try {
      device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [SERVICE_UUID] }],
        optionalServices: [SERVICE_UUID],
      });
    } catch (err: unknown) {
      const name = (err as { name?: string }).name;
      if (name === 'NotFoundError') {
        throw new Error('Cihaz seçilmedi veya bulunamadı.');
      }
      throw new Error('Bluetooth eşleştirme iptal edildi.');
    }

    this.device = device;
    const displayName = device.name || 'Bluetooth Cihazı';
    localStorage.setItem(STORAGE_DEVICE_ID, device.id);
    localStorage.setItem(STORAGE_DEVICE_NAME, displayName);

    try {
      this.server = await device.gatt?.connect() ?? null;
    } catch {
      // Bağlantı sonradan sync anında tekrar denenir.
    }

    return displayName;
  }

  async reconnect(): Promise<boolean> {
    if (!this.isSupported() || !this.isPaired()) return false;
    try {
      await this.connect();
      return true;
    } catch {
      return false;
    }
  }

  forgetDevice(): void {
    this.server?.disconnect();
    this.device = null;
    this.server = null;
    localStorage.removeItem(STORAGE_DEVICE_ID);
    localStorage.removeItem(STORAGE_DEVICE_NAME);
  }

  /**
   * Yerel notları gönderir ve karşı taraftan gelen JSON'u döndürür.
   * Akış protokolü: her parça öncesinde 4 bayt uzunluk gönderilir.
   */
  async exchange(localNotesJSON: string): Promise<string | null> {
    const payload = new TextEncoder().encode(localNotesJSON);
    if (payload.byteLength > MAX_PAYLOAD) {
      throw new Error('Notlar senkronizasyon için çok büyük.');
    }

    const server = await this.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

    // Uzunluk ön eki
    const lengthBuffer = new ArrayBuffer(4);
    new DataView(lengthBuffer).setUint32(0, payload.byteLength, true);
    await characteristic.writeValue(lengthBuffer);

    for (let offset = 0; offset < payload.byteLength; offset += CHUNK_SIZE) {
      const chunk = payload.slice(offset, offset + CHUNK_SIZE);
      await characteristic.writeValue(chunk);
    }

    const response = await characteristic.readValue();
    if (!response || response.byteLength === 0) return null;

    const length = new DataView(response.buffer, response.byteOffset, 4).getUint32(0, true);
    if (!length) return null;

    const result = new Uint8Array(length);
    let read = 0;
    const first = response.byteLength - 4;
    const firstSlice = new Uint8Array(response.buffer, response.byteOffset + 4, first);
    result.set(firstSlice, 0);
    read = first;

    while (read < length) {
      const next = await characteristic.readValue();
      if (!next || next.byteLength === 0) break;
      const slice = new Uint8Array(next.buffer, next.byteOffset, next.byteLength);
      const take = Math.min(slice.byteLength, length - read);
      result.set(slice.subarray(0, take), read);
      read += take;
    }

    return new TextDecoder().decode(result.slice(0, read));
  }
}

export const btSyncManager = new BluetoothSyncManager();
