import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameState } from '../../src/modules/game-state.js';
import { saveGame, loadGame, exportSave, importSave } from '../../src/core/save-system.js';

const encode = value => Buffer.from(JSON.stringify(value), 'utf8').toString('base64');
const snapshot = state => JSON.stringify({ ...state, resourceManager: null, trainingQueue: state.trainingQueue.save(), bulkPurchase: state.bulkPurchase.save() });
let state;
beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  state = new GameState();
});
afterEach(() => vi.restoreAllMocks());

describe('save and import safety', () => {
  it('persists state without derived multipliers and records the persisted timestamp', () => {
    vi.spyOn(Date, 'now').mockReturnValue(123456);
    const data = saveGame(state);
    expect(JSON.parse(localStorage.getItem('ai_idle_save'))).toEqual(JSON.parse(JSON.stringify(data)));
    expect(data).not.toHaveProperty('multipliers');
    expect(state.lastSaveTime).toBe(data.timestamp);
  });
  it('does not advance the save timestamp or replace the old save on quota failure', () => {
    saveGame(state);
    const oldSave = localStorage.getItem('ai_idle_save');
    state.lastSaveTime = 42;
    const setItem = localStorage.setItem.bind(localStorage);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === 'ai_idle_save') throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
      setItem(key, value);
    });
    saveGame(state);
    expect(state.lastSaveTime).toBe(42);
    expect(localStorage.getItem('ai_idle_save')).toBe(oldSave);
  });
  it('round-trips Unicode and subsystem data without replacing service instances', () => {
    state.models[Object.keys(state.models)[0]].name = 'Grüße 🤖';
    state.resources.data.amount = 1234;
    state.comboSystem.stats.totalClicks = 17;
    state.bulkPurchase.currentMode = '10';
    const encoded = exportSave(state);
    const target = new GameState();
    const manager = target.resourceManager;
    const queue = target.trainingQueue;
    expect(target.import(encoded)).toBe(true);
    expect(target.resources.data.amount).toBe(1234);
    expect(target.models[Object.keys(target.models)[0]].name).toBe('Grüße 🤖');
    expect(target.comboSystem.stats.totalClicks).toBe(17);
    expect(target.bulkPurchase.currentMode).toBe('10');
    expect(target.resourceManager).toBe(manager);
    expect(target.trainingQueue).toBe(queue);
  });
  it.each(['%%%', encode(null), encode({}), encode({ resources: {} })])('rejects malformed imports without changing live state (%s)', encoded => {
    const before = snapshot(state);
    expect(state.import(encoded)).toBe(false);
    expect(snapshot(state)).toBe(before);
  });
  it.each(['load', 'import'])('rejects a missing stats object atomically via %s', operation => {
    const data = saveGame(state);
    delete data.stats;
    data.resources = { data: { amount: 999, perSecond: 0 } };
    const before = snapshot(state);
    if (operation === 'load') localStorage.setItem('ai_idle_save', JSON.stringify(data));
    expect(operation === 'load' ? state.load() : state.import(encode(data))).toBe(false);
    expect(snapshot(state)).toBe(before);
  });
  it.each(['load', 'import'])('does not leave partial subsystem changes after a late %s error', operation => {
    const data = JSON.parse(JSON.stringify(saveGame(state)));
    data.resources.data.amount = 987;
    data.comboSystem.stats.totalClicks = 456;
    vi.spyOn(Object.getPrototypeOf(state.bulkPurchase), 'load').mockImplementation(function () { this.currentMode = 'max'; throw new Error('restore failed'); });
    const before = snapshot(state);
    if (operation === 'load') localStorage.setItem('ai_idle_save', JSON.stringify(data));
    expect(operation === 'load' ? loadGame(state) : importSave(state, encode(data))).toBe(false);
    expect(snapshot(state)).toBe(before);
  });
  it('restores legacy prestige, achievements and defaults identically through load and import', () => {
    const data = JSON.parse(JSON.stringify(saveGame(state)));
    delete data.deployment;
    delete data.legacySettings;
    delete data.stats.manualClicks;
    delete data.stats.lastPlaytimeUpdate;
    data.prestige = { tokens: 7, lifetimeTokens: 9, deployments: 2 };
    data.settings = { legacyMarker: true };
    const [existingId, newId] = Object.keys(state.achievements);
    data.achievements = { [existingId]: { unlocked: true, unlockedAt: 123 } };
    localStorage.setItem('ai_idle_save', JSON.stringify(data));
    const imported = new GameState();
    imported.lastSaveTime = data.timestamp + 500;
    vi.spyOn(Date, 'now').mockReturnValue(data.timestamp + 1000);

    expect(state.load()).toBe(true);
    expect(imported.import(encode(data))).toBe(true);
    for (const restored of [state, imported]) {
      expect(restored.achievements[existingId]).toMatchObject({ unlocked: true, unlockedAt: 123 });
      expect(restored.achievements[newId]).toBeDefined();
      expect(restored.deployment).toMatchObject({ tokens: 7, lifetimeTokens: 9, deployments: 2, selectedStrategy: 'standard', portfolio: { history: [] } });
      expect(restored.legacySettings).toEqual({ legacyMarker: true });
      expect(restored.stats).toMatchObject({ manualClicks: 0, lastPlaytimeUpdate: data.timestamp + 1000 });
    }
    expect(imported.achievements).toEqual(state.achievements);
    expect(imported.deployment).toEqual(state.deployment);
    expect(state.lastSaveTime).toBe(data.timestamp);
    expect(imported.lastSaveTime).toBe(data.timestamp + 500);
  });
});
