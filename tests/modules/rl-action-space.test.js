import { describe, expect, it } from 'vitest';
import { GameState } from '../../src/modules/game-state.js';
import { getActionId, getValidActions } from '../../src/systems/rl-bot/action-space.js';
import { GameEnvironment } from '../../src/systems/rl-bot/game-environment.js';

describe('RL action affordability', () => {
    it('offers the starter purchase but not unaffordable actions', () => {
        expect(getValidActions(new GameState())).toEqual([
            getActionId('wait', null), getActionId('build', 'datacollector')
        ]);
    });

    it('uses the current price and achievement discount for buildings', async () => {
        const game = new GameState();
        const env = new GameEnvironment(game);
        const id = getActionId('build', 'datacollector');
        expect((await env.step(id)).info.success).toBe(true);
        const { data: cost } = game.bulkPurchase.calculateTotalCost('datacollector', 1);
        game.resources.data.amount = cost - 1;
        expect(getValidActions(game)).not.toContain(id);
        game.achievementBonuses.buildingCostReduction = 0.1;
        expect(getValidActions(game)).toContain(id);
        expect((await env.step(id)).info.success).toBe(true);
    });

    it('unlocks training at the exact cost and excludes it while busy', async () => {
        const game = new GameState();
        const id = getActionId('train', 'digitrecognition');
        game.resources.data.amount = 40;
        game.resources.compute.amount = 0.39;
        expect(getValidActions(game)).not.toContain(id);
        game.resources.compute.amount = 0.4;
        expect(getValidActions(game)).toContain(id);
        expect((await new GameEnvironment(game).step(id)).info.success).toBe(true);
        expect(getValidActions(game)).not.toContain(id);
    });

    it('only offers research when affordable and not already purchased', async () => {
        const game = new GameState();
        const id = getActionId('research', 'momentum');
        const research = game.research.momentum;
        research.unlocked = true;
        for (const [resource, cost] of Object.entries(research.cost)) {
            game.resources[resource].amount = cost;
        }
        expect(getValidActions(game)).toContain(id);
        expect((await new GameEnvironment(game).step(id)).info.success).toBe(true);
        expect(getValidActions(game)).not.toContain(id);
    });
});
