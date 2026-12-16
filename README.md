# HomeHub

En lättviktig, modulär smart-hem-hubb i **TypeScript och SvelteKit** byggd för **Raspberry Pi 4**.

- **IKEA Dirigera-integration** via [`dirigera`](https://www.npmjs.com/package/dirigera) (lampor, uttag, rum, scener och realtidsuppdateringar via WebSocket).
- **Integrationsagnostisk kärna** med kapabilitetsbaserad enhetsmodell, typad **händelsebuss** (`EventBus`) och central `StateStore`.
- **Regelmotor ("Om X och Y, gör Z")** med triggers, villkor (tidsfönster inkl. över midnatt, enhetstillstånd, `all`/`any`/`not`), cooldown och atomisk JSON-persistens.
- **Realtids-GUI i SvelteKit + SSE** (Dashboard, Regelbyggare och live-händelselogg).
- **Snabba tester & inbyggt simulatorläge** (inkl. simulerad Google TV + IKEA-enheter) så att utveckling och tester går på millisekunder utan fysisk hårdvara.

---

## Arkitektur

```
src/lib/
├── shared/
│   ├── types.ts                        # Enhetsmodell, kommandon, händelsetyper
│   └── rules.ts                        # Zod-scheman & typer för regelmotorn
├── client/
│   └── hub-store.svelte.ts             # Reaktiv Svelte 5-store synkad via SSE (/api/events)
└── server/
    ├── core/
    │   ├── event-bus.ts                # Typad pub/sub-buss med felisolering & historik
    │   ├── state-store.ts              # Central bild av enheter, rum & scener
    │   └── integration.ts              # Integration-kontrakt & IntegrationManager
    ├── rules/
    │   ├── clock.ts                    # Injicerbar Clock för deterministiska tidstester
    │   ├── evaluator.ts                # Trigger- & villkorsutvärdering
    │   ├── rule-engine.ts              # Lyssnar på EventBus och kör åtgärder
    │   └── rule-store.ts               # RuleStore (InMemory & atomisk JsonFileRuleStore)
    ├── integrations/
    │   ├── dirigera/                   # IKEA Dirigera (port/adapter + mapper)
    │   └── mock/                       # Simulator (IKEA-lampor, uttag, scener + Google TV)
    ├── config.ts                       # Miljökonfiguration
    └── runtime.ts                      # Sätter ihop och startar hela hubben
```

---

## Kom igång lokalt (Simulatorläge)

Om `DIRIGERA_ACCESS_TOKEN` inte är satt startar HomeHub automatiskt i simulatorläge med simulerade rum, lampor, uttag, scener och en simulerad **Google TV**.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

Öppna `http://localhost:5173`:
1. Testa att tända/dimma lampor och aktivera scener på **Dashboard**.
2. Gå till **Regler** och klicka på **+ Exempelregel (Google TV)**.
3. Gå tillbaka till **Dashboard** och klicka på **Spela** på *Google TV* -> se hur *Sofflampan* dimmas automatiskt i realtid.
4. Öppna **System & Logg** för att följa händelsebussen live.

---

## Koppla in din IKEA Dirigera-hubb

1. Generera en lokal access-token (du behöver trycka på knappen under din Dirigera-hubb inom 60 sekunder):
   ```bash
   pnpm dlx dirigera authenticate
   ```
2. Lägg in token i `.env`:
   ```env
   DIRIGERA_ACCESS_TOKEN=din-token-här
   # Valfritt (annars upptäcks hubben automatiskt via mDNS):
   # DIRIGERA_GATEWAY_IP=192.168.1.50
   ENABLE_MOCK_INTEGRATION=false
   ```
3. Starta om tjänsten (`pnpm dev` eller Docker).

---

## Tester och verifiering

All affärslogik, regelmotor, Dirigera-adapter och API-endpoints testas i minnet med Vitest:

```bash
pnpm test        # Kör alla tester (normalt < 1s)
pnpm test:watch  # Watch-läge vid utveckling
pnpm check       # TypeScript + Svelte-check
pnpm build       # Produktionsbygge (@sveltejs/adapter-node)
```

---

## Driftsättning på Raspberry Pi 4 (Docker)

Docker-konfigurationen använder `network_mode: host` så att mDNS (Dirigera) och lokala nätverks-broadcasts (framtida Google TV) fungerar direkt på hemnätverket.

1. Klona repot till din Raspberry Pi 4 och skapa `.env`:
   ```bash
   cp .env.example .env
   nano .env
   ```
   Sätt `DIRIGERA_ACCESS_TOKEN` och `ORIGIN=http://<din-pi-ip>:3000`.

2. Bygg och starta i bakgrunden:
   ```bash
   docker compose up -d --build
   ```

3. Kontrollera loggar:
   ```bash
   docker compose logs -f homehub
   ```

4. Regler sparas i `./data/rules.json` på värdmaskinen och överlever ombyggen/omstarter.

*(Vill du hellre köra utan Docker finns även en `systemd`-mall i `deploy/homehub.service`.)*

---

## Lägga till en ny integration (t.ex. Google TV)

För att koppla in en ny integration behöver kärnan eller regelmotorn inte ändras:

1. Skapa en ny mapp under `src/lib/server/integrations/<namn>/`.
2. Implementera `Integration`-interfacet från `src/lib/server/core/integration.ts`:
   ```ts
   export class GoogleTvIntegration implements Integration {
     readonly id = 'googletv';
     readonly name = 'Google TV';

     async start(ctx: IntegrationContext) {
       ctx.state.upsertDevice({
         id: makeEntityId(this.id, 'living-room'),
         integrationId: this.id,
         externalId: 'living-room',
         name: 'Vardagsrum TV',
         kind: 'media_player',
         reachable: true,
         capabilities: ['media_playback'],
         state: { playbackState: 'idle' },
         updatedAt: new Date().toISOString()
       });

       // Lyssna på Android TV / Cast-händelser och anropa:
       // ctx.state.patchDeviceState('googletv:living-room', { playbackState: 'playing', mediaApp: 'Netflix' });
       ctx.reportStatus('connected');
     }

     async stop() { /* stäng lyssnare */ }
     async executeCommand() { /* valfritt: skicka play/pause */ }
   }
   ```
3. Registrera integrationen i `src/lib/server/runtime.ts`.
4. Enheten dyker automatiskt upp i Dashboarden, på händelsebussen och i Regelbyggaren!
