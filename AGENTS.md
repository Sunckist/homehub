# HomeHub — Agent Guidelines

## Översikt & Stack
HomeHub är en lättviktig smart-hem-hubb för Raspberry Pi 4, byggd i **TypeScript (strict)** och **SvelteKit 2 / Svelte 5 (runes)** med `@sveltejs/adapter-node`, **Tailwind CSS v4**, **Zod**, **Vitest** och **pnpm** (`pnpm@11.21.0`).

- En enda Node-process i produktion (Docker med `network_mode: host` på Raspberry Pi 4).
- Realtidsuppdateringar till webbläsaren går via **SSE (`/api/events`)**; styrkommandon via `POST /api/...`.

## Arkitekturregler
- **Ren, testbar kärna:** All kod under `src/lib/server/core/`, `rules/`, `scenes/` och `integrations/` ska hållas fri från SvelteKit-importer (`$env`, `$app` m.fl.) så att hela testsviten kör i ren Node/Vitest på < 1 sekund.
- **Event-driven design:** Integrationer, `StateStore`, `RuleEngine` och SSE pratar genom den typade händelsebussen (`src/lib/server/core/event-bus.ts`).
- **Port/Adapter för integrationer:** Nya integrationer (t.ex. Google TV, BLE/MQTT) implementerar `Integration` i `src/lib/server/core/integration.ts` och kapslar in externa bibliotek bakom ett mockbart port-interface (se `DirigeraClientPort`).
- **Persistens:** Regler (`data/rules.json`) och egna scener (`data/scenes.json`) lagras med atomisk filskrivning (temp-fil + `rename`) bakom `RuleStore`/`SceneStore`-interface med `InMemory*`-varianter för tester.
- **Konfiguration:** Miljövariabler laddas via `$env/dynamic/private` i `src/hooks.server.ts` och valideras i `src/lib/server/config.ts`. Simulatorn (`MockIntegration`) aktiveras automatiskt om `DIRIGERA_ACCESS_TOKEN` saknas och `ENABLE_MOCK_INTEGRATION` inte är `false`.

## IKEA Dirigera — Viktiga detaljer från riktig hårdvara
- **Inverterad Kelvin-skala:** Dirigera returnerar `colorTemperatureMin`/`Max` i omvänd ordning (Zigbee mireds, t.ex. `min=6535`, `max=2202`). Normalisera alltid med `Math.min` / `Math.max`.
- **Mjuk dimring:** `transitionTime` i `dirigera`-paketet anges i **millisekunder**. Långtrycksdimring använder en två-anrops hårdvaruramp (1 anrop mot `100`/`1` med `transitionTime`, 1 stopp-anrop vid release) istället för täta steg-anrop.
- **Läsbar vs skrivbar färgtemperatur:** `color_temp`-kapabiliteten styrs av `capabilities.canReceive.includes('colorTemperature')`, men `attributes.colorTemperature` sparas alltid i `state.colorTemp` när det finns så ikonfärgen kan spegla lampan även om temperaturen är fast.
- **HMR i `pnpm dev`:** `HomeHubRuntime` cachas i `globalThis` för att inte läcka WebSockets mot Dirigera vid UI-HMR. Efter ändringar i `src/lib/server/**` krävs omstart av `pnpm dev`.

## UI- och språkriktlinjer
- Gränssnittet är på **svenska** med naturligt språk (t.ex. *Automationer*, *Tänd/Släckt*, verb först i åtgärdsbeskrivningar som *"Tänd Fönsterlampa (15%)"*).
- Tekniska regeluttryck döljs bakom begripliga alias i `src/lib/shared/rule-presets.ts` med en `(i)`-tooltip som visar det tekniska uttrycket och ett *"Eget uttryck..."*-val som fallback.
- Lampor och uttag på Dashboarden använder kompakta tryckknappskort (`CompactLightCard` / `CompactOutletCard`) med neutrala grå/ljusa ramar, där lampikonen hämtas från Dirigeras `customIcon` och färgsätts efter färgtemperatur.
- Håll svar och kommunikation sakliga, korta och neutrala (undvik överdrivet beröm/uppmuntran).

## Säkerhet & Sekretess
- **Läs, logga eller checka aldrig in `.env`**, Dirigera-tokens, SSH-lösenord eller lokala deploy-skript (`scripts/deploy-pi.sh` är gitignorerad).
- Deploy till Raspberry Pi sköts av användaren i egen terminal.

## Verifiering & Commits
Kör alltid innan commit:
```bash
pnpm test    # Vitest (snabba in-memory-tester)
pnpm check   # svelte-check + TypeScript strict
pnpm build   # Produktionsbygge (@sveltejs/adapter-node)
```
Dela upp ändringar i tydliga, logiska, atomära commits.
