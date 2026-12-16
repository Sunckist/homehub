<script lang="ts">
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { currentIntlLocale, t } from '$lib/client/i18n.svelte';
  import { SUPPORTED_LOCALES, type Locale } from '$lib/shared/i18n';
  import type { HubEvent, IntegrationStatus } from '$lib/shared/types';

  type FilterType = 'all' | 'device' | 'rule' | 'scene' | 'integration';
  let filter = $state<FilterType>('all');
  let savingLocale = $state(false);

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

  function statusLabel(status: IntegrationStatus): string {
    switch (status) {
      case 'connected':
        return t('system.status.connected');
      case 'starting':
        return t('system.status.starting');
      case 'degraded':
        return t('system.status.degraded');
      case 'disconnected':
        return t('system.status.disconnected');
      case 'stopped':
        return t('system.status.stopped');
    }
  }

  function formatDeviceCount(count: number): string {
    return count === 1
      ? t('system.deviceCountSingular')
      : t('system.deviceCount', { count });
  }

  const filteredEvents = $derived.by(() => {
    const reversed = [...hubStore.recentEvents].reverse();
    if (filter === 'all') return reversed;
    return reversed.filter((event) => event.type.startsWith(`${filter}.`));
  });

  async function selectLocale(locale: Locale) {
    if (locale === hubStore.locale || savingLocale) return;
    savingLocale = true;
    try {
      await hubStore.updateSettings({ locale });
    } finally {
      savingLocale = false;
    }
  }

  function formatEventSummary(event: HubEvent): string {
    switch (event.type) {
      case 'device.discovered':
        return t('system.event.deviceDiscovered', {
          name: event.device.name,
          id: event.device.id
        });
      case 'device.updated':
        return `${event.device.name}: [${event.changedAttributes.join(', ')}] → ${JSON.stringify(event.device.state)}`;
      case 'device.removed':
        return t('system.event.deviceRemoved', { id: event.deviceId });
      case 'scene.triggered':
        return t('system.event.sceneTriggered', {
          name: event.sceneName ?? event.sceneId
        });
      case 'scene.upserted':
        return t('system.event.sceneUpserted', {
          name: event.scene.name,
          id: event.scene.id
        });
      case 'scene.removed':
        return t('system.event.sceneRemoved', { id: event.sceneId });
      case 'integration.status':
        return `${event.health.name}: ${statusLabel(event.health.status)}${event.health.message ? ` — ${event.health.message}` : ''}`;
      case 'rule.triggered':
        return t('system.event.ruleTriggered', { name: event.ruleName });
      case 'rule.action_failed':
        return t('system.event.ruleActionFailed', {
          name: event.ruleName,
          error: event.error
        });
      case 'settings.updated': {
        const localeLabel =
          SUPPORTED_LOCALES.find((l) => l.code === event.settings.locale)?.label ??
          event.settings.locale;
        return t('system.event.settingsUpdated', { locale: localeLabel });
      }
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
  <title>{t('system.pageTitle')}</title>
</svelte:head>

<div class="space-y-8">
  <section class="space-y-3">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-semibold text-white">{t('system.title')}</h1>
        <p class="mt-1 text-sm text-slate-400">
          {t('system.subtitle')}
        </p>
      </div>
      <button
        type="button"
        onclick={() => hubStore.refreshAll()}
        class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
      >
        {t('common.refresh')}
      </button>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">{t('system.statsLightsOn')}</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">
          {activeLights.length}
          <span class="text-sm font-normal text-slate-500">/ {lights.length}</span>
        </p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">{t('system.statsTotalDevices')}</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">{hubStore.devices.length}</p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">{t('system.statsScenes')}</p>
        <p class="mt-1 text-2xl font-semibold text-white tabular-nums">{hubStore.scenes.length}</p>
      </div>
      <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <p class="text-xs text-slate-400">{t('system.statsIntegrations')}</p>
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
              {statusLabel(integration.status)}
            </span>
          </div>

          {#if integration.message}
            <p class="mt-3 text-xs text-slate-300">{integration.message}</p>
          {/if}

          <div class="mt-3 flex items-center justify-between border-t border-slate-800/80 pt-2.5 text-xs text-slate-500">
            <span>{formatDeviceCount(integration.deviceCount)}</span>
            <span>{new Date(integration.lastUpdatedAt).toLocaleTimeString(currentIntlLocale())}</span>
          </div>
        </article>
      {/each}
    </div>
  </section>

  <!-- Settings -->
  <section class="space-y-3">
    <h2 class="text-lg font-semibold text-white">{t('system.settingsHeading')}</h2>
    <div class="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p class="text-sm font-medium text-white">{t('system.languageLabel')}</p>
          <p class="mt-0.5 text-xs text-slate-400">{t('system.languageDescription')}</p>
        </div>

        <div
          role="radiogroup"
          aria-label={t('system.languageLabel')}
          class="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-950/70 p-1"
        >
          {#each SUPPORTED_LOCALES as option (option.code)}
            {@const selected = hubStore.locale === option.code}
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={savingLocale}
              onclick={() => selectLocale(option.code)}
              class="rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 {selected
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'}"
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </section>

  <!-- Live Event Bus -->
  <section class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-white">{t('system.eventBusHeading')}</h2>
      <div class="flex flex-wrap gap-1.5">
        {#each [
          { id: 'all', label: t('system.filterAll') },
          { id: 'device', label: t('system.filterDevices') },
          { id: 'rule', label: t('system.filterRules') },
          { id: 'scene', label: t('system.filterScenes') },
          { id: 'integration', label: t('system.filterIntegrations') }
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
        <p class="p-6 text-center text-sm text-slate-500">{t('system.noEvents')}</p>
      {:else}
        <ul class="divide-y divide-slate-800/70">
          {#each filteredEvents as event (event.id)}
            <li class="flex flex-col gap-1 px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-3">
              <span class="shrink-0 font-mono text-slate-500">
                {new Date(event.timestamp).toLocaleTimeString(currentIntlLocale())}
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
