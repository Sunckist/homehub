<script lang="ts">
  import SunIcon from './SunIcon.svelte';

  interface Props {
    icon?: string;
    lit: boolean;
    brightness?: number;
    class?: string;
  }

  let { icon, lit, brightness, class: className = 'h-6 w-6' }: Props = $props();

  type LampVariant =
    | 'floor'
    | 'table'
    | 'desk'
    | 'pendant'
    | 'chandelier'
    | 'wall'
    | 'strip'
    | 'ceiling_circle'
    | 'sun';

  const variant = $derived.by<LampVariant>(() => {
    const key = icon?.toLowerCase() ?? '';
    if (!key) return 'sun';
    if (key.includes('floor') || key.includes('ached') || key.includes('arched')) return 'floor';
    if (key.includes('desk')) return 'desk';
    if (key.includes('table') || key.includes('nightstand')) return 'table';
    if (key.includes('pendant')) return 'pendant';
    if (key.includes('chandelier') || key.includes('spot')) return 'chandelier';
    if (key.includes('wall')) return 'wall';
    if (key.includes('strip')) return 'strip';
    if (
      key.includes('ceiling') ||
      key.includes('dome') ||
      key.includes('panel') ||
      key.includes('circle') ||
      key.includes('fan')
    ) {
      return 'ceiling_circle';
    }
    return 'sun';
  });

  const iconOpacity = $derived.by(() => {
    if (!lit || brightness === undefined) return 1;
    const factor = Math.max(0, Math.min(1, brightness / 100));
    return +(0.38 + factor * 0.62).toFixed(2);
  });
</script>

{#if variant === 'sun'}
  <SunIcon {lit} {brightness} class={className} />
{:else}
  <svg
    class={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    style="opacity: {iconOpacity};"
  >
    {#if variant === 'floor'}
      <path d="M8 3.5h8l2.2 7H5.8l2.2-7z" fill={lit ? 'currentColor' : 'none'} />
      <line x1="12" y1="10.5" x2="12" y2="20.5" />
      <line x1="8.5" y1="20.5" x2="15.5" y2="20.5" />
    {:else if variant === 'table'}
      <path d="M7 5h10l2.4 7.5H4.6L7 5z" fill={lit ? 'currentColor' : 'none'} />
      <line x1="12" y1="12.5" x2="12" y2="18.5" />
      <path d="M8.5 18.5h7l1 2h-9l1-2z" />
    {:else if variant === 'desk'}
      <path d="M12.5 3.8l6.2 5.4-3.8 2.4-4.2-3.6 1.8-4.2z" fill={lit ? 'currentColor' : 'none'} />
      <path d="M11.8 7.5L7 12.5 10.5 19.5" />
      <line x1="6.5" y1="20" x2="16.5" y2="20" />
    {:else if variant === 'pendant'}
      <line x1="12" y1="2.5" x2="12" y2="8.5" />
      <path d="M5.5 16a6.5 6.5 0 0 1 13 0h-13z" fill={lit ? 'currentColor' : 'none'} />
      <path d="M10 16a2 2 0 0 0 4 0" fill={lit ? 'currentColor' : 'none'} />
    {:else if variant === 'chandelier'}
      <line x1="9" y1="3" x2="15" y2="3" />
      <line x1="12" y1="3" x2="12" y2="7.5" />
      <line x1="5.5" y1="7.5" x2="18.5" y2="7.5" />
      <line x1="6.5" y1="7.5" x2="6.5" y2="12" />
      <line x1="12" y1="7.5" x2="12" y2="13.5" />
      <line x1="17.5" y1="7.5" x2="17.5" y2="12" />
      <circle cx="6.5" cy="14.5" r="2.3" fill={lit ? 'currentColor' : 'none'} />
      <circle cx="12" cy="16.2" r="2.3" fill={lit ? 'currentColor' : 'none'} />
      <circle cx="17.5" cy="14.5" r="2.3" fill={lit ? 'currentColor' : 'none'} />
    {:else if variant === 'wall'}
      <line x1="4.5" y1="6.5" x2="4.5" y2="17.5" />
      <path d="M4.5 9.5h7a3 3 0 0 1 3 3" />
      <path d="M9.5 17.5a5 5 0 0 1 10 0h-10z" fill={lit ? 'currentColor' : 'none'} />
      <path d="M13 17.5a1.5 1.5 0 0 0 3 0" fill={lit ? 'currentColor' : 'none'} />
    {:else if variant === 'strip'}
      <rect x="3" y="9.5" width="18" height="5" rx="2.5" fill={lit ? 'currentColor' : 'none'} />
      {#if lit}
        <line x1="7" y1="5.5" x2="7" y2="7" />
        <line x1="12" y1="5.5" x2="12" y2="7" />
        <line x1="17" y1="5.5" x2="17" y2="7" />
        <line x1="7" y1="17" x2="7" y2="18.5" />
        <line x1="12" y1="17" x2="12" y2="18.5" />
        <line x1="17" y1="17" x2="17" y2="18.5" />
      {/if}
    {:else if variant === 'ceiling_circle'}
      <circle cx="12" cy="12" r="8" fill={lit ? 'currentColor' : 'none'} />
      <circle cx="12" cy="12" r="3" />
    {/if}
  </svg>
{/if}
