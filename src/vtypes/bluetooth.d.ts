// Web Bluetooth TypeScript declarations

interface BluetoothDevice extends EventTarget {
  id: string;
  name: string | null;
  gatt?: BluetoothRemoteGATTServer | null;
}

interface Navigator {
  bluetooth: Bluetooth;
}

interface Bluetooth {
  requestDevice(options: BluetoothRequestOptions): Promise<BluetoothDevice>;
  getDevices?(): Promise<BluetoothDevice[]>;
}

interface BluetoothRemoteGATTServer extends EventTarget {
  connected: boolean;
  device: BluetoothDevice;
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(uuid: string | number): Promise<BluetoothRemoteGATTService>;
}

interface BluetoothRemoteGATTService {
  uuid: string;
  getCharacteristic(uuid: string | number): Promise<BluetoothRemoteGATTCharacteristic>;
}

interface BluetoothRemoteGATTCharacteristic {
  uuid: string;
  readValue(): Promise<DataView>;
  writeValue(value: ArrayBuffer | ArrayBufferView): Promise<void>;
}

interface BluetoothRequestOptions {
  filters?: BluetoothLEServiceFilter[];
  acceptAllDevices?: boolean;
  optionalServices?: (string | number)[];
}

interface BluetoothLEServiceFilter {
  services?: (string | number)[];
}
