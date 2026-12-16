<script lang="ts">
  import SunIcon from '$lib/components/SunIcon.svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { colorTempToCss } from '$lib/client/light-color';
  import type { Device } from '$lib/shared/types';

  interface Props {
    device: Device;
  }

  let { device }: Props = $props();

  const LONG_PRESS_DELAY_MS = 350;
  const DOUBLE_TAP_WINDOW_MS = 260;
  const DIRECTION_RESET_MS = 4000;
  const DIM_TICK_MS = 85;
  const DIM_STEP = 4;
  const SEND_THROTTLE_MS = 180;

  let busy = $state(false);
  let dimming = $state(false);
  let brightnessDraft = $state<number | null>(null);
  let tempIndicator = $state<number | null>(null);
  let lastDirection = $state<1 | -1>(-1);
  let activeDirection = $state<1 | -1>(1);

  let holdTimeout: ReturnType<typeof setTimeout> | null = null;
  let dimInterval: ReturnType<typeof setInterval> | null = null;
  let singleTapTimeout: ReturnType<typeof setTimeout> | null = null;
  let tempIndicatorTimeout: ReturnType<typeof setTimeout> | null = null;
  let lastSentAt = 0;
  let lastDimEndedAt = 0;
  let isPointerDown = false;
  let didLongPress = false;

  const isOn = $derived(Boolean(device.state.on));
  const canDim = $derived(device.capabilities.includes('brightness'));
  const canColorTemp = $derived(device.capabilities.includes('color_temp'));
  const currentBrightness = $derived(brightnessDraft ?? device.state.brightness ?? 100);
  const lightColor = $derived(colorTempToCss(canColorTemp ? (tempIndicator ?? device.state.colorTemp) : undefined));

  const colorTempSteps = $derived.by(() => {
    const min = device.state.colorTempMin ?? 2200;
    const max = device.state.colorTempMax ?? 4000;
    const standard = [2200, 2700, 3300, 4000];
    const inRange = standard.filter((k) => k >= min && k <= max);
    if (inRange.length >= 2) return inRange;
    const mid = Math.round((min + max) / 2 / 50) * 50;
    return [min, mid, max];
  });

  function clearHoldTimers() {
    if (holdTimeout) {
      clearTimeout(holdTimeout);
      holdTimeout = null;
    }
    if (dimInterval) {
      clearInterval(dimInterval);
      dimInterval = null;
    }
  }

  function clearSingleTapTimer() {
    if (singleTapTimeout) {
      clearTimeout(singleTapTimeout);
      singleTapTimeout = null;
    }
  }

  function showTempBriefly(kelvin: number) {
    tempIndicator = kelvin;
    if (tempIndicatorTimeout) clearTimeout(tempIndicatorTimeout);
    tempIndicatorTimeout = setTimeout(() => {
      tempIndicator = null;
      tempIndicatorTimeout = null;
    }, 1200);
  }

  async function cycleColorTemp() {
    const current = device.state.colorTemp ?? colorTempSteps[0];
    const next =
      colorTempSteps.find((k) => k > current + 75) ?? colorTempSteps[0];

    showTempBriefly(next);
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_light', on: true, colorTemp: next });
    busy = false;
  }

  async function togglePower() {
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_power', on: !isOn });
    busy = false;
  }

  function startDimming() {
    if (!canDim || !device.reachable) return;

    clearSingleTapTimer();
    didLongPress = true;
    dimming = true;

    let level = isOn ? (device.state.brightness ?? 50) : 5;
    const isFreshHold = Date.now() - lastDimEndedAt > DIRECTION_RESET_MS;
    if (!isOn || level <= 1) {
      activeDirection = 1;
    } else if (level >= 100) {
      activeDirection = -1;
    } else if (isFreshHold) {
      activeDirection = 1;
    } else {
      activeDirection = lastDirection === 1 ? -1 : 1;
    }
    lastDirection = activeDirection;
    brightnessDraft = level;
    lastSentAt = 0;

    dimInterval = setInterval(() => {
      level = Math.max(1, Math.min(100, level + activeDirection * DIM_STEP));
      brightnessDraft = level;

      const now = Date.now();
      if (now - lastSentAt >= SEND_THROTTLE_MS) {
        lastSentAt = now;
        void hubStore.sendCommand(device.id, { type: 'set_light', on: true, brightness: level });
      }

      if (level === 1 || level === 100) {
        clearHoldTimers();
      }
    }, DIM_TICK_MS);
  }

  function handlePointerDown(event: PointerEvent) {
    if (!device.reachable || busy) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    isPointerDown = true;
    didLongPress = false;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);

    if (canDim) {
      holdTimeout = setTimeout(startDimming, LONG_PRESS_DELAY_MS);
    }
  }

  async function finishPointer(cancelled = false) {
    if (!isPointerDown) return;
    isPointerDown = false;
    clearHoldTimers();

    if (didLongPress) {
      const finalLevel = brightnessDraft;
      dimming = false;
      lastDimEndedAt = Date.now();
      if (finalLevel !== null) {
        await hubStore.sendCommand(device.id, {
          type: 'set_light',
          on: true,
          brightness: finalLevel
        });
      }
      brightnessDraft = null;
      return;
    }

    if (cancelled) return;

    if (!canColorTemp) {
      await togglePower();
      return;
    }

    if (singleTapTimeout) {
      clearSingleTapTimer();
      await cycleColorTemp();
    } else {
      singleTapTimeout = setTimeout(() => {
        singleTapTimeout = null;
        void togglePower();
      }, DOUBLE_TAP_WINDOW_MS);
    }
  }

  async function handleKeyDown(event: KeyboardEvent) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!device.reachable || busy) return;
      await togglePower();
    }
  }

  $effect(() => {
    return () => {
      clearHoldTimers();
      clearSingleTapTimer();
      if (tempIndicatorTimeout) clearTimeout(tempIndicatorTimeout);
    };
  });
</script>

<button
  type="button"
  disabled={busy || !device.reachable}
  onpointerdown={handlePointerDown}
  onpointerup={() => finishPointer(false)}
  onpointercancel={() => finishPointer(true)}
  onkeydown={handleKeyDown}
  oncontextmenu={(e) => e.preventDefault()}
  aria-label={isOn ? `Släck ${device.name}` : `Tänd ${device.name}`}
  title={[
    'Kort tryck: tänd/släck',
    canDim ? 'Långtryck: dimma' : null,
    canColorTemp ? 'Dubbeltryck: byt färgtemperatur' : null
  ]
    .filter(Boolean)
    .join(' · ')}
  class="relative flex min-h-32 w-full touch-none flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl border px-3 py-4 text-center transition-all duration-150 select-none disabled:opacity-40 {isOn || dimming
    ? 'border-slate-400/55 bg-gradient-to-b from-slate-700/65 via-slate-800/90 to-slate-900 hover:border-slate-300/70'
    : 'border-slate-800/80 bg-gradient-to-b from-slate-900/70 to-slate-950 hover:border-slate-700'} {dimming
    ? 'translate-y-[2px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.45),0_1px_0_0_rgba(2,6,23,0.95)]'
    : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_4px_0_0_rgba(2,6,23,0.95),0_6px_14px_rgba(0,0,0,0.35)] active:translate-y-[2px] active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.4),0_1px_0_0_rgba(2,6,23,0.95)]'}"
>
  {#if dimming}
    <span class="absolute top-2.5 right-3 text-xs font-medium text-white tabular-nums">
      {activeDirection === 1 ? '▲' : '▼'} {currentBrightness}%
    </span>
  {:else if tempIndicator !== null}
    <span class="absolute top-2.5 right-3 text-xs font-medium text-white tabular-nums">
      {tempIndicator}K
    </span>
  {:else if !device.reachable}
    <span class="absolute top-2.5 right-3 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
      Offline
    </span>
  {/if}

  <span
    class="shrink-0 {isOn || dimming ? '' : 'text-slate-700'}"
    style={isOn || dimming ? `color: ${lightColor};` : ''}
    aria-hidden="true"
  >
    <SunIcon lit={isOn || dimming} brightness={canDim ? currentBrightness : 100} class="h-14 w-14" />
  </span>

  <span class="w-full truncate text-sm font-medium text-white">{device.name}</span>
</button>
