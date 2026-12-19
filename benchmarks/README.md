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

## Does training improve the policy?

Run this experiment with the same temporary TensorFlow.js installation:

```sh
node benchmarks/dqn-learning.mjs "$tf_dir"
```

For each of five seeded runs, train the default DQN for two simulated hours, then compare three policies on fresh games for another two simulated hours each:

- **Trained:** final weights, greedy action selection (epsilon = 0), no further updates.
- **Untrained:** the exact weights captured before training in that run, also greedy and without updates.
- **Random:** uniform selection among the same valid actions.

All policies use the same tick size, decision cadence and game rules. Each evaluation window has the same length and its own RNG seed, separate from training. The starting scenario itself is identical, not an unseen scenario. Seeds control `Math.random`; bitwise reproducibility across TensorFlow.js backends or versions is not assumed. The online training outcome is reported separately from the frozen evaluation.

### Sample results

Node 24, TensorFlow.js CPU backend, game state from main at 4d9aa60.
Times are seconds to first deployment; a dash means none within 7,200 s.

| Seed | Online training | Trained (frozen) | Untrained (frozen) | Random |
| ---: | ---: | ---: | ---: | ---: |
| 101 | 5,978 | — | — | 5,158 |
| 202 | 5,186 | — | — | 4,818 |
| 303 | 5,650 | — | — | 4,764 |
| 404 | 5,372 | — | — | 5,246 |
| 505 | 4,770 | — | — | 5,712 |

The online and random runs each earned 0.5 tokens per simulated hour in every run, despite differing deployment counts. Both frozen variants earned zero tokens, recorded zero deployments and ended with zero lifetime Accuracy across all five runs. Each online run recorded 52 training updates.

This does not demonstrate a useful greedy policy after this training budget. It does not show that longer training cannot work. The next diagnostic is to inspect action choices and rewards in the opening minutes, in particular whether the policy starts Data and Compute production and saves enough to start the first model. A deployment by itself is not necessarily a token payout.
