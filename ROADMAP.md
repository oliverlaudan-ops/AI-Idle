# AI-Idle Roadmap

The roadmap distinguishes published releases, changes on the default branch, and proposed next steps. For setup and gameplay, see the [README](README.md).

## Published

[v1.0.0](https://github.com/oliverlaudan-ops/AI-Idle/releases/tag/v1.0.0) is the latest tagged release. It polished the tutorial, achievements, sounds, interface, and training animations. See the [release notes](https://github.com/oliverlaudan-ops/AI-Idle/releases/tag/v1.0.0) and [changelog](CHANGELOG.md) for release history. The npm package version is separate from the GitHub release version.

## On main since v1.0.0

- **Gameplay and onboarding:** More ML models, cloud-provider buildings, educational tooltips, and fixes for the new-player tutorial.
- **Progress and saves:** Elapsed-time accounting for throttled tabs, offline regression coverage, and shared migration for local saves and portable imports.
- **Browser quality:** Active-panel rendering and Chromium smoke tests covering gameplay, persistence, the tutorial, and optional CDN failure.
- **AI Lab:** Consent before loading TensorFlow.js, fixes to action availability and DQN state encoding and targets, and a [benchmark suite](benchmarks/README.md). The first-model experiment is promising but does not establish a learned advantage for deployments or tokens.

See the [comparison with main](https://github.com/oliverlaudan-ops/AI-Idle/compare/v1.0.0...main) for the full change list. The [live demo](https://ai-idle.future-pulse.de/) follows the default branch and can include changes not in the tagged release.

## Next

1. **Validate the first-model result.** Repeat the fixed-budget benchmark with independent seeds and compare with random, untrained DQN, and a simple scripted opening. Report completion rate and time to first model separately.
2. **Prepare a maintenance release.** Review the changes since v1.0.0, verify upgrade and import paths plus browser smoke checks, and document user-visible fixes. No version or date is committed here.

Longer-term ideas, not commitments: mobile and accessibility polish, profiling before moving AI training off the main thread, and additional progression or community features. Share feedback in [GitHub Issues](https://github.com/oliverlaudan-ops/AI-Idle/issues).
