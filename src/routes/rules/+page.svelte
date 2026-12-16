<script lang="ts">
  import { hubStore } from '$lib/client/hub-store.svelte';
  import type {
    ComparisonOperator,
    PrimitiveValue,
    Rule,
    RuleAction,
    RuleCondition,
    RuleInput
  } from '$lib/shared/rules';
  import type { Device } from '$lib/shared/types';

  let { data } = $props();

  let rules = $state<Rule[]>([]);
  let showEditor = $state(false);
  let editingId = $state<string | null>(null);
  let saving = $state(false);

  $effect(() => {
    rules = data.initialRules;
  });

  // Editor state
  let name = $state('');
  let description = $state('');
  let enabled = $state(true);
  let cooldownMs = $state(2000);
  let triggerDeviceId = $state('');
  let triggerAttribute = $state('playbackState');
  let triggerTo = $state('playing');

  type SimpleConditionDraft =
    | { type: 'time_window'; after: string; before: string }
    | {
        type: 'device_state';
        deviceId: string;
        attribute: string;
        operator: ComparisonOperator;
        value: string;
      };

  type SimpleActionDraft =
    | { type: 'device_light'; deviceId: string; on: boolean; brightness: number }
    | { type: 'device_power'; deviceId: string; on: boolean }
    | { type: 'room_power'; roomId: string; on: boolean }
    | { type: 'scene_trigger'; sceneId: string };

  let conditions = $state<SimpleConditionDraft[]>([]);
  let actions = $state<SimpleActionDraft[]>([]);

  const mockTv = $derived(hubStore.devices.find((d) => d.kind === 'media_player'));
  const firstLight = $derived(hubStore.devices.find((d) => d.kind === 'light'));

  function deviceName(id: string): string {
    return hubStore.devices.find((d) => d.id === id)?.name ?? id;
  }

  function roomName(id: string): string {
    return hubStore.rooms.find((r) => r.id === id)?.name ?? id;
  }

  function sceneName(id: string): string {
    return hubStore.scenes.find((s) => s.id === id)?.name ?? id;
  }

  function parsePrimitive(raw: string): PrimitiveValue {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    const asNumber = Number(raw);
    if (raw.trim() !== '' && !Number.isNaN(asNumber)) return asNumber;
    return raw;
  }

  function defaultAttributesFor(device?: Device): { attr: string; value: string } {
    if (!device) return { attr: 'on', value: 'true' };
    if (device.kind === 'media_player') return { attr: 'playbackState', value: 'playing' };
    return { attr: 'on', value: 'true' };
  }

  function openNewRule() {
    editingId = null;
    name = '';
    description = '';
    enabled = true;
    cooldownMs = 2000;

    const defaultTriggerDev = mockTv ?? hubStore.devices[0];
    triggerDeviceId = defaultTriggerDev?.id ?? '';
    const defaults = defaultAttributesFor(defaultTriggerDev);
    triggerAttribute = defaults.attr;
    triggerTo = defaults.value;

    conditions = [];
    if (firstLight) {
      actions = [{ type: 'device_light', deviceId: firstLight.id, on: true, brightness: 20 }];
    } else if (hubStore.scenes[0]) {
      actions = [{ type: 'scene_trigger', sceneId: hubStore.scenes[0].id }];
    } else {
      actions = [];
    }

    showEditor = true;
  }

  function openEditRule(rule: Rule) {
    editingId = rule.id;
    name = rule.name;
    description = rule.description ?? '';
    enabled = rule.enabled;
    cooldownMs = rule.cooldownMs;
    triggerDeviceId = rule.trigger.deviceId;
    triggerAttribute = rule.trigger.attribute;
    triggerTo = rule.trigger.to !== undefined ? String(rule.trigger.to) : '';

    conditions = rule.conditions.flatMap<SimpleConditionDraft>((c) => {
      if (c.type === 'time_window') {
        return [{ type: 'time_window', after: c.after, before: c.before }];
      }
      if (c.type === 'device_state') {
        return [
          {
            type: 'device_state',
            deviceId: c.deviceId,
            attribute: c.attribute,
            operator: c.operator,
            value: String(c.value)
          }
        ];
      }
      return [];
    });

    actions = rule.actions.map<SimpleActionDraft>((a) => {
      if (a.type === 'scene_trigger') {
        return { type: 'scene_trigger', sceneId: a.sceneId };
      }
      if (a.type === 'room_command') {
        const on = a.command.type === 'set_power' ? a.command.on : (a.command.type === 'set_light' ? (a.command.on ?? true) : false);
        return { type: 'room_power', roomId: a.roomId, on };
      }
      if (a.command.type === 'set_light') {
        return {
          type: 'device_light',
          deviceId: a.deviceId,
          on: a.command.on ?? true,
          brightness: a.command.brightness ?? 20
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

  function handleTriggerDeviceChange() {
    const dev = hubStore.devices.find((d) => d.id === triggerDeviceId);
    const defaults = defaultAttributesFor(dev);
    triggerAttribute = defaults.attr;
    triggerTo = defaults.value;
  }

  function addTimeCondition() {
    conditions = [...conditions, { type: 'time_window', after: '18:00', before: '01:00' }];
  }

  function addDeviceCondition() {
    const dev = firstLight ?? hubStore.devices[0];
    if (!dev) return;
    conditions = [
      ...conditions,
      { type: 'device_state', deviceId: dev.id, attribute: 'on', operator: 'eq', value: 'true' }
    ];
  }

  function removeCondition(idx: number) {
    conditions = conditions.filter((_, i) => i !== idx);
  }

  function addAction(kind: SimpleActionDraft['type']) {
    if (kind === 'device_light' && firstLight) {
      actions = [...actions, { type: 'device_light', deviceId: firstLight.id, on: true, brightness: 20 }];
    } else if (kind === 'device_power' && hubStore.devices[0]) {
      actions = [...actions, { type: 'device_power', deviceId: hubStore.devices[0].id, on: false }];
    } else if (kind === 'scene_trigger' && hubStore.scenes[0]) {
      actions = [...actions, { type: 'scene_trigger', sceneId: hubStore.scenes[0].id }];
    } else if (kind === 'room_power' && hubStore.rooms[0]) {
      actions = [...actions, { type: 'room_power', roomId: hubStore.rooms[0].id, on: false }];
    }
  }

  function removeAction(idx: number) {
    actions = actions.filter((_, i) => i !== idx);
  }

  function buildPayload(): RuleInput {
    const builtConditions: RuleCondition[] = conditions.map((c) => {
      if (c.type === 'time_window') {
        return { type: 'time_window', after: c.after, before: c.before };
      }
      return {
        type: 'device_state',
        deviceId: c.deviceId,
        attribute: c.attribute,
        operator: c.operator,
        value: parsePrimitive(c.value)
      };
    });

    const builtActions: RuleAction[] = actions.map((a) => {
      if (a.type === 'scene_trigger') {
        return { type: 'scene_trigger', sceneId: a.sceneId };
      }
      if (a.type === 'room_power') {
        return { type: 'room_command', roomId: a.roomId, command: { type: 'set_power', on: a.on } };
      }
      if (a.type === 'device_light') {
        return {
          type: 'device_command',
          deviceId: a.deviceId,
          command: { type: 'set_light', on: a.on, brightness: Number(a.brightness) }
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
      enabled,
      cooldownMs: Number(cooldownMs) || 0,
      trigger: {
        type: 'device_state_changed',
        deviceId: triggerDeviceId,
        attribute: triggerAttribute,
        ...(triggerTo.trim() !== '' ? { to: parsePrimitive(triggerTo) } : {})
      },
      conditions: builtConditions,
      actions: builtActions
    };
  }

  async function saveRule(event: Event) {
    event.preventDefault();
    if (!name.trim() || !triggerDeviceId || actions.length === 0) {
      hubStore.showToast('Fyll i namn, trigger och minst en åtgärd', 'error');
      return;
    }

    saving = true;
    const payload = buildPayload();
    const url = editingId ? `/api/rules/${encodeURIComponent(editingId)}` : '/api/rules';
    const method = editingId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) {
        hubStore.showToast(json.error ?? 'Kunde inte spara regeln', 'error');
        return;
      }

      if (editingId) {
        rules = rules.map((r) => (r.id === editingId ? json.rule : r));
        hubStore.showToast(`Uppdaterade regeln "${json.rule.name}"`);
      } else {
        rules = [...rules, json.rule];
        hubStore.showToast(`Skapade regeln "${json.rule.name}"`);
      }
      showEditor = false;
    } finally {
      saving = false;
    }
  }

  async function createExampleMovieRule() {
    if (!mockTv || !firstLight) return;
    const payload: RuleInput = {
      name: 'Bioläge när Google TV spelar',
      description: 'Dimmar belysningen när uppspelning startar och lampan är tänd',
      enabled: true,
      cooldownMs: 2000,
      trigger: {
        type: 'device_state_changed',
        deviceId: mockTv.id,
        attribute: 'playbackState',
        to: 'playing'
      },
      conditions: [
        { type: 'device_state', deviceId: firstLight.id, attribute: 'on', operator: 'eq', value: true }
      ],
      actions: [
        {
          type: 'device_command',
          deviceId: firstLight.id,
          command: { type: 'set_light', on: true, brightness: 15 }
        }
      ]
    };

    const res = await fetch('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    if (res.ok) {
      rules = [...rules, json.rule];
      hubStore.showToast('Skapade exempelregeln "Bioläge när Google TV spelar"');
    } else {
      hubStore.showToast(json.error ?? 'Kunde inte skapa exempelregel', 'error');
    }
  }

  async function toggleRuleEnabled(rule: Rule) {
    const res = await fetch(`/api/rules/${encodeURIComponent(rule.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...rule, enabled: !rule.enabled })
    });
    if (res.ok) {
      const json = await res.json();
      rules = rules.map((r) => (r.id === rule.id ? json.rule : r));
    }
  }

  async function testRule(rule: Rule) {
    const res = await fetch(`/api/rules/${encodeURIComponent(rule.id)}/test`, { method: 'POST' });
    if (res.ok) {
      hubStore.showToast(`Körde regeln "${rule.name}"`);
      const listRes = await fetch('/api/rules');
      if (listRes.ok) {
        rules = (await listRes.json()).rules;
      }
    } else {
      hubStore.showToast('Kunde inte testköra regeln', 'error');
    }
  }

  async function deleteRule(rule: Rule) {
    const res = await fetch(`/api/rules/${encodeURIComponent(rule.id)}`, { method: 'DELETE' });
    if (res.ok) {
      rules = rules.filter((r) => r.id !== rule.id);
      hubStore.showToast(`Tog bort "${rule.name}"`);
    }
  }

  function describeCondition(c: RuleCondition): string {
    switch (c.type) {
      case 'time_window':
        return `Klockan är mellan ${c.after} och ${c.before}`;
      case 'device_state':
        return `${deviceName(c.deviceId)}.${c.attribute} ${c.operator} ${String(c.value)}`;
      case 'all':
        return `(${c.conditions.map(describeCondition).join(' OCH ')})`;
      case 'any':
        return `(${c.conditions.map(describeCondition).join(' ELLER ')})`;
      case 'not':
        return `INTE (${describeCondition(c.condition)})`;
    }
  }

  function describeAction(a: RuleAction): string {
    switch (a.type) {
      case 'scene_trigger':
        return `Aktivera scenen "${sceneName(a.sceneId)}"`;
      case 'room_command':
        return `Rum ${roomName(a.roomId)} → ${a.command.type === 'set_power' ? (a.command.on ? 'Tänd' : 'Släck') : a.command.type}`;
      case 'device_command': {
        const target = deviceName(a.deviceId);
        if (a.command.type === 'set_light') {
          const parts = [];
          if (a.command.on !== undefined) parts.push(a.command.on ? 'Tänd' : 'Släck');
          if (a.command.brightness !== undefined) parts.push(`${a.command.brightness}%`);
          if (a.command.colorTemp !== undefined) parts.push(`${a.command.colorTemp}K`);
          return `${target} → ${parts.join(', ')}`;
        }
        if (a.command.type === 'set_power') {
          return `${target} → ${a.command.on ? 'På' : 'Av'}`;
        }
        return `${target} → ${a.command.state}`;
      }
    }
  }
</script>

<svelte:head>
  <title>Regler · HomeHub</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-2xl font-semibold text-white">Regelmotor</h1>
      <p class="mt-1 text-sm text-slate-400">
        Koppla ihop händelser och villkor (Om X och Y, gör Z) mellan dina integrationer.
      </p>
    </div>

    <div class="flex items-center gap-2">
      {#if mockTv && firstLight}
        <button
          type="button"
          onclick={createExampleMovieRule}
          class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
        >
          + Exempelregel (Google TV)
        </button>
      {/if}
      <button
        type="button"
        onclick={openNewRule}
        class="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm hover:bg-amber-300"
      >
        + Ny regel
      </button>
    </div>
  </div>

  {#if showEditor}
    <form
      onsubmit={saveRule}
      class="space-y-6 rounded-2xl border border-slate-700 bg-slate-900/90 p-5 shadow-xl"
    >
      <div class="flex items-center justify-between">
        <h2 class="text-lg font-semibold text-white">
          {editingId ? 'Redigera regel' : 'Skapa ny regel'}
        </h2>
        <button
          type="button"
          onclick={() => (showEditor = false)}
          class="text-sm text-slate-400 hover:text-white"
        >
          Avbryt
        </button>
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block sm:col-span-2">
          <span class="text-xs font-medium text-slate-300">Regelnamn</span>
          <input
            type="text"
            required
            bind:value={name}
            placeholder="t.ex. Bioläge i vardagsrummet"
            class="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
        </label>
        <label class="block">
          <span class="text-xs font-medium text-slate-300">Cooldown (ms)</span>
          <input
            type="number"
            min="0"
            step="500"
            bind:value={cooldownMs}
            class="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
          />
        </label>
      </div>

      <!-- TRIGGER -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <h3 class="text-xs font-semibold tracking-wider text-amber-400 uppercase">När (Trigger)</h3>
        <div class="grid gap-3 sm:grid-cols-3">
          <label class="block">
            <span class="text-xs text-slate-400">Enhet</span>
            <select
              bind:value={triggerDeviceId}
              onchange={handleTriggerDeviceChange}
              class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-white"
            >
              {#each hubStore.devices as device}
                <option value={device.id}>{device.name} ({device.roomName ?? device.integrationId})</option>
              {/each}
            </select>
          </label>
          <label class="block">
            <span class="text-xs text-slate-400">Attribut</span>
            <input
              type="text"
              bind:value={triggerAttribute}
              placeholder="playbackState / on / brightness"
              class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-white"
            />
          </label>
          <label class="block">
            <span class="text-xs text-slate-400">Ändras till (valfritt)</span>
            <input
              type="text"
              bind:value={triggerTo}
              placeholder="playing / paused / true / false"
              class="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-white"
            />
          </label>
        </div>
      </div>

      <!-- CONDITIONS -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wider text-sky-400 uppercase">
            Om (Villkor — alla måste vara sanna)
          </h3>
          <div class="flex gap-2">
            <button
              type="button"
              onclick={addTimeCondition}
              class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              + Tidsfönster
            </button>
            <button
              type="button"
              onclick={addDeviceCondition}
              class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              + Enhetstillstånd
            </button>
          </div>
        </div>

        {#if conditions.length === 0}
          <p class="text-xs text-slate-500">Inga extra villkor (körs alltid när triggern slår in).</p>
        {:else}
          <div class="space-y-2">
            {#each conditions as cond, idx}
              <div class="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
                {#if cond.type === 'time_window'}
                  <span class="text-xs text-slate-400">Tid mellan</span>
                  <input
                    type="time"
                    bind:value={cond.after}
                    class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                  <span class="text-xs text-slate-400">och</span>
                  <input
                    type="time"
                    bind:value={cond.before}
                    class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                {:else}
                  <select
                    bind:value={cond.deviceId}
                    class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  >
                    {#each hubStore.devices as device}
                      <option value={device.id}>{device.name}</option>
                    {/each}
                  </select>
                  <input
                    type="text"
                    bind:value={cond.attribute}
                    class="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                  <select
                    bind:value={cond.operator}
                    class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  >
                    <option value="eq">=</option>
                    <option value="neq">!=</option>
                    <option value="gt">&gt;</option>
                    <option value="gte">&gt;=</option>
                    <option value="lt">&lt;</option>
                    <option value="lte">&lt;=</option>
                  </select>
                  <input
                    type="text"
                    bind:value={cond.value}
                    class="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />
                {/if}
                <button
                  type="button"
                  onclick={() => removeCondition(idx)}
                  class="ml-auto text-xs text-rose-400 hover:text-rose-300"
                >
                  Ta bort
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- ACTIONS -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wider text-emerald-400 uppercase">Gör (Åtgärder)</h3>
          <div class="flex flex-wrap gap-2">
            {#if firstLight}
              <button
                type="button"
                onclick={() => addAction('device_light')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                + Styr lampa
              </button>
            {/if}
            {#if hubStore.devices.length > 0}
              <button
                type="button"
                onclick={() => addAction('device_power')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                + På/Av enhet
              </button>
            {/if}
            {#if hubStore.scenes.length > 0}
              <button
                type="button"
                onclick={() => addAction('scene_trigger')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                + Aktivera scen
              </button>
            {/if}
            {#if hubStore.rooms.length > 0}
              <button
                type="button"
                onclick={() => addAction('room_power')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                + Styr rum
              </button>
            {/if}
          </div>
        </div>

        <div class="space-y-2">
          {#each actions as action, idx}
            <div class="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
              {#if action.type === 'device_light'}
                <select
                  bind:value={action.deviceId}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  {#each hubStore.devices.filter((d) => d.kind === 'light') as light}
                    <option value={light.id}>{light.name}</option>
                  {/each}
                </select>
                <label class="flex items-center gap-1 text-xs text-slate-300">
                  <input type="checkbox" bind:checked={action.on} />
                  Tänd
                </label>
                <label class="flex items-center gap-1 text-xs text-slate-300">
                  Ljusstyrka:
                  <input
                    type="number"
                    min="0"
                    max="100"
                    bind:value={action.brightness}
                    class="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                  />%
                </label>
              {:else if action.type === 'device_power'}
                <select
                  bind:value={action.deviceId}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  {#each hubStore.devices.filter((d) => d.capabilities.includes('power')) as dev}
                    <option value={dev.id}>{dev.name}</option>
                  {/each}
                </select>
                <select
                  bind:value={action.on}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  <option value={true}>Slå på</option>
                  <option value={false}>Slå av</option>
                </select>
              {:else if action.type === 'scene_trigger'}
                <span class="text-xs text-slate-400">Aktivera scen:</span>
                <select
                  bind:value={action.sceneId}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  {#each hubStore.scenes as scene}
                    <option value={scene.id}>{scene.name}</option>
                  {/each}
                </select>
              {:else if action.type === 'room_power'}
                <span class="text-xs text-slate-400">Rum:</span>
                <select
                  bind:value={action.roomId}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  {#each hubStore.rooms as room}
                    <option value={room.id}>{room.name}</option>
                  {/each}
                </select>
                <select
                  bind:value={action.on}
                  class="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                >
                  <option value={true}>Tänd alla</option>
                  <option value={false}>Släck alla</option>
                </select>
              {/if}

              <button
                type="button"
                onclick={() => removeAction(idx)}
                class="ml-auto text-xs text-rose-400 hover:text-rose-300"
              >
                Ta bort
              </button>
            </div>
          {/each}
        </div>
      </div>

      <div class="flex items-center justify-end gap-3">
        <button
          type="button"
          onclick={() => (showEditor = false)}
          class="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          Avbryt
        </button>
        <button
          type="submit"
          disabled={saving}
          class="rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
        >
          {saving ? 'Sparar...' : editingId ? 'Spara ändringar' : 'Skapa regel'}
        </button>
      </div>
    </form>
  {/if}

  {#if rules.length === 0}
    <div class="rounded-2xl border border-dashed border-slate-800 p-10 text-center">
      <p class="text-slate-300">Inga regler skapade ännu.</p>
      <p class="mt-1 text-sm text-slate-500">
        Skapa din första automatisering eller testa med exempelregeln för Google TV.
      </p>
    </div>
  {:else}
    <div class="space-y-3">
      {#each rules as rule (rule.id)}
        <article class="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-semibold text-white">{rule.name}</h2>
                <span
                  class="rounded-full px-2 py-0.5 text-[11px] font-medium {rule.enabled
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'}"
                >
                  {rule.enabled ? 'Aktiv' : 'Pausad'}
                </span>
              </div>
              {#if rule.description}
                <p class="mt-0.5 text-xs text-slate-400">{rule.description}</p>
              {/if}
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onclick={() => toggleRuleEnabled(rule)}
                class="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                {rule.enabled ? 'Pausa' : 'Aktivera'}
              </button>
              <button
                type="button"
                onclick={() => testRule(rule)}
                class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-500/20"
              >
                Testkör
              </button>
              <button
                type="button"
                onclick={() => openEditRule(rule)}
                class="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
              >
                Redigera
              </button>
              <button
                type="button"
                onclick={() => deleteRule(rule)}
                class="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/20"
              >
                Ta bort
              </button>
            </div>
          </div>

          <dl class="mt-4 grid gap-2 border-t border-slate-800/80 pt-3 text-xs sm:grid-cols-3">
            <div>
              <dt class="font-semibold text-amber-400">NÄR</dt>
              <dd class="mt-0.5 text-slate-300">
                {deviceName(rule.trigger.deviceId)}.{rule.trigger.attribute}
                {#if rule.trigger.to !== undefined}
                  → <span class="font-mono text-white">{String(rule.trigger.to)}</span>
                {/if}
              </dd>
            </div>
            <div>
              <dt class="font-semibold text-sky-400">OM</dt>
              <dd class="mt-0.5 text-slate-300">
                {#if rule.conditions.length === 0}
                  <span class="text-slate-500">Alltid</span>
                {:else}
                  {rule.conditions.map(describeCondition).join(' OCH ')}
                {/if}
              </dd>
            </div>
            <div>
              <dt class="font-semibold text-emerald-400">GÖR</dt>
              <dd class="mt-0.5 text-slate-300">
                {rule.actions.map(describeAction).join(' · ')}
              </dd>
            </div>
          </dl>

          {#if rule.lastTriggeredAt}
            <p class="mt-2 text-[11px] text-slate-500">
              Senast triggad: {new Date(rule.lastTriggeredAt).toLocaleString('sv-SE')}
            </p>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</div>
