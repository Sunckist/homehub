<script lang="ts">
  interface Props {
    lit: boolean;
    /** Optional brightness level (0-100) to scale icon brightness/opacity when lit */
    brightness?: number;
    class?: string;
  }

  let { lit, brightness, class: className = 'h-6 w-6' }: Props = $props();

  const iconOpacity = $derived.by(() => {
    if (!lit || brightness === undefined) return 1;
    const factor = Math.max(0, Math.min(1, brightness / 100));
    return +(0.38 + factor * 0.62).toFixed(2);
  });
</script>

<svg
  class={className}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.9"
  stroke-linecap="round"
  stroke-linejoin="round"
  style="opacity: {iconOpacity};"
>
  <circle cx="12" cy="12" r="4.5" fill={lit ? 'currentColor' : 'none'} />
  <line x1="12" y1="1.8" x2="12" y2="4.4" />
  <line x1="12" y1="19.6" x2="12" y2="22.2" />
  <line x1="1.8" y1="12" x2="4.4" y2="12" />
  <line x1="19.6" y1="12" x2="22.2" y2="12" />
  <line x1="4.79" y1="4.79" x2="6.63" y2="6.63" />
  <line x1="19.21" y1="4.79" x2="17.37" y2="6.63" />
  <line x1="4.79" y1="19.21" x2="6.63" y2="17.37" />
  <line x1="19.21" y1="19.21" x2="17.37" y2="17.37" />
</svg>
