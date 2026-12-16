# HomeHub — Agent Guidelines

## Overview & Stack
HomeHub is a lightweight, self-hosted smart-home hub built with **TypeScript (strict)** and **SvelteKit 2 / Svelte 5 (runes)** using `@sveltejs/adapter-node`, **Tailwind CSS v4**, **Zod**, **Vitest**, and **pnpm** (`pnpm@11.21.0`).

- Single Node.js process in production (Docker with `network_mode: host`).
- Real-time updates to the browser are pushed over **SSE (`/api/events`)**; control commands are sent via `POST /api/...`.

## Architecture Rules
- **Clean, testable core:** All code under `src/lib/server/core/`, `rules/`, `scenes/`, and `integrations/` must remain free of SvelteKit imports (`$env`, `$app`, etc.) so the entire test suite runs in plain Node/Vitest in under 1 second.
- **Event-driven design:** Integrations, `StateStore`, `RuleEngine`, and SSE communicate through the typed event bus (`src/lib/server/core/event-bus.ts`).
- **Port/Adapter for integrations:** New integrations (e.g., Google TV, BLE/MQTT) implement `Integration` in `src/lib/server/core/integration.ts` and encapsulate external libraries behind a mockable port interface (see `DirigeraClientPort`).
- **Persistence:** Rules (`data/rules.json`), custom scenes (`data/scenes.json`), and hub settings (`data/settings.json`) are stored using atomic file writes (temp file + `rename`) behind `RuleStore`/`SceneStore`/`SettingsStore` interfaces with `InMemory*` variants for tests.
- **Configuration:** Environment variables are loaded via `$env/dynamic/private` in `src/hooks.server.ts` and validated in `src/lib/server/config.ts`. The simulator (`MockIntegration`) is automatically enabled when `DIRIGERA_ACCESS_TOKEN` is missing and `ENABLE_MOCK_INTEGRATION` is not `false`.

## IKEA Dirigera — Real-Hardware Notes
- **Inverted Kelvin scale:** Dirigera returns `colorTemperatureMin`/`Max` in reversed order (Zigbee mireds, e.g., `min=6535`, `max=2202`). Always normalize with `Math.min` / `Math.max`.
- **Smooth dimming:** `transitionTime` in the `dirigera` package is specified in **milliseconds**. Long-press dimming uses a two-call hardware ramp (1 call toward `100`/`1` with `transitionTime`, 1 stop call on release) rather than rapid step calls.
- **Readable vs. writable color temperature:** The `color_temp` capability is controlled by `capabilities.canReceive.includes('colorTemperature')`, but `attributes.colorTemperature` is always saved in `state.colorTemp` when present so the icon color can reflect the bulb even if its temperature is fixed.
- **HMR in `pnpm dev`:** `HomeHubRuntime` is cached on `globalThis` to avoid leaking WebSockets to Dirigera during UI HMR. Changes under `src/lib/server/**` require restarting `pnpm dev`.

## UI & Language Guidelines
- All UI copy is localized via `src/lib/shared/i18n/` (`sv` and `en` built in by default; configurable in the System tab and persisted in `data/settings.json`). Keep all new UI strings extracted into both catalogs with natural phrasing (e.g., verb-first action descriptions like *"Tänd Fönsterlampa (15%)"* / *"Turn on Window Lamp (15%)"*).
- Technical rule expressions are hidden behind human-readable localized aliases in `src/lib/shared/rule-presets.ts` with an `(i)` tooltip displaying the technical expression and a custom expression fallback option.
- Lights and outlets on the Dashboard use compact push-button cards (`CompactLightCard` / `CompactOutletCard`) with neutral gray/light borders, where the light icon comes from Dirigera's `customIcon` and is tinted according to color temperature.
- Keep responses and communication factual, concise, and neutral (avoid excessive praise or encouragement).

## Security & Privacy
- **Never read, log, or commit `.env`**, Dirigera tokens, SSH passwords, or local deploy scripts (`scripts/deploy-pi.sh` is gitignored).
- Production deployment is handled by the user in their own terminal.

## Verification & Commits
Always run before committing:
```bash
pnpm test    # Vitest (fast in-memory tests)
pnpm check   # svelte-check + TypeScript strict
pnpm build   # Production build (@sveltejs/adapter-node)
```
Split changes into clear, logical, atomic commits.
