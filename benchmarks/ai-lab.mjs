import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { GameState } from '../src/modules/game-state.js';
import { BotController } from '../src/systems/rl-bot/bot-controller.js';
import { GameEnvironment } from '../src/systems/rl-bot/game-environment.js';
import { getAction } from '../src/systems/rl-bot/action-space.js';

const tfRoot = process.argv[2];
if (!tfRoot) throw new Error('Pass the directory where @tensorflow/tfjs@4.17.0 is installed.');
globalThis.tf = createRequire(resolve(tfRoot, 'package.json'))('@tensorflow/tfjs');
await tf.setBackend('cpu');
await tf.ready();

const horizon = 7200;
const decisionInterval = 2;
const startTime = Date.UTC(2026, 0, 1);

function baseline(game, valid) {
    const actions = valid.map(getAction);
    const find = (type, target) => actions.find(a => a.type === type && a.target === target)?.id;
    const trains = actions.filter(a => a.type === 'train');
    const bestTrain = trains.sort((a, b) =>
        (game.models[b.target].production.accuracy ?? 0) - (game.models[a.target].production.accuracy ?? 0)
    )[0]?.id;
    const limitedBuild = (id, limit) => game.buildings[id].count < limit ? find('build', id) : undefined;
    return find('deploy', 'standard')
        ?? limitedBuild('datacollector', 1)
        ?? limitedBuild('cpucore', 1)
        ?? bestTrain
        ?? actions.find(a => a.type === 'research')?.id
        ?? limitedBuild('datacollector', 8)
        ?? limitedBuild('cpucore', 4)
        ?? limitedBuild('gpucluster', 2)
        ?? 0;
}

async function run(policy) {
    const realDateNow = Date.now;
    const log = console.log;
    const warn = console.warn;
    let seconds = 0;
    Date.now = () => startTime + seconds * 1000;
    console.log = console.warn = () => {};
    try {
        const game = new GameState();
        const bot = policy === 'dqn' ? new BotController(game, { autoSaveInterval: Infinity }) : null;
        const env = bot?.environment ?? new GameEnvironment(game);
        let firstDeploymentSeconds = null;
        for (; seconds < horizon; seconds += 1) {
            if (seconds % decisionInterval === 0) {
                if (bot) await bot._step();
                else await env.step(baseline(game, env.getValidActions()));
                if (firstDeploymentSeconds === null && game.deployment.deployments > 0) {
                    firstDeploymentSeconds = seconds;
                }
            }
            game.update(1);
        }
        return {
            policy, firstDeploymentSeconds,
            deployments: game.deployment.deployments,
            tokensPerHour: game.deployment.lifetimeTokens / (horizon / 3600),
            lifetimeAccuracy: Math.round(game.deployment.lifetimeStats.totalAccuracy),
            ...(bot ? { decisions: bot.totalSteps, trainingUpdates: bot.agent.lossHistory.length } : {})
        };
    } finally {
        Date.now = realDateNow;
        console.log = log;
        console.warn = warn;
    }
}

for (const policy of ['baseline', 'dqn', 'dqn', 'dqn']) {
    console.log(JSON.stringify(await run(policy)));
}
