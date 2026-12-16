<script lang="ts">
  import { hubStore } from '$lib/client/hub-store.svelte';
  import type { HubEvent, IntegrationStatus } from '$lib/shared/types';

  type FilterType = 'all' | 'device' | 'rule' | 'scene' | 'integration';
  let filter = $state<FilterType>('all');

  const lights = $derived(hubStore.devices.filter((d) => d.kind === 'light'));
  const activeLights = $derived(lights.filter((d) => Boolean(d.state.on)));
  const connectedIntegrations = $derived(
    hubStore.integrations.filter((i) => i.status === 'connected').length
  );

  const statusStyles: Record<IntegrationStatus, string> = {
    connected: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    starting: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    degraded: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    disconnected: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    stopped: 'bg-slate-800 text-slate-400 border-slate-700'
  };

  const filteredEvents = $derived.by(() => {
    const reversed = [...hubStore.recentEvents].reverse();
    if (filter === 'all') return reversed;
    return reversed.filter((event) => event.type.startsWith(`${filter}.`));
  });

  function formatEventSummary(event: HubEvent): string {
    switch (event.type) {
      case 'device.discovered':
        return `${event.device.name} (${event.device.id}) registrerad`;
      case 'device.updated':
        return `${event.device.name}: [${event.changedAttributes.join(', ')}] → ${JSON.stringify(event.device.state)}`;
      case 'device.removed':
        return `Enhet borttagen: ${event.deviceId}`;
      case 'scene.triggered':
        return `Scen aktiverad: ${event.sceneName ?? event.sceneId}`;
      case 'scene.upserted':
        return `Scen sparad: ${event.scene.name} (${event.scene.id})`;
      case 'scene.removed':
        return `Scen borttagen: ${event.sceneId}`;
      case 'integration.status':
        return `${event.health.name}: ${event.health.status}${event.health.message ? ` — ${event.health.message}` : ''}`;
      case 'rule.triggered':
        return `Regel körd: "${event.ruleName}"`;
      case 'rule.action_failed':
        return `Regelfel i "${event.ruleName}": ${event.error}`;
    }
  }

  function badgeColor(type: HubEvent['type']): string {
    if (type.startsWith('device.')) return 'bg-sky-500/15 text-sky-300';
    if (type === 'rule.action_failed') return 'bg-rose-500/15 text-rose-300';
    if (type.startsWith('rule.')) return 'bg-emerald-500/15 text-emerald-300';
    if (type.startsWith('scene.')) return 'bg-amber-500/15 text-amber-300';
    return 'bg-slate-800 text-slate-300';
  }
</script>

<svelte:head>
  <title>System & Logg · HomeHub</title>
</svelte:head>

<div class="space-y-8">
  <section class="space-y-3">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-white">System & Integrationer</h1>
        <p class="mt-1 text-sm text-slate-400">
          Status för anslutna integrationer och realtidsström från händelsebussen.
        </p>
      </div>
      <button
        type="button"
        onclick={() => hubStore.refreshAll()}
        class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
      >
        Uppdatera
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">Tända lampor</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">
          {activeLights.length}
          <span class="text-sm font-normal text-slate-500">/ {lights.length}</span>
        </p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">Enheter totalt</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">{hubStore.devices.length}</p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">Scener</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">{hubStore.scenes.length}</p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">Integrationer</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">
          {connectedIntegrations}
          <span class="text-sm font-normal text-slate-500">/ {hubStore.integrations.length}</span>
        </p>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each hubStore.integrations as integration (integration.id)}
        <article class="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-white">{integration.name}</h2>
              <p class="font-mono text-xs text-slate-500">{integration.id}</p>
            </div>
            <span
              class="rounded-full border px-2.5 py-0.5 text-xs font-medium {statusStyles[integration.status]}"
            >
              {integration.status}
            </span>
          </div>

          {#if integration.message}
            <p class="mt-3 text-xs text-slate-300">{integration.message}</p>
          {/if}

          <div class="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs text-slate-500">
            <span>{integration.deviceCount} enheter</span>
            <span>{new Date(integration.lastUpdatedAt).toLocaleTimeString('sv-SE')}</span>
          </div>
        </article>
      {/each}
    </div>
  </section>

  <section class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-white">Händelsebuss (Live)</h2>
      <div class="flex flex-wrap gap-1.5">
        {#each [
          { id: 'all', label: 'Alla' },
          { id: 'device', label: 'Enheter' },
          { id: 'rule', label: 'Automationer' },
          { id: 'scene', label: 'Scener' },
          { id: 'integration', label: 'Integrationer' }
        ] as tab}
          <button
            type="button"
            onclick={() => (filter = tab.id as FilterType)}
            class="rounded-full px-3 py-1 text-xs font-medium transition-colors {filter === tab.id
              ? 'bg-white text-slate-950'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'}"
          >
            {tab.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
      {#if filteredEvents.length === 0}
        <p class="p-6 text-center text-sm text-slate-500">Inga händelser i loggen ännu.</p>
      {:else}
        <ul class="divide-y divide-slate-800/70">
          {#each filteredEvents as event (event.id)}
            <li class="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-3">
              <span class="shrink-0 font-mono text-slate-500">
                {new Date(event.timestamp).toLocaleTimeString('sv-SE')}
              </span>
              <span class="w-fit shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] {badgeColor(event.type)}">
                {event.type}
              </span>
              <span class="min-w-0 truncate text-slate-300">{formatEventSummary(event)}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </section>
</div>
