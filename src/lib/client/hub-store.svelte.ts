import {
  DEFAULT_LOCALE,
  translate,
  type HubSettings,
  type HubSettingsPatch,
  type Locale
} from '$lib/shared/i18n';
import type {
  Device,
  DeviceCommand,
  HubEvent,
  IntegrationHealth,
  Room,
  Scene
} from '$lib/shared/types';

export interface InitialHubData {
  devices: Device[];
  rooms: Room[];
  scenes: Scene[];
  integrations: IntegrationHealth[];
  recentEvents: HubEvent[];
  settings?: HubSettings;
}

export interface ToastMessage {
  message: string;
  kind: 'info' | 'error';
}

class HubClientStore {
  devices = $state<Device[]>([]);
  rooms = $state<Room[]>([]);
  scenes = $state<Scene[]>([]);
  integrations = $state<IntegrationHealth[]>([]);
  recentEvents = $state<HubEvent[]>([]);
  settings = $state<HubSettings>({ locale: DEFAULT_LOCALE });
  connectionState = $state<'connecting' | 'connected' | 'reconnecting'>('connecting');
  toast = $state<ToastMessage | null>(null);

  private eventSource: EventSource | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private hydrated = false;

  get locale(): Locale {
    return this.settings.locale;
  }

  hydrate(data: InitialHubData): void {
    this.devices = data.devices;
    this.rooms = data.rooms;
    this.scenes = data.scenes;
    this.integrations = data.integrations;
    this.recentEvents = data.recentEvents;
    if (data.settings) {
      this.settings = data.settings;
    }
    this.hydrated = true;
  }

  connect(): () => void {
    if (typeof window === 'undefined') return () => {};
    if (this.eventSource) return () => this.disconnect();

    this.connectionState = 'connecting';
    const es = new EventSource('/api/events');
    this.eventSource = es;

    es.addEventListener('ready', () => {
      const wasReconnecting = this.connectionState === 'reconnecting';
      this.connectionState = 'connected';
      if (wasReconnecting || !this.hydrated) {
        void this.refreshAll();
      }
    });

    es.addEventListener('hub', (messageEvent) => {
      try {
        const event = JSON.parse((messageEvent as MessageEvent<string>).data) as HubEvent;
        this.applyEvent(event);
      } catch {
        // Ignore malformed SSE payload
      }
    });

    es.onerror = () => {
      this.connectionState = 'reconnecting';
    };

    return () => this.disconnect();
  }

  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  showToast(message: string, kind: 'info' | 'error' = 'info'): void {
    this.toast = { message, kind };
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toast = null;
    }, 3500);
  }

  async refreshAll(): Promise<void> {
    try {
      const [devicesRes, scenesRes, systemRes] = await Promise.all([
        fetch('/api/devices'),
        fetch('/api/scenes'),
        fetch('/api/system')
      ]);
      if (devicesRes.ok) {
        const data = await devicesRes.json();
        this.devices = data.devices;
        this.rooms = data.rooms;
      }
      if (scenesRes.ok) {
        const data = await scenesRes.json();
        this.scenes = data.scenes;
      }
      if (systemRes.ok) {
        const data = await systemRes.json();
        this.integrations = data.integrations;
        this.recentEvents = data.recentEvents;
        if (data.settings) {
          this.settings = data.settings;
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }

  async updateSettings(patch: HubSettingsPatch): Promise<boolean> {
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json();
      if (!res.ok) {
        this.showToast(data.error ?? translate(this.locale, 'toast.settingsSaveFailed'), 'error');
        return false;
      }
      if (data.settings) {
        this.settings = data.settings;
      }
      this.showToast(translate(this.locale, 'toast.settingsSaved'), 'info');
      return true;
    } catch {
      this.showToast(translate(this.locale, 'toast.settingsNetworkError'), 'error');
      return false;
    }
  }

  async sendCommand(deviceId: string, command: DeviceCommand): Promise<boolean> {
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command)
      });
      const data = await res.json();
      if (!res.ok) {
        this.showToast(data.error ?? translate(this.locale, 'toast.commandFailed'), 'error');
        return false;
      }
      if (data.device) {
        this.upsertDevice(data.device);
      }
      return true;
    } catch {
      this.showToast(translate(this.locale, 'toast.networkErrorHub'), 'error');
      return false;
    }
  }

  async triggerScene(scene: Scene): Promise<boolean> {
    try {
      const res = await fetch(`/api/scenes/${encodeURIComponent(scene.id)}/trigger`, {
        method: 'POST'
      });
      const data = await res.json();
      if (!res.ok) {
        this.showToast(data.error ?? translate(this.locale, 'toast.sceneTriggerFailed'), 'error');
        return false;
      }
      this.showToast(translate(this.locale, 'toast.sceneActivated', { name: scene.name }), 'info');
      return true;
    } catch {
      this.showToast(translate(this.locale, 'toast.sceneNetworkError'), 'error');
      return false;
    }
  }

  private applyEvent(event: HubEvent): void {
    this.recentEvents = [...this.recentEvents.slice(-149), event];

    switch (event.type) {
      case 'device.discovered':
      case 'device.updated':
        this.upsertDevice(event.device);
        break;
      case 'device.removed':
        this.devices = this.devices.filter((d) => d.id !== event.deviceId);
        break;
      case 'scene.upserted': {
        const idx = this.scenes.findIndex((s) => s.id === event.scene.id);
        if (idx === -1) {
          this.scenes = [...this.scenes, event.scene].sort((a, b) =>
            a.name.localeCompare(b.name, this.locale)
          );
        } else {
          const next = [...this.scenes];
          next[idx] = event.scene;
          this.scenes = next.sort((a, b) => a.name.localeCompare(b.name, this.locale));
        }
        break;
      }
      case 'scene.removed':
        this.scenes = this.scenes.filter((s) => s.id !== event.sceneId);
        break;
      case 'integration.status': {
        const idx = this.integrations.findIndex((i) => i.id === event.health.id);
        if (idx === -1) {
          this.integrations = [...this.integrations, event.health];
        } else {
          const next = [...this.integrations];
          next[idx] = event.health;
          this.integrations = next;
        }
        break;
      }
      case 'rule.action_failed':
        this.showToast(
          translate(this.locale, 'toast.ruleError', {
            ruleName: event.ruleName,
            error: event.error
          }),
          'error'
        );
        break;
      case 'settings.updated':
        this.settings = event.settings;
        break;
      default:
        break;
    }
  }

  private upsertDevice(device: Device): void {
    const idx = this.devices.findIndex((d) => d.id === device.id);
    if (idx === -1) {
      this.devices = [...this.devices, device].sort((a, b) =>
        a.name.localeCompare(b.name, this.locale)
      );
    } else {
      const next = [...this.devices];
      next[idx] = device;
      this.devices = next;
    }
  }
}

export const hubStore = new HubClientStore();
