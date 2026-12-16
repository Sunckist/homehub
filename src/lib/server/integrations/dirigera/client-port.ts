import {
  createDirigeraClient,
  type Event as DirigeraEvent,
  type Light as DirigeraLight,
  type Outlet as DirigeraOutlet,
  type Room as DirigeraRoom,
  type Scene as DirigeraScene
} from 'dirigera';

export type { DirigeraEvent, DirigeraLight, DirigeraOutlet, DirigeraRoom, DirigeraScene };

export interface DirigeraConfig {
  accessToken: string;
  gatewayIP?: string;
  rejectUnauthorized?: boolean;
  reconnectDelayMs?: number;
}

export interface DirigeraClientPort {
  lights: {
    list(): Promise<DirigeraLight[]>;
    setIsOn(params: { id: string; isOn: boolean }): Promise<void>;
    setLightLevel(params: { id: string; lightLevel: number; transitionTime?: number }): Promise<void>;
    setLightTemperature(params: {
      id: string;
      colorTemperature: number;
      transitionTime?: number;
    }): Promise<void>;
    setLightColor(params: {
      id: string;
      colorHue: number;
      colorSaturation: number;
      transitionTime?: number;
    }): Promise<void>;
  };
  outlets: {
    list(): Promise<DirigeraOutlet[]>;
    setIsOn(params: { id: string; isOn: boolean }): Promise<void>;
  };
  rooms: {
    list(): Promise<DirigeraRoom[]>;
  };
  scenes: {
    list(): Promise<DirigeraScene[]>;
    trigger(params: { id: string }): Promise<void>;
  };
  startListeningForUpdates(callback: (event: DirigeraEvent) => void): void;
  stopListeningForUpdates(): void;
}

export type DirigeraClientFactory = (config: DirigeraConfig) => Promise<DirigeraClientPort>;

export const createRealDirigeraClient: DirigeraClientFactory = async (config) => {
  return await createDirigeraClient({
    accessToken: config.accessToken,
    ...(config.gatewayIP ? { gatewayIP: config.gatewayIP } : {}),
    rejectUnauthorized: config.rejectUnauthorized ?? false
  });
};
