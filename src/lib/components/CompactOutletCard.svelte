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

  let busy = $state(false);
  const isOn = $derived(Boolean(device.state.on));
  const defaultLightColor = colorTempToCss(undefined);

  const iconKind = $derived.by(() => {
    const key = device.icon?.toLowerCase() ?? '';
    if (key.includes('fan')) return 'fan';
    if (key.startsWith('lighting_')) return 'light';
    return 'power';
  });

  async function togglePower() {
    if (!device.reachable || busy) return;
    busy = true;
    await hubStore.sendCommand(device.id, { type: 'set_power', on: !isOn });
    busy = false;
  }
</script>

<button
  type="button"
  disabled={busy || !device.reachable}
  onclick={togglePower}
  aria-label={isOn
    ? t('device.ariaTurnPowerOff', { name: device.name })
    : t('device.ariaTurnPowerOn', { name: device.name })}
  class="relative flex min-h-32 w-full touch-none flex-col items-center justify-center gap-2.5 overflow-hidden rounded-2xl border px-3 py-4 text-center transition-all duration-150 select-none disabled:opacity-40 shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_4px_0_0_rgba(2,6,23,0.95),0_6px_14px_rgba(0,0,0,0.35)] active:translate-y-[2px] active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.4),0_1px_0_0_rgba(2,6,23,0.95)] {isOn
    ? 'border-slate-400/55 bg-gradient-to-b from-slate-700/65 via-slate-800/90 to-slate-900 hover:border-slate-300/70'
    : 'border-slate-800/80 bg-gradient-to-b from-slate-900/70 to-slate-950 hover:border-slate-700'}"
>
  {#if !device.reachable}
    <span class="absolute top-2.5 right-3 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
      {t('common.offline')}
    </span>
  {/if}

  <span
    class="shrink-0 {isOn ? '' : 'text-slate-700'}"
    style={isOn ? `color: ${defaultLightColor};` : ''}
    aria-hidden="true"
  >
    {#if iconKind === 'light'}
      <LightIcon icon={device.icon} lit={isOn} class="h-14 w-14" />
    {:else if iconKind === 'fan'}
      <svg
        class="h-14 w-14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <circle cx="12" cy="12" r="2.2" fill={isOn ? 'currentColor' : 'none'} />
        <path
          d="M12 9.8c0-3.2 2.2-6.3 4.8-5.3 2 .8.9 3.9-2.8 5.8"
          fill={isOn ? 'currentColor' : 'none'}
        />
        <path
          d="M14.2 12c3.2 0 6.3 2.2 5.3 4.8-.8 2-3.9.9-5.8-2.8"
          fill={isOn ? 'currentColor' : 'none'}
        />
        <path
          d="M12 14.2c0 3.2-2.2 6.3-4.8 5.3-2-.8-.9-3.9 2.8-5.8"
          fill={isOn ? 'currentColor' : 'none'}
        />
        <path
          d="M9.8 12c-3.2 0-6.3-2.2-5.3-4.8.8-2 3.9-.9 5.8 2.8"
          fill={isOn ? 'currentColor' : 'none'}
        />
      </svg>
    {:else}
      <svg
        class="h-12 w-12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M12 3v9" />
        <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
      </svg>
    {/if}
  </span>

  <span class="w-full truncate text-sm font-medium text-white">{device.name}</span>
</button>
