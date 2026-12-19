import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { GameState } from '../src/modules/game-state.js';
import { BotController } from '../src/systems/rl-bot/bot-controller.js';
import { GameEnvironment } from '../src/systems/rl-bot/game-environment.js';

const tfRoot = process.argv[2];
if (!tfRoot) throw new Error('Pass the directory where @tensorflow/tfjs@4.17.0 is installed.');
globalThis.tf = createRequire(resolve(tfRoot, 'package.json'))('@tensorflow/tfjs');
if (tf.version.tfjs !== '4.17.0') throw new Error('Expected TensorFlow.js 4.17.0.');
await tf.setBackend('cpu');
await tf.ready();

const horizon = 7200;
const decisionInterval = 2;
const startTime = Date.UTC(2026, 0, 1);

// Seed actions, experience sampling and other code that uses Math.random.
function seededRandom(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
    };
}

async function simulate(seed, setup) {
    const { now } = Date;
    const { random } = Math;
    const { log, warn } = console;
    let seconds = 0;
    Date.now = () => startTime + seconds * 1000;
    Math.random = seededRandom(seed);
    console.log = console.warn = () => {};
    try {
        const game = new GameState();
        const step = setup(game);
        let firstDeploymentSeconds = null;
        for (; seconds < horizon; seconds++) {
            if (seconds % decisionInterval === 0) {
                await step();
                if (firstDeploymentSeconds === null && game.deployment.deployments > 0) {
                    firstDeploymentSeconds = seconds;
                }
            }
            game.update(1);
        }
        return {
            firstDeploymentSeconds,
            deployments: game.deployment.deployments,
            tokensPerHour: game.deployment.lifetimeTokens / (horizon / 3600),
            lifetimeAccuracy: Math.round(game.deployment.lifetimeStats.totalAccuracy)
        };
    } finally {
        Date.now = now;
        Math.random = random;
        console.log = log;
        console.warn = warn;
    }
}

function policyStep(game, agent) {
    const env = new GameEnvironment(game);
    return () => {
        const valid = env.getValidActions();
        const action = agent
            ? agent.selectAction(env.observe(), valid)
            : valid[Math.floor(Math.random() * valid.length)];
        if (!valid.includes(action)) throw new Error('Policy selected an invalid action');
        return env.step(action);
    };
}

for (const seed of [101, 202, 303, 404, 505]) {
    let bot;
    let initialWeights;
    try {
        const training = await simulate(seed, game => {
            bot = new BotController(game, { autoSaveInterval: Infinity });
            initialWeights = bot.agent.model.getWeights().map(weight => weight.clone());
            return () => bot._step();
        });
        const trainingUpdates = bot.agent.lossHistory.length;
        if (trainingUpdates === 0) throw new Error('No DQN training updates recorded');
        bot.agent.epsilon = 0;
        const trained = await simulate(seed + 1000, game => policyStep(game, bot.agent));
        bot.agent.model.setWeights(initialWeights);
        const untrained = await simulate(seed + 1000, game => policyStep(game, bot.agent));
        const random = await simulate(seed + 1000, game => policyStep(game));
        console.log(JSON.stringify({ seed, trainingUpdates, training, trained, untrained, random }));
    } finally {
        initialWeights?.forEach(weight => weight.dispose());
        bot?.agent.model.dispose();
        bot?.agent.targetModel.dispose();
    }
}
