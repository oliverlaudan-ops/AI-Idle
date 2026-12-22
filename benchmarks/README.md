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

### Opening trace

Add `--opening` to print the first 300 simulated seconds (150 decisions) of
each evaluation policy, plus a scripted reference opening. The JSON Lines
include balances, production rates, encoded inputs, actions offered by the
environment, DQN scores (Q-values), action success and actual reward. The
`valid` field means “offered by the current action mask”, not “affordable”.

```sh
node benchmarks/dqn-learning.mjs "$tf_dir" --opening > opening.jsonl
```

Measured on Node 24 / TensorFlow.js CPU with game state from main at 1fae3eb:

- All five trained policies chose **Train Digit Recognition** on all 150
  decisions. All 750 attempts failed. Starting resources stayed at 10 Data
  and 0 Compute. The action remained offered even though it cost 40 Data
  and 0.4 Compute. Its initial Q-value was 0.212–0.613, above the affordable
  Data Collector's 0.067–0.125 in every pair.
- The five random policies bought both starter buildings and began their
  first successful training at 62–150 s, despite 99–108 failed attempts per
  opening. In the scripted reference, the successful starter actions were
  Data Collector at 0 s (+0.158 reward), CPU Core at 26 s (+0.300), and
  Digit Recognition at 66 s (+21.269). A rejected action returned -0.1.
  The reference also retries actions before they become affordable because
  it intentionally uses the existing mask.
- Source inspection found two additional hypotheses: the building slots
  in the encoder use legacy IDs (e.g. dataCenter rather than datacollector),
  and the DQN target maximizes over all next actions rather than applying a
  next-state action mask. The observed trace does not establish how much
  either issue, or the reward magnitude difference, caused the ranking.

First isolate affordability in an A/B run with the same seeds and evaluation
budget. Then test encoder and reward changes separately so their effects
are distinguishable. This trace mode does not modify the agent or game.

### A/B: affordability mask

Run the command above on the legacy commit `2a149ba` and on the version
with the affordability mask. Both reruns used the same five seeds, the
same evaluation budget and TensorFlow.js CPU backend. Rewards, encoder,
training configuration and DQN targets were unchanged.

- Frozen trained DQN: 750 failed opening attempts before, zero after
  (five runs × 150 decisions). All five bought a Data Collector after
  the change, and four bought a CPU Core and started Digit Recognition
  after 54–60 s. Four ended the two-hour window at 9,280–10,083 lifetime
  Accuracy; the fifth finished at zero. Neither mask produced a
  deployment or tokens for the frozen trained policy.
- Random: zero failed opening attempts with the new mask (520 before).
  First deployment improved from 4,764–5,712 s to 4,382–4,498 s.
- Online DQN with exploration: first deployment improved from
  4,770–5,978 s to 4,368–4,656 s. Both online DQN and random still earned
  0.5 tokens per hour in every run under both masks.

The mask prevents impossible resource actions and improves early progress.
It does not establish that the learned policy beats random selection.

### A/B: state encoder IDs

Compared on the same five seeds against `b1f5577`, keeping the affordability
mask, rewards and training settings fixed. Seven building counters, five
research flags and the active-model ordering now reference current game IDs.
The input still has 27 features, but their semantics changed: existing
AI Lab weights are retained under the old storage key and are not loaded
by the new encoder. Regular game saves are unaffected.

- Frozen trained DQN: four runs started the first model at the same times as
  before (54–60 s), one still recorded zero Accuracy. The four progressing
  runs improved from 9,280–10,083 to 9,889–10,874 lifetime Accuracy. Both
  versions had zero deployments and zero tokens in all five runs.
- Online DQN with exploration: first deployment in all five runs; four
  timings were unchanged and one shifted from 4,368 s to 4,404 s.
  Tokens/hour stayed at 0.5 for each run. The random control was unchanged.

The correction makes the features describe the actual game state. Under
this budget it did not demonstrate a deployment or token advantage.

### A/B: available actions in the DQN target

Compared against `f6f13ce` using the same five seeds and two-hour
windows. The only learning change was to maximize the bootstrap term over
the actions available in the recorded next state. Terminal transitions
still use only the immediate reward. The encoder, rewards, and action
selection mask were unchanged.

- Frozen trained DQN: zero deployments and zero tokens in both variants
  across all five runs. Four progressing runs ended at 9,970–10,795
  Accuracy with the change, versus 9,889–10,874 before; one stayed at zero.
- Online DQN with exploration: all five first-deployment times and
  0.5 tokens/hour in each run were unchanged. The random and untrained
  controls were unchanged.

This fixes the training target's treatment of unavailable actions, but
does not demonstrate a learned advantage over random within this budget.

## Short-horizon task: start the first model

This opt-in experiment reuses the DQN implementation, real game ticks,
costs and action mask. It changes the task, not the live AI Lab.

```sh
node benchmarks/dqn-first-training.mjs "$tf_dir" 140
node benchmarks/dqn-first-training.mjs "$tf_dir" 280
```

Each episode ends on the first successful model start or after 180
simulated seconds. Reward is +5 at success and −0.05 per other decision.
The next state is recorded after advancing the game by two one-second
ticks, so earned resources are visible in the training transition.
The experiment rescales opening resources, time and building counts for
this short horizon and uses a smaller DQN (24/16), batch size 32,
minimum replay size 128, gamma 0.98, and training every eight decisions.
Training starts rotate through 10, 12 and 16 Data; there is no scripted
purchase order. Both DQN variants use epsilon 0 at evaluation: the
trained weights are paired with the exact original weights. Evaluation
uses 10, 14 and 18 starting Data, one run per trained seed and
30 uniform-random runs per scenario. The two higher test budgets were
not used for training. A JSON null denotes a timeout, not a time of zero.

### Sample results

Node 24, TensorFlow.js CPU, game state from `44fa1b6`. Times below
are medians in simulated seconds among completed runs.

| Policy | 10 Data | 14 Data | 18 Data |
| --- | ---: | ---: | ---: |
| Trained, 140 episodes | 40 (4/5) | 36 (4/5) | 32 (4/5) |
| Trained, 280 episodes | 48 (5/5) | 44 (5/5) | 40 (5/5) |
| Paired untrained | 86 (3/5) | 93 (4/5) | 86 (4/5) |
| Uniform random | 66 (30/30) | 61 (30/30) | 64 (30/30) |

The 280-episode runs recorded 1,099–1,363 updates. The higher budget was
evaluated after the first experiment showed one failed seed, so consider
this a follow-up on the same seeds, not an independent replication.
The measured advantage is speed to the first model, not higher completion
than random, a strategy for deployment, or a claim about browser performance.

### Independent-seed replication

Run with the same TensorFlow.js installation:

```sh
node benchmarks/dqn-first-training.mjs "$tf_dir" 280 --replication
```

The replication kept the original 280 episodes per seed, 180-second
evaluation limit, and three evaluation budgets. It fixed five new training
seeds before the run (617, 829, 1031, 1429, 1907) and used fresh random-control
seeds. The deterministic reference buys one Data Collector, then one CPU
Core, then starts Digit Recognition, waiting until each action is available
under the same mask and decision cadence. This is a simple scripted opening,
not an optimized strategy.

Observed on Node 24.24.0, TensorFlow.js 4.17.0 CPU, game state from
`91fd7bf`. [Raw runs](results/first-model-replication-91fd7bf.jsonl).
Times are median simulated seconds among successes only; counts are
successes / attempts within 180 seconds.

| Policy | 10 Data | 14 Data | 18 Data |
| --- | ---: | ---: | ---: |
| Trained, 280 episodes | 49 (4/5) | 44 (4/5) | 41 (4/5) |
| Paired untrained | 72 (1/5) | 68 (1/5) | 64 (1/5) |
| Uniform random | 66 (30/30) | 61 (30/30) | 58 (30/30) |
| Scripted opening | 66 (1/1) | 62 (1/1) | 58 (1/1) |

All five training runs recorded updates (1,090–1,317). The four successful
trained policies beat the script at each budget; seed 1429 timed out at
all three. The same policies are reused across budgets, so those failures
are not independent. The result supports faster successful openings, not
higher reliability than random or the script in these scenarios, nor a
learned deployment advantage. The live AI Lab is unchanged.
