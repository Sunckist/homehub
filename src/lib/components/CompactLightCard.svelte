<script lang="ts">
  import LightIcon from '$lib/components/LightIcon.svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { t } from '$lib/client/i18n.svelte';
  import { colorTempToCss } from '$lib/client/light-color';
  import type { Device } from '$lib/shared/types';

  interface Props {
    device: Device;
  }

  let { device }: Props = $props();

  const LONG_PRESS_DELAY_MS = 350;
  const DOUBLE_TAP_WINDOW_MS = 260;
  const DIRECTION_RESET_MS = 4000;
  const MS_PER_PERCENT = 30; // ~3.0s for a full 1% -> 100% hardware fade

  let busy = $state(false);
  let dimming = $state(false);
  let brightnessDraft = $state<number | null>(null);
  let tempIndicator = $state<number | null>(null);
  let lastDirection = $state<1 | -1>(-1);
  let activeDirection = $state<1 | -1>(1);

  let holdTimeout: ReturnType<typeof setTimeout> | null = null;
  let rafId: number | null = null;
  let singleTapTimeout: ReturnType<typeof setTimeout> | null = null;
  let tempIndicatorTimeout: ReturnType<typeof setTimeout> | null = null;
  let lastDimEndedAt = 0;
  let isPointerDown = false;
  let didLongPress = false;
  let rampStartLevel = 1;
  let rampTargetLevel = 100;
  let rampStartedAt = 0;
  let rampDurationMs = 0;

  const isOn = $derived(Boolean(device.state.on));
  const canDim = $derived(device.capabilities.includes('brightness'));
  const canColorTemp = $derived(device.capabilities.includes('color_temp'));
  const currentBrightness = $derived(brightnessDraft ?? device.state.brightness ?? 100);
  const lightColor = $derived(colorTempToCss(tempIndicator ?? device.state.colorTemp));

  const colorTempSteps = $derived.by(() => {
    const rawMin = device.state.colorTempMin ?? 2200;
    const rawMax = device.state.colorTempMax ?? 4000;
    const low = Math.min(rawMin, rawMax);
    const high = Math.max(rawMin, rawMax);

    const candidates =
      high >= 4800 ? [low, 2700, 4000, high] : [low, 2700, 3300, high];

    const steps: number[] = [];
    for (const k of candidates) {
      const clamped = Math.max(low, Math.min(high, Math.round(k)));
      if (steps.every((existing) => Math.abs(existing - clamped) >= 250)) {
        steps.push(clamped);
      }
    }
    return steps.sort((a, b) => a - b);
  });

  function clearHoldTimers() {
    if (holdTimeout) {
      clearTimeout(holdTimeout);
      holdTimeout = null;
    }
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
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
    if (colorTempSteps.length === 0) return;
    const current = tempIndicator ?? device.state.colorTemp ?? colorTempSteps[0];
    const next = colorTempSteps.find((k) => k > current + 150) ?? colorTempSteps[0];

    showTempBriefly(next);
    busy = true;
    await hubStore.sendCommand(device.id, {
      type: 'set_light',
      ...(isOn ? {} : { on: true }),
      colorTemp: next,
      transitionMs: 300
    });
    busy = false;
  }

  async function togglePower() {
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_power', on: !isOn });
    busy = false;
  }

  function animateRamp() {
    if (!dimming) return;
    const elapsed = performance.now() - rampStartedAt;
    const progress = rampDurationMs > 0 ? Math.min(1, elapsed / rampDurationMs) : 1;
    brightnessDraft = Math.round(rampStartLevel + (rampTargetLevel - rampStartLevel) * progress);

    if (progress < 1) {
      rafId = requestAnimationFrame(animateRamp);
    } else {
      rafId = null;
    }
  }

  async function startDimming() {
    if (!canDim || !device.reachable) return;

    clearSingleTapTimer();
    didLongPress = true;
    dimming = true;

    const wasOff = !isOn;
    const startLevel = wasOff ? 1 : (device.state.brightness ?? 50);
    const isFreshHold = Date.now() - lastDimEndedAt > DIRECTION_RESET_MS;

    if (wasOff || startLevel <= 1) {
      activeDirection = 1;
    } else if (startLevel >= 100) {
      activeDirection = -1;
    } else if (isFreshHold) {
      activeDirection = 1;
    } else {
      activeDirection = lastDirection === 1 ? -1 : 1;
    }
    lastDirection = activeDirection;

    rampStartLevel = startLevel;
    rampTargetLevel = activeDirection === 1 ? 100 : 1;
    rampDurationMs = Math.max(150, Math.abs(rampTargetLevel - rampStartLevel) * MS_PER_PERCENT);
    brightnessDraft = startLevel;
    rampStartedAt = performance.now();
    rafId = requestAnimationFrame(animateRamp);

    if (wasOff) {
      await hubStore.sendCommand(device.id, {
        type: 'set_light',
        on: true,
        brightness: 1,
        transitionMs: 0
      });
      if (!dimming) return;
      rampStartedAt = performance.now();
    }

    // Single smooth hardware fade to the endpoint; release locks the exact level
    void hubStore.sendCommand(device.id, {
      type: 'set_light',
      brightness: rampTargetLevel,
      transitionMs: rampDurationMs
    });
  }

  function handlePointerDown(event: PointerEvent) {
    if (!device.reachable || busy) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    isPointerDown = true;
    didLongPress = false;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);

    if (canDim) {
      holdTimeout = setTimeout(() => {
        void startDimming();
      }, LONG_PRESS_DELAY_MS);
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
          brightness: finalLevel,
          transitionMs: 80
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
  aria-label={isOn
    ? t('device.ariaTurnLightOff', { name: device.name })
    : t('device.ariaTurnLightOn', { name: device.name })}
  title={[
    t('device.hintShortPress'),
    canDim ? t('device.hintLongPress') : null,
    canColorTemp ? t('device.hintDoubleTap') : null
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
      {t('common.offline')}
    </span>
  {/if}

  <span
    class="shrink-0 {isOn || dimming ? '' : 'text-slate-700'}"
    style={isOn || dimming ? `color: ${lightColor};` : ''}
    aria-hidden="true"
  >
    <LightIcon
      icon={device.icon}
      lit={isOn || dimming}
      brightness={canDim ? currentBrightness : 100}
      class="h-14 w-14"
    />
  </span>

  <span class="w-full truncate text-sm font-medium text-white">{device.name}</span>
</button>
