import { describe, expect, it, vi } from 'vitest';
import { DQNAgent } from '../../src/systems/rl-bot/dqn-agent.js';
import { GameState } from '../../src/modules/game-state.js';
import { decodeState, encodeState, getStateDimensions, STATE_CONSTANTS } from '../../src/systems/rl-bot/state-encoder.js';

describe('DQN state encoder', () => {
    it('encodes current building IDs and reacts to a starter purchase', () => {
        const game = new GameState();
        expect(game.purchaseBuilding('datacollector').success).toBe(true);
        expect(decodeState(encodeState(game)).building_datacollector).toBeCloseTo(0.01);
        expect(encodeState(game)).toHaveLength(getStateDimensions());

        for (const id of STATE_CONSTANTS.BUILDINGS) {
            expect(game.buildings[id]).toBeDefined();
            game.buildings[id].count = 7;
            expect(decodeState(encodeState(game))[`building_${id}`]).toBeCloseTo(0.07);
        }
    });

    it('encodes all configured research flags and distinguishes active model tiers', () => {
        const game = new GameState();
        for (const id of STATE_CONSTANTS.CRITICAL_RESEARCH) {
            expect(game.research[id]).toBeDefined();
            game.research[id].researched = true;
            expect(decodeState(encodeState(game))[`research_${id}`]).toBe(1);
        }

        game.currentTraining = 'digitrecognition';
        const first = decodeState(encodeState(game));
        game.currentTraining = 'llm';
        const later = decodeState(encodeState(game));
        expect(first.isTraining).toBe(1);
        expect(later.modelTier).toBeGreaterThan(first.modelTier);
    });
});

it('saves and loads the current schema without reading old weights or metadata', async () => {
    const savedModel = { save: vi.fn().mockResolvedValue(undefined) };
    const agent = Object.assign(Object.create(DQNAgent.prototype), {
        model: savedModel,
        config: { epsilonStart: 1 },
        _compileModel: vi.fn(),
        _updateTargetModel: vi.fn(),
        lossHistory: [],
        rewardHistory: [],
        epsilonHistory: [],
        stepCount: 42
    });
    const loadLayersModel = vi.fn().mockResolvedValue(savedModel);
    vi.stubGlobal('tf', { loadLayersModel });
    try {
        localStorage.setItem('ai-idle-dqn-metadata', '{"stepCount":100}');
        await agent.saveModel();
        expect(savedModel.save).toHaveBeenCalledWith('indexeddb://ai-idle-dqn-state-v2');
        agent.stepCount = 0;
        expect(await agent.loadModel()).toBe(true);
        expect(loadLayersModel).toHaveBeenCalledTimes(1);
        expect(loadLayersModel).toHaveBeenCalledWith('indexeddb://ai-idle-dqn-state-v2');
        expect(agent.stepCount).toBe(42);
        expect(localStorage.getItem('ai-idle-dqn-metadata')).toBe('{"stepCount":100}');
    } finally {
        vi.unstubAllGlobals();
    }
});
