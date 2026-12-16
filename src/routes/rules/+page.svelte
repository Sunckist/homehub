<script lang="ts">
  import { hubStore } from '$lib/client/hub-store.svelte';
  import { currentIntlLocale, currentLocale, t } from '$lib/client/i18n.svelte';
  import {
    formatActionHuman,
    formatConditionHuman,
    formatConditionTechnical,
    formatTriggerHuman,
    formatTriggerTechnical,
    getConditionPresetsForDevice,
    getTriggerPresetsForDevice,
    matchConditionPreset,
    matchTriggerPreset
  } from '$lib/shared/rule-presets';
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
  let triggerPresetId = $state<string>('custom');
  let triggerAttribute = $state('playbackState');
  let triggerTo = $state('playing');

  type SimpleConditionDraft =
    | { type: 'time_window'; after: string; before: string }
    | {
        type: 'device_state';
        deviceId: string;
        presetId: string;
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

  const controlClass =
    'rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-white transition-colors focus:border-amber-400 focus:outline-none';

  const mockTv = $derived(hubStore.devices.find((d) => d.kind === 'media_player'));
  const firstLight = $derived(hubStore.devices.find((d) => d.kind === 'light'));
  const selectedTriggerDevice = $derived(hubStore.devices.find((d) => d.id === triggerDeviceId));
  const triggerPresets = $derived(
    getTriggerPresetsForDevice(selectedTriggerDevice, currentLocale())
  );

  function lookupDevice(id: string): Device | undefined {
    return hubStore.devices.find((d) => d.id === id);
  }

  function lookupRoom(id: string) {
    return hubStore.rooms.find((r) => r.id === id);
  }

  function lookupScene(id: string) {
    return hubStore.scenes.find((s) => s.id === id);
  }

  function parsePrimitive(raw: string): PrimitiveValue {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    const asNumber = Number(raw);
    if (raw.trim() !== '' && !Number.isNaN(asNumber)) return asNumber;
    return raw;
  }

  function applyTriggerPreset(presetId: string, device?: Device) {
    triggerPresetId = presetId;
    if (presetId === 'custom') return;
    const preset = getTriggerPresetsForDevice(device).find((p) => p.id === presetId);
    if (!preset) return;
    triggerAttribute = preset.attribute;
    triggerTo = preset.to !== undefined ? String(preset.to) : '';
  }

  function openNewRule() {
    editingId = null;
    name = '';
    description = '';
    enabled = true;
    cooldownMs = 2000;

    const defaultTriggerDev = mockTv ?? hubStore.devices[0];
    triggerDeviceId = defaultTriggerDev?.id ?? '';
    const presets = getTriggerPresetsForDevice(defaultTriggerDev);
    if (presets[0]) {
      applyTriggerPreset(presets[0].id, defaultTriggerDev);
    } else {
      triggerPresetId = 'custom';
      triggerAttribute = 'on';
      triggerTo = 'true';
    }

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

    const trigDevice = lookupDevice(rule.trigger.deviceId);
    const matchedTrig = matchTriggerPreset(rule.trigger, trigDevice);
    triggerPresetId = matchedTrig ? matchedTrig.id : 'custom';

    conditions = rule.conditions.flatMap<SimpleConditionDraft>((c) => {
      if (c.type === 'time_window') {
        return [{ type: 'time_window', after: c.after, before: c.before }];
      }
      if (c.type === 'device_state') {
        const condDev = lookupDevice(c.deviceId);
        const matched = matchConditionPreset(c, condDev);
        return [
          {
            type: 'device_state',
            deviceId: c.deviceId,
            presetId: matched ? matched.id : 'custom',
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
    const dev = lookupDevice(triggerDeviceId);
    const presets = getTriggerPresetsForDevice(dev);
    if (presets[0]) {
      applyTriggerPreset(presets[0].id, dev);
    } else {
      triggerPresetId = 'custom';
      triggerAttribute = 'on';
      triggerTo = 'true';
    }
  }

  function handleConditionDeviceChange(cond: Extract<SimpleConditionDraft, { type: 'device_state' }>) {
    const dev = lookupDevice(cond.deviceId);
    const presets = getConditionPresetsForDevice(dev);
    if (presets[0]) {
      applyConditionPreset(cond, presets[0].id);
    } else {
      cond.presetId = 'custom';
    }
  }

  function applyConditionPreset(
    cond: Extract<SimpleConditionDraft, { type: 'device_state' }>,
    presetId: string
  ) {
    cond.presetId = presetId;
    if (presetId === 'custom') return;
    const preset = getConditionPresetsForDevice(lookupDevice(cond.deviceId)).find(
      (p) => p.id === presetId
    );
    if (!preset) return;
    cond.attribute = preset.attribute;
    cond.operator = preset.operator;
    if (preset.needsNumberInput) {
      const currentNum = Number(cond.value);
      cond.value = Number.isNaN(currentNum)
        ? String(preset.defaultNumber ?? 50)
        : String(currentNum);
    } else if (preset.value !== undefined) {
      cond.value = String(preset.value);
    }
  }

  function addTimeCondition() {
    conditions = [...conditions, { type: 'time_window', after: '18:00', before: '01:00' }];
  }

  function addDeviceCondition() {
    const dev = firstLight ?? hubStore.devices[0];
    if (!dev) return;
    const presets = getConditionPresetsForDevice(dev);
    const first = presets[0];
    conditions = [
      ...conditions,
      first
        ? {
            type: 'device_state',
            deviceId: dev.id,
            presetId: first.id,
            attribute: first.attribute,
            operator: first.operator,
            value: String(first.needsNumberInput ? (first.defaultNumber ?? 50) : first.value)
          }
        : {
            type: 'device_state',
            deviceId: dev.id,
            presetId: 'custom',
            attribute: 'on',
            operator: 'eq',
            value: 'true'
          }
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
      hubStore.showToast(t('rules.validationMissing'), 'error');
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
        hubStore.showToast(json.error ?? t('rules.saveFailed'), 'error');
        return;
      }

      if (editingId) {
        rules = rules.map((r) => (r.id === editingId ? json.rule : r));
        hubStore.showToast(t('rules.updatedToast', { name: json.rule.name }));
      } else {
        rules = [...rules, json.rule];
        hubStore.showToast(t('rules.createdToast', { name: json.rule.name }));
      }
      showEditor = false;
    } finally {
      saving = false;
    }
  }

  async function createExampleMovieRule() {
    if (!mockTv || !firstLight) return;
    const exampleName = t('rules.exampleName');
    const payload: RuleInput = {
      name: exampleName,
      description: t('rules.exampleDescription'),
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
      hubStore.showToast(t('rules.exampleCreatedToast', { name: exampleName }));
    } else {
      hubStore.showToast(json.error ?? t('rules.exampleCreateFailed'), 'error');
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
      hubStore.showToast(t('rules.testRunToast', { name: rule.name }));
      const listRes = await fetch('/api/rules');
      if (listRes.ok) {
        rules = (await listRes.json()).rules;
      }
    } else {
      hubStore.showToast(t('rules.testRunFailed'), 'error');
    }
  }

  async function deleteRule(rule: Rule) {
    const res = await fetch(`/api/rules/${encodeURIComponent(rule.id)}`, { method: 'DELETE' });
    if (res.ok) {
      rules = rules.filter((r) => r.id !== rule.id);
      hubStore.showToast(t('rules.deletedToast', { name: rule.name }));
    }
  }

  function describeAction(a: RuleAction): string {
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
</script>

<svelte:head>
  <title>{t('rules.pageTitle')}</title>
</svelte:head>

<div class="space-y-6">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h1 class="text-2xl font-semibold text-white">{t('rules.title')}</h1>
      <p class="mt-1 text-sm text-slate-400">
        {t('rules.subtitle')}
      </p>
    </div>

    <div class="flex items-center gap-2">
      {#if mockTv && firstLight}
        <button
          type="button"
          onclick={createExampleMovieRule}
          class="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-slate-600 hover:bg-slate-800"
        >
          {t('rules.exampleButton')}
        </button>
      {/if}
      <button
        type="button"
        onclick={openNewRule}
        class="rounded-xl bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm hover:bg-amber-300"
      >
        {t('rules.newAutomation')}
      </button>
    </div>
  </div>

  {#if showEditor}
    <form
      onsubmit={saveRule}
      class="space-y-6 rounded-2xl border border-slate-700 bg-slate-900/90 p-5 shadow-xl"
    >
      <h2 class="text-lg font-semibold text-white">
        {editingId ? t('rules.editTitle') : t('rules.createTitle')}
      </h2>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="block sm:col-span-2">
          <span class="text-xs font-medium text-slate-300">{t('common.name')}</span>
          <input
            type="text"
            required
            bind:value={name}
            placeholder={t('rules.namePlaceholder')}
            class="mt-1 w-full {controlClass}"
          />
        </label>
        <label class="block">
          <span class="text-xs font-medium text-slate-300">{t('rules.cooldownLabel')}</span>
          <input
            type="number"
            min="0"
            step="500"
            bind:value={cooldownMs}
            class="mt-1 w-full {controlClass}"
          />
        </label>
      </div>

      <!-- TRIGGER -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <h3 class="text-xs font-semibold tracking-wider text-amber-400 uppercase">{t('rules.whenHeading')}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block">
            <span class="text-xs text-slate-400">{t('rules.deviceLabel')}</span>
            <select
              bind:value={triggerDeviceId}
              onchange={handleTriggerDeviceChange}
              class="mt-1 w-full {controlClass}"
            >
              {#each hubStore.devices as device}
                <option value={device.id}>{device.name} ({device.roomName ?? device.integrationId})</option>
              {/each}
            </select>
          </label>
          <label class="block">
            <span class="text-xs text-slate-400">{t('rules.eventLabel')}</span>
            <div class="mt-1 flex items-center gap-2">
              <select
                value={triggerPresetId}
                onchange={(e) => applyTriggerPreset((e.currentTarget as HTMLSelectElement).value, selectedTriggerDevice)}
                class="w-full {controlClass}"
              >
                {#each triggerPresets as preset}
                  <option value={preset.id}>{preset.label}</option>
                {/each}
                <option value="custom">{t('rules.customAttributeOption')}</option>
              </select>
              {#if triggerPresetId !== 'custom'}
                {@const techExpr = formatTriggerTechnical(triggerAttribute, triggerTo, currentLocale())}
                <span class="group relative inline-flex shrink-0">
                  <button
                    type="button"
                    aria-label={t('rules.technicalExpressionAria', { expr: techExpr })}
                    class="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-400 transition-colors hover:border-slate-500 hover:text-slate-200 focus:border-amber-400 focus:text-amber-300 focus:outline-none"
                  >
                    i
                  </button>
                  <span
                    role="tooltip"
                    class="pointer-events-none absolute right-0 bottom-full z-20 mb-2 hidden whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 shadow-lg group-hover:block group-focus-within:block"
                  >
                    {techExpr}
                  </span>
                </span>
              {/if}
            </div>
          </label>
        </div>

        {#if triggerPresetId === 'custom'}
          <div class="grid gap-3 border-t border-slate-800/70 pt-3 sm:grid-cols-2">
            <label class="block">
              <span class="text-xs text-slate-400">{t('rules.attributeLabel')}</span>
              <input
                type="text"
                bind:value={triggerAttribute}
                placeholder={t('rules.attributePlaceholder')}
                class="mt-1 w-full {controlClass}"
              />
            </label>
            <label class="block">
              <span class="text-xs text-slate-400">{t('rules.changesToLabel')}</span>
              <input
                type="text"
                bind:value={triggerTo}
                placeholder={t('rules.changesToPlaceholder')}
                class="mt-1 w-full {controlClass}"
              />
            </label>
          </div>
        {/if}
      </div>

      <!-- CONDITIONS -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wider text-sky-400 uppercase">
            {t('rules.ifHeading')}
          </h3>
          <div class="flex gap-2">
            <button
              type="button"
              onclick={addTimeCondition}
              class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              {t('rules.addTimeWindow')}
            </button>
            <button
              type="button"
              onclick={addDeviceCondition}
              class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
            >
              {t('rules.addDeviceCondition')}
            </button>
          </div>
        </div>

        {#if conditions.length === 0}
          <p class="text-xs text-slate-500">{t('rules.noConditions')}</p>
        {:else}
          <div class="space-y-2">
            {#each conditions as cond, idx}
              <div class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
                {#if cond.type === 'time_window'}
                  <span class="text-sm text-slate-400">{t('rules.timeBetweenPrefix')}</span>
                  <input type="time" bind:value={cond.after} class={controlClass} />
                  <span class="text-sm text-slate-400">{t('rules.timeBetweenAnd')}</span>
                  <input type="time" bind:value={cond.before} class={controlClass} />
                {:else}
                  {@const condDevice = lookupDevice(cond.deviceId)}
                  {@const condPresets = getConditionPresetsForDevice(condDevice, currentLocale())}
                  {@const activePreset = condPresets.find((p) => p.id === cond.presetId)}
                  <select
                    bind:value={cond.deviceId}
                    onchange={() => handleConditionDeviceChange(cond)}
                    class={controlClass}
                  >
                    {#each hubStore.devices as device}
                      <option value={device.id}>{device.name}</option>
                    {/each}
                  </select>

                  <select
                    value={cond.presetId}
                    onchange={(e) => applyConditionPreset(cond, (e.currentTarget as HTMLSelectElement).value)}
                    class={controlClass}
                  >
                    {#each condPresets as preset}
                      <option value={preset.id}>{preset.label}</option>
                    {/each}
                    <option value="custom">{t('rules.customExpressionOption')}</option>
                  </select>

                  {#if activePreset?.needsNumberInput}
                    <input
                      type="number"
                      min="0"
                      max="100"
                      bind:value={cond.value}
                      class="w-20 {controlClass}"
                    />
                    {#if activePreset.unit}
                      <span class="text-sm text-slate-400">{activePreset.unit}</span>
                    {/if}
                  {/if}

                  {#if cond.presetId !== 'custom'}
                    {@const condTech = formatConditionTechnical(cond.attribute, cond.operator, cond.value)}
                    <span class="group relative inline-flex shrink-0">
                      <button
                        type="button"
                        aria-label={t('rules.technicalExpressionAria', { expr: condTech })}
                        class="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-400 transition-colors hover:border-slate-500 hover:text-slate-200 focus:border-amber-400 focus:text-amber-300 focus:outline-none"
                      >
                        i
                      </button>
                      <span
                        role="tooltip"
                        class="pointer-events-none absolute left-1/2 bottom-full z-20 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-200 shadow-lg group-hover:block group-focus-within:block"
                      >
                        {condTech}
                      </span>
                    </span>
                  {:else}
                    <input
                      type="text"
                      bind:value={cond.attribute}
                      placeholder={t('rules.customAttrPlaceholder')}
                      class="w-28 {controlClass}"
                    />
                    <select bind:value={cond.operator} class={controlClass}>
                      <option value="eq">=</option>
                      <option value="neq">≠</option>
                      <option value="gt">&gt;</option>
                      <option value="gte">≥</option>
                      <option value="lt">&lt;</option>
                      <option value="lte">≤</option>
                    </select>
                    <input
                      type="text"
                      bind:value={cond.value}
                      placeholder={t('rules.customValuePlaceholder')}
                      class="w-28 {controlClass}"
                    />
                  {/if}
                {/if}
                <button
                  type="button"
                  onclick={() => removeCondition(idx)}
                  class="ml-auto text-xs text-rose-400 hover:text-rose-300"
                >
                  {t('common.remove')}
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- ACTIONS -->
      <div class="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="text-xs font-semibold tracking-wider text-emerald-400 uppercase">{t('rules.doHeading')}</h3>
          <div class="flex flex-wrap gap-2">
            {#if firstLight}
              <button
                type="button"
                onclick={() => addAction('device_light')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('scenes.addLight')}
              </button>
            {/if}
            {#if hubStore.devices.length > 0}
              <button
                type="button"
                onclick={() => addAction('device_power')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('scenes.addPower')}
              </button>
            {/if}
            {#if hubStore.scenes.length > 0}
              <button
                type="button"
                onclick={() => addAction('scene_trigger')}
                class="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {t('rules.addSceneAction')}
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

        <div class="space-y-2">
          {#each actions as action, idx}
            <div class="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/50 p-3">
              {#if action.type === 'device_light'}
                <select bind:value={action.deviceId} class={controlClass}>
                  {#each hubStore.devices.filter((d) => d.kind === 'light') as light}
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
                <label class="flex items-center gap-2 text-sm text-slate-400">
                  <span>{t('common.brightnessLabel')}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    bind:value={action.brightness}
                    class="w-20 {controlClass}"
                  />
                  <span>%</span>
                </label>
              {:else if action.type === 'device_power'}
                <select bind:value={action.deviceId} class={controlClass}>
                  {#each hubStore.devices.filter((d) => d.capabilities.includes('power')) as dev}
                    <option value={dev.id}>{dev.name}</option>
                  {/each}
                </select>
                <select bind:value={action.on} class={controlClass}>
                  <option value={true}>{t('common.powerOn')}</option>
                  <option value={false}>{t('common.powerOff')}</option>
                </select>
              {:else if action.type === 'scene_trigger'}
                <span class="text-sm text-slate-400">{t('rules.activateSceneLabel')}</span>
                <select bind:value={action.sceneId} class={controlClass}>
                  {#each hubStore.scenes as scene}
                    <option value={scene.id}>{scene.name}</option>
                  {/each}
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
          {saving ? t('common.saving') : editingId ? t('common.saveChanges') : t('rules.createButton')}
        </button>
      </div>
    </form>
  {/if}

  {#if rules.length === 0}
    <div class="rounded-2xl border border-dashed border-slate-800 p-10 text-center">
      <p class="text-slate-300">{t('rules.emptyTitle')}</p>
      <p class="mt-1 text-sm text-slate-500">
        {t('rules.emptyHint')}
      </p>
    </div>
  {:else}
    <div class="space-y-3">
      {#each rules as rule (rule.id)}
        <article
          class="rounded-2xl border p-4 transition-all {rule.enabled
            ? 'border-slate-800 bg-slate-900/70'
            : 'border-slate-800/50 bg-slate-900/30'}"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class={rule.enabled ? '' : 'opacity-55'}>
              <div class="flex items-center gap-2.5">
                <h2 class="text-base font-semibold {rule.enabled ? 'text-white' : 'text-slate-400'}">
                  {rule.name}
                </h2>
                <span
                  class="rounded-full px-2 py-0.5 text-[11px] font-medium {rule.enabled
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'bg-slate-800/80 text-slate-400'}"
                >
                  {rule.enabled ? t('rules.statusActive') : t('rules.statusPaused')}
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
                class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors {rule.enabled
                  ? 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'}"
              >
                {#if rule.enabled}
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M10 6v12m4-12v12" />
                  </svg>
                  <span>{t('common.pause')}</span>
                {:else}
                  <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.02-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
                  </svg>
                  <span>{t('common.activate')}</span>
                {/if}
              </button>
              <button
                type="button"
                onclick={() => testRule(rule)}
                class="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
              >
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />
                </svg>
                <span>{t('rules.testRun')}</span>
              </button>
              <button
                type="button"
                onclick={() => openEditRule(rule)}
                class="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
              >
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l2.651 2.651M6 18l1.2-4.2L16.862 4.487a1.875 1.875 0 0 1 2.651 2.651L9.85 16.8 6 18z" />
                </svg>
                <span>{t('common.edit')}</span>
              </button>
              <button
                type="button"
                onclick={() => deleteRule(rule)}
                class="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
              >
                <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16m-10 4v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
                </svg>
                <span>{t('common.delete')}</span>
              </button>
            </div>
          </div>

          <dl
            class="mt-4 grid gap-2 border-t border-slate-800/80 pt-3 text-xs transition-opacity sm:grid-cols-3 {rule.enabled
              ? ''
              : 'opacity-45 grayscale'}"
          >
            <div>
              <dt class="font-semibold text-amber-400">{t('rules.summaryWhen')}</dt>
              <dd class="mt-0.5 text-slate-200">
                {formatTriggerHuman(rule.trigger, lookupDevice(rule.trigger.deviceId), currentLocale())}
              </dd>
            </div>
            <div>
              <dt class="font-semibold text-sky-400">{t('rules.summaryIf')}</dt>
              <dd class="mt-0.5 text-slate-200">
                {#if rule.conditions.length === 0}
                  <span class="text-slate-500">{t('rules.summaryAlways')}</span>
                {:else}
                  {rule.conditions
                    .map((c) => formatConditionHuman(c, lookupDevice, currentLocale()))
                    .join(t('rules.summaryAnd'))}
                {/if}
              </dd>
            </div>
            <div>
              <dt class="font-semibold text-emerald-400">{t('rules.summaryDo')}</dt>
              <dd class="mt-0.5 text-slate-200">
                {rule.actions.map(describeAction).join(' · ')}
              </dd>
            </div>
          </dl>

          {#if rule.lastTriggeredAt}
            <p class="mt-2 text-[11px] text-slate-500">
              {t('rules.lastTriggered', {
                time: new Date(rule.lastTriggeredAt).toLocaleString(currentIntlLocale())
              })}
            </p>
          {/if}
        </article>
      {/each}
    </div>
  {/if}
</div>
