import { describe, expect, it } from 'vitest';
import type { DirigeraLight, DirigeraOutlet, DirigeraRoom, DirigeraScene } from './client-port';
import {
  extractDirigeraStatePatch,
  mapDirigeraLight,
  mapDirigeraOutlet,
  mapDirigeraRoom,
  mapDirigeraScene
} from './mapper';

describe('Dirigera mapper', () => {
  it('maps a Dirigera light with capabilities, room, and state', () => {
    const light = {
      id: 'light-uuid-1',
      type: 'light',
      deviceType: 'light',
      createdAt: '2026-01-01T00:00:00Z',
      isReachable: true,
      lastSeen: '2026-12-16T20:00:00Z',
      isHidden: false,
      customIcon: 'lighting_floor_lamp',
      deviceSet: [],
      remoteLinks: [],
      adaptiveProfile: {},
      capabilities: {
        canSend: [],
        canReceive: ['isOn', 'lightLevel', 'colorTemperature']
      },
      room: {
        id: 'room-1',
        name: 'Living Room',
        color: 'ikea_green_no_65',
        icon: 'rooms_sofa'
      },
      attributes: {
        customName: 'Floor Lamp',
        model: 'TRADFRI bulb',
        manufacturer: 'IKEA of Sweden',
        firmwareVersion: '1.0',
        hardwareVersion: '1',
        serialNumber: '123',
        isOn: true,
        lightLevel: 45,
        colorTemperature: 2700,
        colorTemperatureMin: 2200,
        colorTemperatureMax: 4000,
        startupOnOff: 'startPrevious'
      }
    } as unknown as DirigeraLight;

    const mapped = mapDirigeraLight(light);

    expect(mapped.id).toBe('dirigera:light-uuid-1');
    expect(mapped.name).toBe('Floor Lamp');
    expect(mapped.icon).toBe('lighting_floor_lamp');
    expect(mapped.roomId).toBe('dirigera:room-1');
    expect(mapped.roomName).toBe('Living Room');
    expect(mapped.capabilities).toEqual(['power', 'brightness', 'color_temp']);
    expect(mapped.state).toEqual({
      on: true,
      brightness: 45,
      colorTemp: 2700,
      colorTempMin: 2200,
      colorTempMax: 4000
    });
  });

  it('maps outlets, rooms, scenes, and partial state patches', () => {
    const outlet = {
      id: 'plug-1',
      type: 'outlet',
      deviceType: 'outlet',
      isReachable: true,
      lastSeen: '2026-12-16T20:00:00Z',
      attributes: { customName: 'Coffee', model: 'TRETAKT', isOn: false }
    } as unknown as DirigeraOutlet;

    expect(mapDirigeraOutlet(outlet).kind).toBe('outlet');
    expect(mapDirigeraOutlet(outlet).state.on).toBe(false);

    const room = { id: 'r1', name: 'Kitchen', color: 'ikea_blue_no_58', icon: 'rooms_kitchen' } as DirigeraRoom;
    expect(mapDirigeraRoom(room)).toEqual({
      id: 'dirigera:r1',
      integrationId: 'dirigera',
      externalId: 'r1',
      name: 'Kitchen',
      icon: 'rooms_kitchen'
    });

    const scene = {
      id: 's1',
      info: { name: 'Good Morning', icon: 'scenes_wake_up' },
      type: 'userScene',
      actions: [],
      commands: []
    } as unknown as DirigeraScene;
    expect(mapDirigeraScene(scene)).toEqual({
      id: 'dirigera:s1',
      integrationId: 'dirigera',
      externalId: 's1',
      name: 'Good Morning',
      icon: 'scenes_wake_up'
    });

    expect(extractDirigeraStatePatch({ isOn: true, lightLevel: 30, colorTemperature: 2500 })).toEqual({
      on: true,
      brightness: 30,
      colorTemp: 2500
    });
  });

  it('normalizes inverted Dirigera colorTemperatureMin/Max (Zigbee mireds order)', () => {
    const light = {
      id: 'light-inverted',
      type: 'light',
      deviceType: 'light',
      isReachable: true,
      lastSeen: '2026-12-16T20:00:00Z',
      capabilities: { canSend: [], canReceive: ['isOn', 'lightLevel', 'colorTemperature'] },
      attributes: {
        customName: 'Color Lamp',
        model: 'TRADFRI',
        isOn: true,
        lightLevel: 100,
        colorTemperature: 4000,
        colorTemperatureMin: 6535,
        colorTemperatureMax: 2202
      }
    } as unknown as DirigeraLight;

    const mapped = mapDirigeraLight(light);
    expect(mapped.state.colorTempMin).toBe(2202);
    expect(mapped.state.colorTempMax).toBe(6535);
  });
});
