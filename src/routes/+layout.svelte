<script lang="ts">
  import '../app.css';
  import { page } from '$app/state';
  import { onMount } from 'svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { t } from '$lib/client/i18n.svelte';
  import type { MessageKey } from '$lib/shared/i18n';

  let { data, children } = $props();

  $effect(() => {
    hubStore.hydrate(data.initialHub);
  });

  $effect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = hubStore.locale;
    }
  });

  onMount(() => {
    return hubStore.connect();
  });

  const navItems: { href: string; labelKey: MessageKey }[] = [
    { href: '/', labelKey: 'nav.dashboard' },
    { href: '/scenes', labelKey: 'nav.scenes' },
    { href: '/rules', labelKey: 'nav.automations' },
    { href: '/system', labelKey: 'nav.system' }
  ];

  function isActive(href: string): boolean {
    if (href === '/') return page.url.pathname === '/';
    return page.url.pathname.startsWith(href);
  }
</script>

<div class="min-h-screen bg-slate-950 text-slate-100">
  <header class="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
      <div class="flex items-center gap-3">
        <div
          class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/20"
          aria-hidden="true"
        >
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5z" />
          </svg>
        </div>
        <div>
          <a href="/" class="text-base font-semibold tracking-tight text-white">HomeHub</a>
          <div class="flex items-center gap-1.5 text-xs text-slate-400">
            <span
              class="inline-block h-2 w-2 rounded-full {hubStore.connectionState === 'connected'
                ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                : 'animate-pulse bg-amber-400'}"
            ></span>
            <span>
              {hubStore.connectionState === 'connected'
                ? t('connection.live')
                : hubStore.connectionState === 'connecting'
                  ? t('connection.connecting')
                  : t('connection.reconnecting')}
            </span>
          </div>
        </div>
      </div>

      <nav class="flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1">
        {#each navItems as item}
          <a
            href={item.href}
            class="rounded-lg px-3 py-1.5 text-sm font-medium transition-colors {isActive(item.href)
              ? 'bg-slate-800 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'}"
          >
            {t(item.labelKey)}
          </a>
        {/each}
      </nav>
    </div>
  </header>

  <main class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
    {@render children()}
  </main>

  {#if hubStore.toast}
    <div class="fixed right-4 bottom-4 z-50 max-w-sm">
      <div
        class="rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-md {hubStore.toast.kind === 'error'
          ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
          : 'border-slate-700 bg-slate-900/95 text-slate-100'}"
      >
        {hubStore.toast.message}
      </div>
    </div>
  {/if}
</div>
