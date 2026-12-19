import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { GameState } from '../src/modules/game-state.js';
import { BotController } from '../src/systems/rl-bot/bot-controller.js';
import { getAction } from '../src/systems/rl-bot/action-space.js';
import { GameEnvironment } from '../src/systems/rl-bot/game-environment.js';

const tfRoot = process.argv[2];
if (!tfRoot) throw new Error('Pass the directory where @tensorflow/tfjs@4.17.0 is installed.');
globalThis.tf = createRequire(resolve(tfRoot, 'package.json'))('@tensorflow/tfjs');
if (tf.version.tfjs !== '4.17.0') throw new Error('Expected TensorFlow.js 4.17.0.');
await tf.setBackend('cpu');
await tf.ready();

const horizon = 7200;
const traceOpening = process.argv.includes('--opening');
const openingSeconds = 300;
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

function policyStep(game, agent, trace, scripted = false) {
    const env = new GameEnvironment(game);
    return async () => {
        const valid = env.getValidActions();
        const state = env.observe();
        const action = scripted
            ? valid.find(id => {
                const { target } = getAction(id);
                return (target === 'datacollector' && game.buildings.datacollector.count === 0)
                    || (target === 'cpucore' && game.buildings.cpucore.count === 0)
                    || target === 'digitrecognition';
            }) ?? 0
            : agent
                ? agent.selectAction(state, valid)
                : valid[Math.floor(Math.random() * valid.length)];
        if (!valid.includes(action)) throw new Error('Policy selected an invalid action');
        const seconds = (Date.now() - startTime) / 1000;
        const row = trace && seconds < openingSeconds ? {
            seconds,
            data: game.resources.data.amount,
            compute: game.resources.compute.amount,
            dataPerSecond: game.resources.data.perSecond,
            computePerSecond: game.resources.compute.perSecond,
            valid: valid.map(id => getAction(id).name),
            encodedData: state[0],
            encodedCompute: state[1],
            q: agent ? tf.tidy(() => {
                const scores = agent.model.predict(tf.tensor2d([state], [1, agent.stateDim])).dataSync();
                return Object.fromEntries(valid.map(id => [getAction(id).name, scores[id]]));
            }) : undefined
        } : null;
        const result = await env.step(action);
        if (row) trace.push({ ...row, action: result.info.action, success: result.info.success, reward: result.reward });
    };
}

if (traceOpening) {
    const reference = [];
    await simulate(1, game => policyStep(game, null, reference, true));
    console.log(JSON.stringify({ reference }));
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
        const opening = traceOpening ? { trained: [], untrained: [], random: [] } : undefined;
        const trained = await simulate(seed + 1000, game => policyStep(game, bot.agent, opening?.trained));
        bot.agent.model.setWeights(initialWeights);
        const untrained = await simulate(seed + 1000, game => policyStep(game, bot.agent, opening?.untrained));
        const random = await simulate(seed + 1000, game => policyStep(game, null, opening?.random));
        console.log(JSON.stringify({ seed, trainingUpdates, training, trained, untrained, random, opening }));
    } finally {
        initialWeights?.forEach(weight => weight.dispose());
        bot?.agent.model.dispose();
        bot?.agent.targetModel.dispose();
    }
}
