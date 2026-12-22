import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { GameState } from '../src/modules/game-state.js';
import { DQNAgent } from '../src/systems/rl-bot/dqn-agent.js';
import { getAction, getValidActions } from '../src/systems/rl-bot/action-space.js';
import { executeAction } from '../src/systems/rl-bot/action-executor.js';
import { encodeState, getFeatureNames } from '../src/systems/rl-bot/state-encoder.js';

const tfRoot = process.argv[2];
if (!tfRoot) throw new Error('Pass the directory with @tensorflow/tfjs@4.17.0.');
globalThis.tf = createRequire(resolve(tfRoot, 'package.json'))('@tensorflow/tfjs');
if (tf.version.tfjs !== '4.17.0') throw new Error('Expected TensorFlow.js 4.17.0.');
await tf.setBackend('cpu');
await tf.ready();

const epoch = Date.UTC(2026, 0, 1);
const timeLimit = 180;
const decisionSeconds = 2;
const features = getFeatureNames();
const trainingEpisodes = Number(process.argv[3] ?? 140);
if (!Number.isSafeInteger(trainingEpisodes) || trainingEpisodes < 1) {
    throw new Error('Episode budget must be a positive integer.');
}
const replication = process.argv[4] === '--replication';
if (process.argv[4] && !replication) throw new Error('Expected --replication.');
const seeds = replication ? [617, 829, 1031, 1429, 1907] : [101, 202, 303, 404, 505];
const evaluationData = [10, 14, 18];
const randomRuns = 30;

function seededRandom(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
    };
}

function observe(game, elapsed) {
    const state = encodeState(game);
    const set = (name, value) => { state[features.indexOf(name)] = Math.min(1, value); };
    set('data', game.resources.data.amount / 100);
    set('compute', game.resources.compute.amount / 4);
    set('runDuration', elapsed / timeLimit);
    for (const id of ['datacollector', 'cpucore', 'storageserver', 'gpucluster', 'datapipeline']) {
        set(`building_${id}`, game.buildings[id].count / 8);
    }
    return state;
}

async function episode(startingData, select, onTransition) {
    const now = Date.now;
    let elapsed = 0;
    Date.now = () => epoch + elapsed * 1000;
    try {
        const game = new GameState();
        game.resources.data.amount = startingData;
        let state = observe(game, elapsed);
        let valid = getValidActions(game);
        for (; elapsed < timeLimit;) {
            const id = select(state, valid);
            if (!valid.includes(id)) throw new Error('Policy selected an unavailable action');
            const action = getAction(id);
            const result = await executeAction(game, action);
            if (!result.success) throw new Error(`Action unexpectedly failed: ${action.name}`);
            const reached = action.type === 'train';
            const timeOfAction = elapsed;

            // Advance the actual game before recording the next decision state.
            if (!reached) {
                for (let tick = 0; tick < decisionSeconds; tick++) {
                    elapsed++;
                    game.update(1);
                }
            }

            const done = reached || elapsed === timeLimit;
            const nextState = observe(game, elapsed);
            const nextValid = done ? [] : getValidActions(game);
            if (onTransition) {
                await onTransition(state, id, reached ? 5 : -0.05, nextState, done, nextValid);
            }
            if (done) return reached ? timeOfAction : null;
            state = nextState;
            valid = nextValid;
        }
    } finally {
        Date.now = now;
    }
}

async function evaluate(agent) {
    agent.epsilon = 0;
    const times = [];
    for (const data of evaluationData) {
        times.push(await episode(data, (state, valid) => agent.selectAction(state, valid)));
    }
    return times;
}

const random = [];
for (const data of evaluationData) {
    const results = [];
    for (let i = 0; i < randomRuns; i++) {
        const pick = seededRandom((replication ? 18000 : 8000) + i * 31 + data);
        results.push(await episode(data, (_, valid) => valid[Math.floor(pick() * valid.length)]));
    }
    random.push(results);
}
const scripted = [];
if (replication) {
    for (const data of evaluationData) {
        let next = 0;
        const opening = [1, 2, 10]; // Data Collector, CPU Core, Digit Recognition
        scripted.push(await episode(data, (_, valid) => {
            if (valid.includes(opening[next])) return opening[next++];
            return 0; // Wait for the next action to become affordable.
        }));
    }
}
console.log(JSON.stringify({
    trainingEpisodes, evaluationData, random,
    ...(replication ? { seeds, scripted } : {})
}));

for (const seed of seeds) {
    const originalRandom = Math.random;
    const { log, warn } = console;
    Math.random = seededRandom(seed);
    console.log = console.warn = () => {};
    let agent;
    let initialWeights;
    let report;
    try {
        agent = new DQNAgent({
            hiddenLayers: [24, 16], minReplaySize: 128,
            epsilonDecay: 0.97, epsilonEnd: 0.05, gamma: 0.98
        });
        initialWeights = agent.model.getWeights().map(weight => weight.clone());
        let updates = 0;
        for (let run = 0; run < trainingEpisodes; run++) {
            await episode([10, 12, 16][run % 3], (state, valid) => agent.selectAction(state, valid),
                async (...transition) => {
                    agent.remember(...transition);
                    if (agent.stepCount % 8 === 0 && await agent.train() !== null) updates++;
                });
            agent.decayEpsilon();
        }
        if (updates === 0) throw new Error('DQN did not train');
        const trained = await evaluate(agent);
        agent.model.setWeights(initialWeights);
        const untrained = await evaluate(agent);
        report = { seed, updates, trained, untrained };
    } finally {
        initialWeights?.forEach(weight => weight.dispose());
        agent?.model.dispose();
        agent?.targetModel.dispose();
        Math.random = originalRandom;
        console.log = log;
        console.warn = warn;
    }
    console.log(JSON.stringify(report));
}
