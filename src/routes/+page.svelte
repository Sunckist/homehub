<script lang="ts">
  import { onMount } from 'svelte';
  import CompactLightCard from '$lib/components/CompactLightCard.svelte';
  import DeviceCard from '$lib/components/DeviceCard.svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import type { Device } from '$lib/shared/types';

  let selectedRoomId = $state<string>('all');
  let lightCardMode = $state<'detailed' | 'compact'>('detailed');

  onMount(() => {
    const saved = localStorage.getItem('homehub:lightCardMode');
    if (saved === 'compact' || saved === 'detailed') {
      lightCardMode = saved;
    }
  });

  function setLightCardMode(mode: 'detailed' | 'compact') {
    lightCardMode = mode;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('homehub:lightCardMode', mode);
    }
  }

  interface RoomGroup {
    id: string;
    name: string;
    devices: Device[];
  }

  const roomGroups = $derived.by<RoomGroup[]>(() => {
    const byRoom = new Map<string, RoomGroup>();

    for (const room of hubStore.rooms) {
      byRoom.set(room.id, { id: room.id, name: room.name, devices: [] });
    }

    for (const device of hubStore.devices) {
      const key = device.roomId ?? '__unassigned__';
      const name = device.roomName ?? 'Övriga enheter';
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
</script>

<svelte:head>
  <title>Dashboard · HomeHub</title>
</svelte:head>

<div class="space-y-8">
  <!-- Scenes -->
  {#if hubStore.scenes.length > 0}
    <section class="space-y-3">
      <h2 class="text-sm font-semibold tracking-wider text-slate-400 uppercase">Scener</h2>
      <div class="flex flex-wrap gap-2.5">
        {#each hubStore.scenes as scene (scene.id)}
          <button
            type="button"
            onclick={() => hubStore.triggerScene(scene)}
            class="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-sm font-medium text-slate-200 transition-all hover:border-amber-400/40 hover:bg-slate-800 hover:text-white active:scale-[0.98]"
          >
            <span class="h-2 w-2 rounded-full bg-amber-400"></span>
            {scene.name}
          </button>
        {/each}
      </div>
    </section>
  {/if}

  <!-- Room filter tabs & card mode switcher -->
  <section class="flex flex-wrap items-center justify-between gap-3">
    <div class="flex flex-wrap items-center gap-2">
      {#if hubStore.rooms.length > 1}
        <button
          type="button"
          onclick={() => (selectedRoomId = 'all')}
          class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors {selectedRoomId === 'all'
            ? 'bg-white text-slate-950'
            : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'}"
        >
          Alla rum
        </button>
        {#each hubStore.rooms as room (room.id)}
          <button
            type="button"
            onclick={() => (selectedRoomId = room.id)}
            class="rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors {selectedRoomId === room.id
              ? 'bg-white text-slate-950'
              : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'}"
          >
            {room.name}
          </button>
        {/each}
      {/if}
    </div>

    <div
      class="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/70 p-1"
      role="group"
      aria-label="Kortstil för lampor"
    >
      <button
        type="button"
        onclick={() => setLightCardMode('detailed')}
        class="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors {lightCardMode === 'detailed'
          ? 'bg-slate-800 text-white'
          : 'text-slate-400 hover:text-slate-200'}"
      >
        Detaljerade
      </button>
      <button
        type="button"
        onclick={() => setLightCardMode('compact')}
        class="rounded-lg px-2.5 py-1 text-xs font-medium transition-colors {lightCardMode === 'compact'
          ? 'bg-slate-800 text-white'
          : 'text-slate-400 hover:text-slate-200'}"
      >
        Kompakta
      </button>
    </div>
  </section>

  <!-- Devices grouped by room -->
  {#if roomGroups.length === 0}
    <div class="rounded-2xl border border-dashed border-slate-800 p-10 text-center">
      <p class="text-slate-300">Inga enheter hittades ännu.</p>
      <p class="mt-1 text-sm text-slate-500">
        Kontrollera <a href="/system" class="text-amber-400 underline">System & Logg</a> för att se integrationsstatus.
      </p>
    </div>
  {:else}
    <div class="space-y-8">
      {#each roomGroups as group (group.id)}
        {@const allRoomLights = group.devices.filter((d) => d.kind === 'light')}
        {@const otherDevices = group.devices.filter((d) => d.kind !== 'light')}
        <section class="space-y-3">
          <h2 class="text-lg font-semibold text-white">{group.name}</h2>

          {#if allRoomLights.length > 0}
            <div
              class="grid gap-3 {lightCardMode === 'compact'
                ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5'
                : 'grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'}"
            >
              {#each allRoomLights as device (device.id)}
                {#if lightCardMode === 'compact'}
                  <CompactLightCard {device} />
                {:else}
                  <DeviceCard {device} />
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
