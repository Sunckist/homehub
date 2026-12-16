<script lang="ts">
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { currentLocale, t } from '$lib/client/i18n.svelte';
  import { formatActionHuman } from '$lib/shared/rule-presets';
  import type { CustomScene, CustomSceneInput, SceneAction } from '$lib/shared/scenes';
  import type { Device } from '$lib/shared/types';

  let { data } = $props();

  let customScenes = $state<CustomScene[]>([]);
  let showEditor = $state(false);
  let editingId = $state<string | null>(null);
  let saving = $state(false);

  $effect(() => {
    customScenes = data.initialCustomScenes;
  });

  // Editor state
  let name = $state('');
  let description = $state('');

  type SceneActionDraft =
    | { type: 'device_light'; deviceId: string; on: boolean; brightness: number; colorTemp?: number }
    | { type: 'device_power'; deviceId: string; on: boolean }
    | { type: 'room_power'; roomId: string; on: boolean };

  let actions = $state<SceneActionDraft[]>([]);

  const controlClass =
    'rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white transition-colors focus:border-amber-400 focus:outline-none';

  const lights = $derived(hubStore.devices.filter((d) => d.kind === 'light'));
  const powerDevices = $derived(hubStore.devices.filter((d) => d.capabilities.includes('power')));
  const externalScenes = $derived(hubStore.scenes.filter((s) => !s.editable));

  function lookupDevice(id: string): Device | undefined {
    return hubStore.devices.find((d) => d.id === id);
  }

  function lookupRoom(id: string) {
    return hubStore.rooms.find((r) => r.id === id);
  }

  function lookupScene(id: string) {
    return hubStore.scenes.find((s) => s.id === id);
  }

  function describeAction(a: SceneAction): string {
    return formatActionHuman(
      a,
      {
        device: lookupDevice,
        room: lookupRoom,
        scene: lookupScene
      },
      currentLocale()
    );
  }

  function openNewScene() {
    editingId = null;
    name = '';
    description = '';
    actions = lights[0]
      ? [
          {
            type: 'device_light',
            deviceId: lights[0].id,
            on: true,
            brightness: 40,
            ...(lights[0].capabilities.includes('color_temp') ? { colorTemp: 2700 } : {})
          }
        ]
      : [];
    showEditor = true;
  }

  function openSnapshotScene() {
    editingId = null;
    name = '';
    description = t('scenes.snapshotDescription');
    actions = powerDevices.map<SceneActionDraft>((device) => {
      if (device.kind === 'light') {
        return {
          type: 'device_light',
          deviceId: device.id,
          on: Boolean(device.state.on),
          brightness: device.state.brightness ?? 100,
          ...(device.capabilities.includes('color_temp') && device.state.colorTemp !== undefined
            ? { colorTemp: device.state.colorTemp }
            : {})
        };
      }
      return {
        type: 'device_power',
        deviceId: device.id,
        on: Boolean(device.state.on)
      };
    });
    showEditor = true;
  }

  function openEditScene(scene: CustomScene) {
    editingId = scene.id;
    name = scene.name;
    description = scene.description ?? '';
    actions = scene.actions.map<SceneActionDraft>((a) => {
      if (a.type === 'room_command') {
        const on =
          a.command.type === 'set_power'
            ? a.command.on
            : a.command.type === 'set_light'
              ? (a.command.on ?? true)
              : false;
        return { type: 'room_power', roomId: a.roomId, on };
      }
      if (a.command.type === 'set_light') {
        return {
          type: 'device_light',
          deviceId: a.deviceId,
          on: a.command.on ?? true,
          brightness: a.command.brightness ?? 50,
          ...(a.command.colorTemp !== undefined ? { colorTemp: a.command.colorTemp } : {})
        };
      }
      return {
        type: 'device_power',
        deviceId: a.deviceId,
        on: a.command.type === 'set_power' ? a.command.on : true
      };
    });
    showEditor = true;
  }

  function addAction(kind: SceneActionDraft['type']) {
    if (kind === 'device_light' && lights[0]) {
      actions = [
        ...actions,
        {
          type: 'device_light',
          deviceId: lights[0].id,
          on: true,
          brightness: 40,
          ...(lights[0].capabilities.includes('color_temp') ? { colorTemp: 2700 } : {})
        }
      ];
    } else if (kind === 'device_power' && powerDevices[0]) {
      actions = [...actions, { type: 'device_power', deviceId: powerDevices[0].id, on: false }];
    } else if (kind === 'room_power' && hubStore.rooms[0]) {
      actions = [...actions, { type: 'room_power', roomId: hubStore.rooms[0].id, on: false }];
    }
  }

  function removeAction(idx: number) {
    actions = actions.filter((_, i) => i !== idx);
  }

  function buildPayload(): CustomSceneInput {
    const builtActions: SceneAction[] = actions.map((a) => {
      if (a.type === 'room_power') {
        return { type: 'room_command', roomId: a.roomId, command: { type: 'set_power', on: a.on } };
      }
      if (a.type === 'device_light') {
        return {
          type: 'device_command',
          deviceId: a.deviceId,
          command: {
            type: 'set_light',
            on: a.on,
            ...(a.on ? { brightness: Number(a.brightness) } : {}),
            ...(a.on && a.colorTemp !== undefined && !Number.isNaN(Number(a.colorTemp))
              ? { colorTemp: Number(a.colorTemp) }
              : {})
          }
        };
      }
      return {
        type: 'device_command',
        deviceId: a.deviceId,
        command: { type: 'set_power', on: a.on }
      };
    });

    return {
      name: name.trim(),
      description: description.trim() || undefined,
      actions: builtActions
    };
  }

  async function saveScene(event: Event) {
    event.preventDefault();
    if (!name.trim() || actions.length === 0) {
      hubStore.showToast(t('scenes.validationMissing'), 'error');
      return;
    }

    saving = true;
    const payload = buildPayload();
    const url = editingId ? `/api/scenes/${encodeURIComponent(editingId)}` : '/api/scenes';
    const method = editingId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) {
        hubStore.showToast(json.error ?? t('scenes.saveFailed'), 'error');
        return;
      }

      if (editingId) {
        customScenes = customScenes.map((s) => (s.id === editingId ? json.customScene : s));
        hubStore.showToast(t('scenes.updatedToast', { name: json.customScene.name }));
      } else {
        customScenes = [...customScenes, json.customScene].sort((a, b) =>
          a.name.localeCompare(b.name, currentLocale())
        );
        hubStore.showToast(t('scenes.createdToast', { name: json.customScene.name }));
      }
      showEditor = false;
    } finally {
      saving = false;
    }
  }

  async function triggerCustomScene(scene: CustomScene) {
    await hubStore.triggerScene({
      id: `hub:${scene.id}`,
      integrationId: 'hub',
      externalId: scene.id,
      name: scene.name,
      editable: true
    });
  }

  async function deleteScene(scene: CustomScene) {
    const res = await fetch(`/api/scenes/${encodeURIComponent(scene.id)}`, { method: 'DELETE' });
    if (res.ok) {
      customScenes = customScenes.filter((s) => s.id !== scene.id);
      hubStore.showToast(t('scenes.deletedToast', { name: scene.name }));
    } else {
      hubStore.showToast(t('scenes.deleteFailed'), 'error');
    }
  }
</script>

<svelte:head>
  <title>{t('scenes.pageTitle')}</title>
</svelte:head>

<div class="space-y-8">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-2xl font-semibold text-white">{t('scenes.title')}</h1>
      <p class="mt-1 text-sm text-slate-400">
        {t('scenes.subtitle')}
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if powerDevices.length > 0}
        <button
          type="button"
          onclick={openSnapshotScene}
          class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
        >
          {t('scenes.saveSnapshot')}
        </button>
      {/if}
      <button
        type="button"
        onclick={openNewScene}
        class="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm hover:bg-amber-300"
      >
        {t('scenes.newScene')}
      </button>
    </div>
  </div>

  {#if showEditor}
    <form
      onsubmit={saveScene}
      class="space-y-6 rounded-2xl border border-slate-700 bg-slate-900/90 p-5 shadow-xl"
    >
      <h2 class="text-lg font-semibold text-white">
        {editingId ? t('scenes.editTitle') : t('scenes.createTitle')}
      </h2>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="text-xs font-medium text-slate-300">{t('common.name')}</span>
          <input
            type="text"
            required
            bind:value={name}
            placeholder={t('scenes.namePlaceholder')}
            class="mt-1 w-full {controlClass}"
          />
        </label>
        <label class="block">
          <span class="text-xs font-medium text-slate-300">{t('common.descriptionOptional')}</span>
          <input
            type="text"
            bind:value={description}
            placeholder={t('scenes.descriptionPlaceholder')}
            class="mt-1 w-full {controlClass}"
          />
        </label>
      </div>

      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wider text-amber-400 uppercase">
            {t('scenes.actionsHeading')}
          </h3>
          <div class="flex flex-wrap gap-2">
            {#if lights.length > 0}
              <button
                type="button"
                onclick={() => addAction('device_light')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('scenes.addLight')}
              </button>
            {/if}
            {#if powerDevices.length > 0}
              <button
                type="button"
                onclick={() => addAction('device_power')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('scenes.addPower')}
              </button>
            {/if}
            {#if hubStore.rooms.length > 0}
              <button
                type="button"
                onclick={() => addAction('room_power')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('scenes.addRoom')}
              </button>
            {/if}
          </div>
        </div>

        {#if actions.length === 0}
          <p class="text-xs text-slate-500">{t('scenes.noActions')}</p>
        {:else}
          <div class="space-y-2">
            {#each actions as action, idx}
              <div class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                {#if action.type === 'device_light'}
                  {@const selectedLight = lookupDevice(action.deviceId)}
                  <select bind:value={action.deviceId} class={controlClass}>
                    {#each lights as light}
                      <option value={light.id}>{light.name}</option>
                    {/each}
                  </select>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={action.on}
                    onclick={() => (action.on = !action.on)}
                    class="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors {action.on
                      ? 'border-amber-400/40 bg-amber-400/15 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-400'}"
                  >
                    <span
                      class="inline-block h-2 w-2 rounded-full {action.on
                        ? 'bg-amber-400'
                        : 'bg-slate-600'}"
                    ></span>
                    {action.on ? t('common.turnLightOn') : t('common.turnLightOff')}
                  </button>

                  {#if action.on}
                    <label class="flex items-center gap-2 text-sm text-slate-400">
                      <span>{t('common.brightnessLabel')}</span>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        bind:value={action.brightness}
                        class="w-20 {controlClass}"
                      />
                      <span>%</span>
                    </label>
                    {#if selectedLight?.capabilities.includes('color_temp')}
                      <label class="flex items-center gap-2 text-sm text-slate-400">
                        <span>{t('common.colorTempLabel')}</span>
                        <input
                          type="number"
                          min={selectedLight.state.colorTempMin ?? 2200}
                          max={selectedLight.state.colorTempMax ?? 4000}
                          step="50"
                          bind:value={action.colorTemp}
                          placeholder="2700"
                          class="w-24 {controlClass}"
                        />
                        <span>K</span>
                      </label>
                    {/if}
                  {/if}
                {:else if action.type === 'device_power'}
                  <select bind:value={action.deviceId} class={controlClass}>
                    {#each powerDevices as dev}
                      <option value={dev.id}>{dev.name}</option>
                    {/each}
                  </select>
                  <select bind:value={action.on} class={controlClass}>
                    <option value={true}>{t('common.powerOn')}</option>
                    <option value={false}>{t('common.powerOff')}</option>
                  </select>
                {:else if action.type === 'room_power'}
                  <span class="text-sm text-slate-400">{t('common.roomLabel')}</span>
                  <select bind:value={action.roomId} class={controlClass}>
                    {#each hubStore.rooms as room}
                      <option value={room.id}>{room.name}</option>
                    {/each}
                  </select>
                  <select bind:value={action.on} class={controlClass}>
                    <option value={true}>{t('common.turnAllOn')}</option>
                    <option value={false}>{t('common.turnAllOff')}</option>
                  </select>
                {/if}

                <button
                  type="button"
                  onclick={() => removeAction(idx)}
                  class="ml-auto text-xs text-rose-400 hover:text-rose-300"
                >
                  {t('common.remove')}
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <div class="flex items-center justify-end gap-3">
        <button
          type="button"
          onclick={() => (showEditor = false)}
          class="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving}
          class="rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
        >
          {saving ? t('common.saving') : editingId ? t('common.saveChanges') : t('scenes.createButton')}
        </button>
      </div>
    </form>
  {/if}

  <!-- HomeHub Custom Scenes -->
  <section class="space-y-3">
    <h2 class="text-sm font-semibold tracking-wider text-slate-400 uppercase">{t('scenes.customHeading')}</h2>

    {#if customScenes.length === 0}
      <div class="rounded-2xl border border-dashed border-slate-800 p-8 text-center">
        <p class="text-slate-300">{t('scenes.emptyCustomTitle')}</p>
        <p class="mt-1 text-sm text-slate-500">
          {t('scenes.emptyCustomHintPrefix')}<strong>{t('scenes.newScene')}</strong>{t('scenes.emptyCustomHintOr')}<strong>{t('scenes.saveSnapshot')}</strong>{t('scenes.emptyCustomHintSuffix')}
        </p>
      </div>
    {:else}
      <div class="space-y-3">
        {#each customScenes as scene (scene.id)}
          <article class="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div class="flex items-center gap-2.5">
                  <h3 class="text-base font-semibold text-white">{scene.name}</h3>
                  <span class="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                    HomeHub
                  </span>
                </div>
                {#if scene.description}
                  <p class="mt-0.5 text-xs text-slate-400">{scene.description}</p>
                {/if}
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onclick={() => triggerCustomScene(scene)}
                  class="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
                >
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
                  </svg>
                  <span>{t('common.activate')}</span>
                </button>
                <button
                  type="button"
                  onclick={() => openEditScene(scene)}
                  class="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
                >
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l2.651 2.651M6 18l1.2-4.2L16.862 4.487a1.875 1.875 0 0 1 2.651 2.651L9.85 16.8 6 18z" />
                  </svg>
                  <span>{t('common.edit')}</span>
                </button>
                <button
                  type="button"
                  onclick={() => deleteScene(scene)}
                  class="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
                >
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16m-10 4v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
                  </svg>
                  <span>{t('common.delete')}</span>
                </button>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-3">
              {#each scene.actions as action}
                <span class="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-300">
                  {describeAction(action)}
                </span>
              {/each}
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </section>

  <!-- External integration scenes (Dirigera / Mock) -->
  {#if externalScenes.length > 0}
    <section class="space-y-3">
      <h2 class="text-sm font-semibold tracking-wider text-slate-400 uppercase">
        {t('scenes.integrationHeading')}
      </h2>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each externalScenes as scene (scene.id)}
          <article class="flex items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
            <div class="min-w-0">
              <h3 class="truncate text-sm font-semibold text-white">{scene.name}</h3>
              <p class="mt-0.5 font-mono text-[11px] text-slate-500">{scene.integrationId}</p>
            </div>
            <button
              type="button"
              onclick={() => hubStore.triggerScene(scene)}
              class="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
            >
              <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
              </svg>
              <span>{t('common.activate')}</span>
            </button>
          </article>
        {/each}
      </div>
    </section>
  {/if}
</div>
