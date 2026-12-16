<script lang="ts">
  import LightIcon from '$lib/components/LightIcon.svelte';
  import { colorTempToCss } from '$lib/client/light-color';
  import type { Device, PlaybackState } from '$lib/shared/types';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { t } from '$lib/client/i18n.svelte';

  interface Props {
    device: Device;
  }

  let { device }: Props = $props();

  let busy = $state(false);
  let brightnessDraft = $state<number | null>(null);
  let colorTempDraft = $state<number | null>(null);
  let brightnessTimer: ReturnType<typeof setTimeout> | null = null;
  let colorTempTimer: ReturnType<typeof setTimeout> | null = null;

  const isOn = $derived(Boolean(device.state.on));
  const currentBrightness = $derived(brightnessDraft ?? device.state.brightness ?? 100);
  const brightnessPercent = $derived(Math.max(0, Math.min(100, ((currentBrightness - 1) / 99) * 100)));
  const currentColorTemp = $derived(colorTempDraft ?? device.state.colorTemp ?? 2700);
  const lightColor = $derived(colorTempToCss(colorTempDraft ?? device.state.colorTemp));
  const rawMinTemp = $derived(device.state.colorTempMin ?? 2200);
  const rawMaxTemp = $derived(device.state.colorTempMax ?? 4000);
  const minColorTemp = $derived(Math.min(rawMinTemp, rawMaxTemp));
  const maxColorTemp = $derived(Math.max(rawMinTemp, rawMaxTemp));
  const playbackState = $derived((device.state.playbackState ?? 'idle') as PlaybackState);

  const playbackLabels = $derived<Record<PlaybackState, string>>({
    playing: t('device.playback.playing'),
    paused: t('device.playback.paused'),
    stopped: t('device.playback.stopped'),
    idle: t('device.playback.idle')
  });

  async function togglePower() {
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_power', on: !isOn });
    busy = false;
  }

  function handleBrightnessInput(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    brightnessDraft = value;
    if (brightnessTimer) clearTimeout(brightnessTimer);
    brightnessTimer = setTimeout(async () => {
      await hubStore.sendCommand(device.id, {
        type: 'set_light',
        brightness: value,
        transitionMs: 250
      });
      brightnessDraft = null;
    }, 150);
  }

  function handleColorTempInput(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    colorTempDraft = value;
    if (colorTempTimer) clearTimeout(colorTempTimer);
    colorTempTimer = setTimeout(async () => {
      await hubStore.sendCommand(device.id, {
        type: 'set_light',
        colorTemp: value,
        transitionMs: 250
      });
      colorTempDraft = null;
    }, 150);
  }

  async function setPlayback(nextState: PlaybackState) {
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_playback', state: nextState });
    busy = false;
  }
</script>

<article
  class="group relative flex flex-col justify-between rounded-2xl border p-4 transition-all duration-200 {device.kind === 'light' && isOn
    ? 'border-slate-400/50 bg-gradient-to-b from-slate-800/90 to-slate-900/95 shadow-lg shadow-slate-950/40'
    : device.kind === 'media_player' && playbackState === 'playing'
      ? 'border-sky-400/40 bg-gradient-to-b from-sky-500/10 to-slate-900/90'
      : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'}"
>
  <div class="flex items-start justify-between gap-3">
    <div class="min-w-0">
      <div class="flex items-center gap-2">
        <h3 class="truncate text-base font-medium text-white">{device.name}</h3>
        {#if !device.reachable}
          <span class="rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300">
            {t('common.offline')}
          </span>
        {/if}
      </div>
      <p class="mt-0.5 text-xs text-slate-400">
        {#if device.kind === 'light'}
          {isOn
            ? device.capabilities.includes('brightness')
              ? `${t('device.lightOn')} · ${currentBrightness}%`
              : t('device.lightOn')
            : t('device.lightOff')}
          {#if isOn && device.capabilities.includes('color_temp')}
            · {currentColorTemp}K
          {/if}
        {:else if device.kind === 'outlet'}
          {isOn ? t('device.powerOn') : t('device.powerOff')}
        {:else if device.kind === 'media_player'}
          {playbackLabels[playbackState]}
          {#if device.state.mediaApp}
            · {device.state.mediaApp}
          {/if}
          {#if device.state.mediaTitle}
            ({device.state.mediaTitle})
          {/if}
        {:else}
          {device.kind}
        {/if}
      </p>
    </div>

    {#if device.capabilities.includes('power')}
      <button
        type="button"
        disabled={busy || !device.reachable}
        onclick={togglePower}
        aria-label={device.kind === 'light'
          ? isOn
            ? t('device.ariaTurnLightOff', { name: device.name })
            : t('device.ariaTurnLightOn', { name: device.name })
          : isOn
            ? t('device.ariaTurnPowerOff', { name: device.name })
            : t('device.ariaTurnPowerOn', { name: device.name })}
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all disabled:opacity-40 {device.kind === 'light'
          ? isOn
            ? 'border-slate-400/50 bg-slate-700/70 hover:bg-slate-700'
            : 'border-slate-800 bg-slate-900 text-slate-500 hover:border-slate-700 hover:text-slate-300'
          : isOn
            ? 'border-amber-400/50 bg-amber-400 text-slate-950 shadow-md shadow-amber-400/20 hover:bg-amber-300'
            : 'border-slate-700 bg-slate-800/80 text-slate-300 hover:border-slate-600 hover:bg-slate-800'}"
      >
        {#if device.kind === 'light'}
          <span
            class="inline-flex transition-colors duration-200"
            style={isOn ? `color: ${lightColor};` : ''}
          >
            <LightIcon icon={device.icon} lit={isOn} />
          </span>
        {:else}
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 3v9m6.364-5.364a9 9 0 1 1-12.728 0" />
          </svg>
        {/if}
      </button>
    {:else if device.kind === 'media_player'}
      <span
        class="rounded-full px-2.5 py-1 text-xs font-medium {playbackState === 'playing'
          ? 'bg-sky-400/20 text-sky-300'
          : playbackState === 'paused'
            ? 'bg-amber-400/20 text-amber-300'
            : 'bg-slate-800 text-slate-400'}"
      >
        {playbackLabels[playbackState]}
      </span>
    {/if}
  </div>

  {#if device.kind === 'light' && (device.capabilities.includes('brightness') || device.capabilities.includes('color_temp'))}
    <div class="mt-4 space-y-3 border-t border-slate-800/80 pt-3">
      {#if device.capabilities.includes('brightness')}
        <label class="block">
          <div class="mb-1 flex items-center justify-between text-xs text-slate-400">
            <span>{t('device.brightness')}</span>
            <span class="tabular-nums text-slate-300">{currentBrightness}%</span>
          </div>
          <input
            type="range"
            min="1"
            max="100"
            value={currentBrightness}
            disabled={!device.reachable}
            oninput={handleBrightnessInput}
            style="background: linear-gradient(to right, {isOn
              ? '#fbbf24'
              : '#64748b'} 0%, {isOn
              ? '#fbbf24'
              : '#64748b'} {brightnessPercent}%, #1e293b {brightnessPercent}%, #1e293b 100%);"
            class="h-1.5 w-full cursor-pointer appearance-none rounded-lg accent-amber-400"
          />
        </label>
      {/if}

      {#if device.capabilities.includes('color_temp')}
        <label class="block">
          <div class="mb-1 flex items-center justify-between text-xs text-slate-400">
            <span>{t('device.colorTemp')}</span>
            <span class="tabular-nums text-slate-300">{currentColorTemp}K</span>
          </div>
          <input
            type="range"
            min={minColorTemp}
            max={maxColorTemp}
            step="50"
            value={currentColorTemp}
            disabled={!device.reachable}
            oninput={handleColorTempInput}
            class="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-gradient-to-r from-amber-500/70 via-amber-100/70 to-sky-300/70 accent-white"
          />
        </label>
      {/if}
    </div>
  {/if}

  {#if device.capabilities.includes('media_playback')}
    <div class="mt-4 flex items-center gap-2 border-t border-slate-800/80 pt-3">
      <button
        type="button"
        disabled={busy}
        onclick={() => setPlayback('playing')}
        class="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors {playbackState === 'playing'
          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
          : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'}"
      >
        {t('device.action.play')}
      </button>
      <button
        type="button"
        disabled={busy}
        onclick={() => setPlayback('paused')}
        class="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors {playbackState === 'paused'
          ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
          : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'}"
      >
        {t('device.action.pause')}
      </button>
      <button
        type="button"
        disabled={busy}
        onclick={() => setPlayback('stopped')}
        class="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors {playbackState === 'stopped'
          ? 'border-slate-500 bg-slate-700 text-white'
          : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:bg-slate-800'}"
      >
        {t('device.action.stop')}
      </button>
    </div>
  {/if}

  <div class="mt-3 flex items-center justify-between text-[11px] text-slate-500">
    <span>{device.integrationId}</span>
    <span class="truncate font-mono">{device.externalId}</span>
  </div>
</article>
