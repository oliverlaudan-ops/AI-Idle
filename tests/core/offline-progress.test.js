import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { processOfflineProgress } from '../../src/core/offline-progress.js';
import { ResourceManager } from '../../src/core/resource-manager.js';
import { recalculateProduction } from '../../src/core/production-calculator.js';

vi.mock('../../src/core/production-calculator.js', () => ({ recalculateProduction: vi.fn() }));

function fixture(enabled = true) {
  const state = {
    settings: { get: vi.fn(() => enabled) },
    resources: { data: { amount: 0, perSecond: 2 }, compute: { amount: 3, perSecond: 0 }, accuracy: { amount: 4, perSecond: -1 } },
    stats: { totalPlaytime: 10, totalDataGenerated: 0 },
    deployment: { lifetimeStats: { totalData: 0 } },
    buildings: {}, models: {}, checkAchievements: vi.fn(() => [])
  };
  state.resourceManager = new ResourceManager(state);
  return state;
}

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe('offline progression', () => {
  it.each([0, -1000, 4999])('ignores intervals below five seconds (%s ms)', time => {
    const state = fixture();
    processOfflineProgress(state, time);
    expect(state.resources.data.amount).toBe(0);
    expect(state.stats.totalPlaytime).toBe(10);
    expect(state.checkAchievements).not.toHaveBeenCalled();
  });
  it('respects the disabled setting', () => {
    const state = fixture(false);
    processOfflineProgress(state, 120000);
    expect(state.settings.get).toHaveBeenCalledWith('gameplay', 'offlineProgress');
    expect(state.stats.totalPlaytime).toBe(10);
    expect(state.resources.data.amount).toBe(0);
  });
  it.each([[5000, 1], [60000, 1], [125500, 3]])('accounts for exact and partial ticks (%s ms)', (time, ticks) => {
    const state = fixture();
    processOfflineProgress(state, time);
    expect(state.resources.data.amount).toBe(time / 1000 * 2);
    expect(state.stats.totalDataGenerated).toBe(time / 1000 * 2);
    expect(state.deployment.lifetimeStats.totalData).toBe(time / 1000 * 2);
    expect(state.stats.totalPlaytime).toBe(time + 10);
    expect(state.resources.compute.amount).toBe(3);
    expect(state.resources.accuracy.amount).toBe(4);
    expect(state.checkAchievements).toHaveBeenCalledTimes(ticks);
    expect(recalculateProduction).not.toHaveBeenCalled();
  });
  it('caps rewards and playtime at 24 hours', () => {
    const state = fixture();
    processOfflineProgress(state, 72 * 3600000);
    expect(state.resources.data.amount).toBe(24 * 3600 * 2);
    expect(state.stats.totalPlaytime).toBe(24 * 3600000 + 10);
    expect(state.checkAchievements).toHaveBeenCalledTimes(1440);
  });
  it('unlocks buildings/models and uses recalculated production on subsequent ticks', () => {
    const state = fixture();
    state.buildings = { ready: { unlocked: false, unlockRequirement: { data: 120 } }, later: { unlocked: false, unlockRequirement: { data: 999 } } };
    state.models = { ready: { unlocked: false, unlockRequirement: { data: 120, compute: 3 } } };
    vi.mocked(recalculateProduction).mockImplementation(s => { s.resources.data.perSecond = 4; });
    processOfflineProgress(state, 90000);
    expect(state.resources.data.amount).toBe(240);
    expect(state.buildings.ready.unlocked).toBe(true);
    expect(state.models.ready.unlocked).toBe(true);
    expect(state.buildings.later.unlocked).toBe(false);
    expect(recalculateProduction).toHaveBeenCalledTimes(1);
  });
  it('recalculates when an achievement is awarded', () => {
    const state = fixture();
    state.checkAchievements.mockReturnValueOnce(['first']);
    processOfflineProgress(state, 60000);
    expect(recalculateProduction).toHaveBeenCalledWith(state);
  });
});
