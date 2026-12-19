# AI Lab benchmark

From the repository root, install the same TensorFlow.js version as the AI Lab into a separate temporary directory, then run the comparison:

```sh
tf_dir=$(mktemp -d)
npm install --prefix "$tf_dir" --save-exact @tensorflow/tfjs@4.17.0
node benchmarks/ai-lab.mjs "$tf_dir"
```

The benchmark uses a fresh in-memory game each time. It compares a fixed heuristic (start Data and Compute production, prioritize the affordable model with the highest Accuracy output, then research and expand infrastructure) against three cold-start runs of the real DQN controller with its default learning settings. Both use the same action space, one decision every two simulated seconds, and a one-second game tick. There is no pretraining, imported policy, manual Data collection, or browser storage.

Each run reports time to first deployment (null if not reached in two simulated hours), deployment count, tokens earned per simulated hour, and final lifetime Accuracy. DQN runs also report decision and training counts.

This is a fixed-cadence comparison, not a measurement of browser throughput or a claim about a pretrained bot. DQN initialization and exploration are stochastic; repeat runs can differ.

## Sample run

Node 24, TensorFlow.js CPU backend, game state from main at 9cdd27d:

- Heuristic: no deployment within two simulated hours; 0 tokens/hour; final lifetime Accuracy 818.
- DQN run 1: first deployment at 5,416 s; 0.5 tokens/hour.
- DQN run 2: first deployment at 5,634 s; 0.5 tokens/hour.
- DQN run 3: first deployment at 5,224 s; 0.5 tokens/hour.

Each DQN run took 3,600 decisions and recorded 52 training updates. This shows an advantage over this particular capped heuristic, not over stronger scripted strategies or human play.
