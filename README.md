# HomeHub

A lightweight, modular smart-home hub built with **TypeScript and SvelteKit**, designed for self-hosting on your local network.

- **IKEA Dirigera integration** via [`dirigera`](https://www.npmjs.com/package/dirigera) (lights, outlets, rooms, scenes, and real-time updates over WebSocket).
- **Integration-agnostic core** with a capability-based device model, typed **event bus** (`EventBus`), and central `StateStore`.
- **Rule engine ("If X and Y, do Z")** with triggers, conditions (time windows including across midnight, device state, `all`/`any`/`not`), cooldowns, and atomic JSON persistence.
- **Real-time SvelteKit + SSE UI** (Dashboard, Scenes, Automations, and live event log).
- **Fast tests & built-in simulator mode** (including a simulated Google TV + IKEA devices) so development and testing run in milliseconds without physical hardware.

---

## Architecture

```
src/lib/
├── shared/
│   ├── i18n/                           # Localization catalogs (Swedish & English) and helper
│   ├── types.ts                        # Device model, commands, event types
│   ├── rules.ts                        # Zod schemas & types for the rule engine
│   ├── rule-presets.ts                 # Human-readable trigger/condition aliases
│   └── scenes.ts                       # Zod schemas & types for custom scenes
├── client/
│   ├── hub-store.svelte.ts             # Reactive Svelte 5 store synced via SSE (/api/events)
│   └── i18n.svelte.ts                  # Reactive translation helper for UI components
└── server/
    ├── core/
    │   ├── event-bus.ts                # Typed pub/sub bus with error isolation & history
    │   ├── state-store.ts              # Central snapshot of devices, rooms & scenes
    │   └── integration.ts              # Integration contract & IntegrationManager
    ├── rules/
    │   ├── clock.ts                    # Injectable Clock for deterministic time tests
    │   ├── evaluator.ts                # Trigger & condition evaluation
    │   ├── rule-engine.ts              # Listens on EventBus and executes actions
    │   └── rule-store.ts               # RuleStore (InMemory & atomic JsonFileRuleStore)
    ├── scenes/
    │   ├── hub-scenes.ts               # Custom hub scene execution
    │   └── scene-store.ts              # SceneStore (InMemory & atomic JsonFileSceneStore)
    ├── settings/
    │   └── settings-store.ts           # SettingsStore (InMemory & atomic JsonFileSettingsStore)
    ├── integrations/
    │   ├── dirigera/                   # IKEA Dirigera (port/adapter + mapper)
    │   └── mock/                       # Simulator (IKEA lights, outlets, scenes + Google TV)
    ├── config.ts                       # Environment configuration
    └── runtime.ts                      # Wires up and starts the hub
```

---

## Getting Started Locally (Simulator Mode)

When `DIRIGERA_ACCESS_TOKEN` is unset, HomeHub automatically starts in simulator mode with simulated rooms, lights, outlets, scenes, and a simulated **Google TV**.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Open `http://localhost:5173` (Swedish and English UI languages are supported and can be switched under **System & Logs** / **System & Logg**):
1. Try toggling/dimming lights and activating scenes on **Dashboard**.
2. Go to **Automations** (*Automationer*) and click **+ Example (Google TV)**.
3. Return to **Dashboard** and click **Play** on *Google TV* -> watch *Sofa Lamp* dim automatically in real time.
4. Open **System & Logs** to switch language or follow the event bus live.

---

## Connecting Your IKEA Dirigera Hub

1. Generate a local access token (you will need to press the action button on the bottom of your Dirigera hub within 60 seconds):
   ```bash
   pnpm dlx dirigera authenticate
   ```
2. Add the token to `.env`:
   ```env
   DIRIGERA_ACCESS_TOKEN=your-token-here
   # Optional (otherwise the hub is discovered automatically via mDNS):
   # DIRIGERA_GATEWAY_IP=192.168.1.50
   ENABLE_MOCK_INTEGRATION=false
   ```
3. Restart the service (`pnpm dev` or Docker).

---

## Testing & Verification

All business logic, the rule engine, the Dirigera adapter, and API endpoints are tested in memory with Vitest:

```bash
pnpm test        # Run all tests (typically < 1s)
pnpm test:watch  # Watch mode during development
pnpm check       # TypeScript + svelte-check
pnpm build       # Production build (@sveltejs/adapter-node)
```

---

## Deployment (Docker)

The Docker configuration uses `network_mode: host` so mDNS (Dirigera) and local network broadcasts (e.g., future Google TV support) work directly on your LAN.

1. Clone the repository to your host and create `.env`:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Set `DIRIGERA_ACCESS_TOKEN` (and optionally `ORIGIN=http://<your-host-ip>:3000`; leave `ORIGIN` unset on a LAN if you want both local hostname and IP access to work).

2. Build and start in the background:
   ```bash
   docker compose up -d --build
   ```

3. Check logs:
   ```bash
   docker compose logs -f homehub
   ```

4. Rules, custom scenes, and settings are persisted in `./data/` (`rules.json`, `scenes.json`, `settings.json`) on the host and survive rebuilds and restarts.

*(If you prefer running without Docker, a `systemd` unit template is also provided in `deploy/homehub.service`.)*

---

## Adding a New Integration (e.g., Google TV)

Adding a new integration requires no changes to the core or rule engine:

1. Create a new directory under `src/lib/server/integrations/<name>/`.
2. Implement the `Integration` interface from `src/lib/server/core/integration.ts`:
   ```ts
   export class GoogleTvIntegration implements Integration {
     readonly id = 'googletv';
     readonly name = 'Google TV';

     async start(ctx: IntegrationContext) {
       ctx.state.upsertDevice({
         id: makeEntityId(this.id, 'living-room'),
         integrationId: this.id,
         externalId: 'living-room',
         name: 'Living Room TV',
         kind: 'media_player',
         reachable: true,
         capabilities: ['media_playback'],
         state: { playbackState: 'idle' },
         updatedAt: new Date().toISOString()
       });

       // Listen for Android TV / Cast events and call:
       // ctx.state.patchDeviceState('googletv:living-room', { playbackState: 'playing', mediaApp: 'Netflix' });
       ctx.reportStatus('connected');
     }

     async stop() { /* close listeners */ }
     async executeCommand() { /* optional: send play/pause */ }
   }
   ```
3. Register the integration in `src/lib/server/runtime.ts`.
4. The device will automatically appear on the Dashboard, on the event bus, and in the rule builder.
