import { expect, it } from 'vitest';
import { GameState } from '../../src/modules/game-state.js';
import { calculateDqnTarget } from '../../src/systems/rl-bot/dqn-agent.js';
import { GameEnvironment } from '../../src/systems/rl-bot/game-environment.js';
import { getActionId } from '../../src/systems/rl-bot/action-space.js';
import { ReplayBuffer } from '../../src/systems/rl-bot/replay-buffer.js';

it('ignores a higher score on an unavailable action and keeps negative valid scores', () => {
    expect(calculateDqnTarget(2, false, 0.9, [-4, 100, -1], [0, 2])).toBeCloseTo(1.1);
});

it('does not bootstrap terminal states or missing masks', () => {
    expect(calculateDqnTarget(2, true, 0.9, [100], [0])).toBe(2);
    expect(calculateDqnTarget(2, false, 0.9, [100], [])).toBe(2);
});

it('records and persists the mask from the state after the action', async () => {
    const env = new GameEnvironment(new GameState());
    const state = env.observe();
    const buy = getActionId('build', 'datacollector');
    const wait = getActionId('wait', null);
    expect(env.getValidActions()).toContain(buy);
    const transition = await env.step(buy);
    expect(transition.nextValidActions).toEqual([wait]);

    const buffer = new ReplayBuffer();
    buffer.add(state, buy, transition.reward, transition.state, transition.done, transition.nextValidActions);
    transition.nextValidActions.length = 0;
    const restored = new ReplayBuffer();
    restored.fromJSON(buffer.toJSON());
    expect(restored.sample(1).nextValidActions).toEqual([[wait]]);
});
