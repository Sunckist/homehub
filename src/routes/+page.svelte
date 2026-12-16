<script lang="ts">
  import DeviceCard from '$lib/components/DeviceCard.svelte';
  import { hubStore } from '$lib/client/hub-store.svelte';
  import type { Device } from '$lib/shared/types';

  let selectedRoomId = $state<string>('all');

  const lights = $derived(hubStore.devices.filter((d) => d.kind === 'light'));
  const activeLights = $derived(lights.filter((d) => Boolean(d.state.on)));
  const connectedIntegrations = $derived(
    hubStore.integrations.filter((i) => i.status === 'connected').length
  );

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

  async function setRoomLights(devices: Device[], on: boolean) {
    const powerDevices = devices.filter((d) => d.kind === 'light' && d.reachable);
    await Promise.all(
      powerDevices.map((device) => hubStore.sendCommand(device.id, { type: 'set_power', on }))
    );
  }
</script>

<svelte:head>
  <title>Dashboard · HomeHub</title>
</svelte:head>

<div class="space-y-8">
  <!-- Summary row -->
  <section class="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
  </section>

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

  <!-- Room filter tabs -->
  {#if hubStore.rooms.length > 1}
    <section class="flex flex-wrap items-center gap-2">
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
    </section>
  {/if}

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
        {@const hasLights = group.devices.some((d) => d.kind === 'light')}
        <section class="space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-semibold text-white">{group.name}</h2>
            {#if hasLights}
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  onclick={() => setRoomLights(group.devices, true)}
                  class="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-700 hover:text-white"
                >
                  Tänd rum
                </button>
                <button
                  type="button"
                  onclick={() => setRoomLights(group.devices, false)}
                  class="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-700 hover:text-white"
                >
                  Släck rum
                </button>
              </div>
            {/if}
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {#each group.devices as device (device.id)}
              <DeviceCard {device} />
            {/each}
          </div>
        </section>
      {/each}
    </div>
  {/if}
</div>
