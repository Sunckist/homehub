<script lang="ts">
  interface Props {
    icon?: string;
    class?: string;
  }

  let { icon, class: className = 'h-4.5 w-4.5' }: Props = $props();

  const variant = $derived.by(() => {
    const key = icon?.toLowerCase() ?? '';
    if (key.includes('sofa') || key.includes('arm_chair')) return 'sofa';
    if (key.includes('kitchen') || key.includes('cutlery') || key.includes('pot') || key.includes('hot_drink')) return 'kitchen';
    if (key.includes('bed')) return 'bed';
    if (key.includes('desk') || key.includes('office')) return 'desk';
    if (key.includes('bath') || key.includes('shower') || key.includes('sink') || key.includes('toothbrush')) return 'bath';
    if (key.includes('door') || key.includes('coat') || key.includes('stairway')) return 'hall';
    return 'none';
  });
</script>

{#if variant !== 'none'}
  <svg
    class={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    {#if variant === 'sofa'}
      <path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" />
      <path d="M3 12a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5H3v-5z" />
      <line x1="5" y1="17" x2="5" y2="19.5" />
      <line x1="19" y1="17" x2="19" y2="19.5" />
    {:else if variant === 'kitchen'}
      <path d="M6 3v7a2 2 0 0 0 4 0V3" />
      <line x1="8" y1="12" x2="8" y2="21" />
      <path d="M16 3v18" />
      <path d="M16 3c2 0 3 2 3 5v3h-3" />
    {:else if variant === 'bed'}
      <path d="M3 7v11" />
      <path d="M21 12v6" />
      <path d="M3 14h18" />
      <path d="M3 11h7a2 2 0 0 1 2 2v1H3v-3z" />
      <path d="M12 11h7a2 2 0 0 1 2 2v1h-9v-3z" />
    {:else if variant === 'desk'}
      <rect x="3" y="5" width="18" height="4" rx="1" />
      <line x1="5" y1="9" x2="5" y2="19" />
      <line x1="19" y1="9" x2="19" y2="19" />
      <line x1="14" y1="9" x2="14" y2="16" />
      <line x1="14" y1="13" x2="19" y2="13" />
    {:else if variant === 'bath'}
      <path d="M4 12h16v3a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-3z" />
      <path d="M6 12V6a2 2 0 0 1 4 0" />
      <line x1="7" y1="19" x2="6" y2="21" />
      <line x1="17" y1="19" x2="18" y2="21" />
    {:else if variant === 'hall'}
      <rect x="6" y="3" width="12" height="18" rx="1.5" />
      <circle cx="15" cy="12" r="0.8" fill="currentColor" />
    {/if}
  </svg>
{/if}
