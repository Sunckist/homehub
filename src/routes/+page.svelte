<script lang="ts">
  import CompactLightCard from '$lib/components/CompactLightCard.svelte';
  import CompactOutletCard from '$lib/components/CompactOutletCard.svelte';
  import DeviceCard from '$lib/components/DeviceCard.svelte';
  import RoomIcon from '$lib/components/RoomIcon.svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { t } from '$lib/client/i18n.svelte';
  import type { Device } from '$lib/shared/types';

  let selectedRoomId = $state<string>('all');
  let selectedSceneId = $state<string>('');

  interface RoomGroup {
    id: string;
    name: string;
    icon?: string;
    devices: Device[];
  }

  const roomGroups = $derived.by<RoomGroup[]>(() => {
    const byRoom = new Map<string, RoomGroup>();

    for (const room of hubStore.rooms) {
      byRoom.set(room.id, { id: room.id, name: room.name, icon: room.icon, devices: [] });
    }

    for (const device of hubStore.devices) {
      const key = device.roomId ?? '__unassigned__';
      const name = device.roomName ?? t('dashboard.otherDevices');
      let group = byRoom.get(key);
      if (!group) {
        group = { id: key, name, devices: [] };
        byRoom.set(key, group);
      }
      group.devices.push(device);
    }

    const groups = [...byRoom.values()].filter((g) => g.devices.length > 0);
    if (selectedRoomId === 'all') return groups;
    return groups.filter((g) => g.id === selectedRoomId);
  });

  async function handleSceneSelect(event: Event) {
    const select = event.currentTarget as HTMLSelectElement;
    const sceneId = select.value;
    if (!sceneId) return;

    const scene = hubStore.scenes.find((s) => s.id === sceneId);
    selectedSceneId = '';
    select.value = '';
    if (scene) {
      await hubStore.triggerScene(scene);
    }
  }
</script>

<svelte:head>
  <title>{t('dashboard.pageTitle')}</title>
</svelte:head>

<div class="space-y-6">
  <!-- Top toolbar: Room filter & Scene selector -->
  {#if hubStore.rooms.length > 1 || hubStore.scenes.length > 0}
    <section class="flex flex-wrap items-center gap-3">
      {#if hubStore.rooms.length > 1}
        <label class="flex-1 sm:flex-none">
          <span class="sr-only">{t('dashboard.filterRooms')}</span>
          <select
            bind:value={selectedRoomId}
            aria-label={t('dashboard.filterRooms')}
            class="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pl-3.5 text-base text-white transition-colors focus:border-amber-400 focus:outline-none sm:w-auto sm:py-2 sm:text-sm"
          >
            <option value="all">{t('dashboard.allRooms')}</option>
            {#each hubStore.rooms as room (room.id)}
              <option value={room.id}>{room.name}</option>
            {/each}
          </select>
        </label>
      {/if}

      {#if hubStore.scenes.length > 0}
        <label class="flex-1 sm:flex-none">
          <span class="sr-only">{t('dashboard.activateScene')}</span>
          <select
            value={selectedSceneId}
            onchange={handleSceneSelect}
            aria-label={t('dashboard.activateScene')}
            class="w-full rounded-xl border border-slate-700 bg-slate-900 py-2.5 pl-3.5 text-base text-white transition-colors focus:border-amber-400 focus:outline-none sm:w-auto sm:py-2 sm:text-sm"
          >
            <option value="">{t('dashboard.activateScenePlaceholder')}</option>
            {#each hubStore.scenes as scene (scene.id)}
              <option value={scene.id}>{scene.name}</option>
            {/each}
          </select>
        </label>
      {/if}
    </section>
  {/if}

  <!-- Devices grouped by room -->
  {#if roomGroups.length === 0}
    <div class="rounded-2xl border border-dashed border-slate-800 p-10 text-center">
      <p class="text-slate-300">{t('dashboard.emptyTitle')}</p>
      <p class="mt-1 text-sm text-slate-500">
        {t('dashboard.emptyHintPrefix')}<a href="/system" class="text-amber-400 underline">{t('nav.system')}</a>{t('dashboard.emptyHintSuffix')}
      </p>
    </div>
  {:else}
    <div class="space-y-8">
      {#each roomGroups as group (group.id)}
        {@const compactTiles = group.devices.filter((d) => d.kind === 'light' || d.kind === 'outlet')}
        {@const otherDevices = group.devices.filter((d) => d.kind !== 'light' && d.kind !== 'outlet')}
        <section class="space-y-3">
          <div class="flex items-center gap-2 text-slate-400">
            <h2 class="text-lg font-semibold text-white">{group.name}</h2>
            <RoomIcon icon={group.icon} class="h-5 w-5" />
          </div>

          {#if compactTiles.length > 0}
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {#each compactTiles as device (device.id)}
                {#if device.kind === 'light'}
                  <CompactLightCard {device} />
                {:else}
                  <CompactOutletCard {device} />
                {/if}
              {/each}
            </div>
          {/if}

          {#if otherDevices.length > 0}
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {#each otherDevices as device (device.id)}
                <DeviceCard {device} />
              {/each}
            </div>
          {/if}
        </section>
      {/each}
    </div>
  {/if}
</div>
