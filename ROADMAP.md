# AI-Idle Roadmap

The roadmap distinguishes published releases, changes on the default branch, and proposed next steps. For setup and gameplay, see the [README](README.md).

## Published

[v1.1.0](https://github.com/oliverlaudan-ops/AI-Idle/releases/tag/v1.1.0) was published on 2026-12-22. The npm package version is separate from the GitHub release version.

- **Gameplay and onboarding:** More ML models, cloud-provider buildings, educational tooltips, and fixes for the new-player tutorial.
- **Progress and saves:** Elapsed-time accounting for throttled tabs, offline regression coverage, and shared migration for local saves and portable imports.
- **Browser quality:** Active-panel rendering and Chromium smoke tests covering gameplay, persistence, the tutorial, and optional CDN failure.
- **AI Lab:** Consent before loading TensorFlow.js, fixes to action availability and DQN state encoding and targets, and a [benchmark suite](benchmarks/README.md). The first-model experiment is promising but does not establish a learned advantage for deployments or tokens.

See the [changelog](CHANGELOG.md) and [full release diff](https://github.com/oliverlaudan-ops/AI-Idle/compare/v1.0.0...v1.1.0).

## On main since v1.1.0

Release documentation has been synchronized; no post-release gameplay changes are documented yet. See the [comparison with main](https://github.com/oliverlaudan-ops/AI-Idle/compare/v1.1.0...main). The [live demo](https://ai-idle.future-pulse.de/) follows the default branch and can include changes not in the tagged release.

## Next

Potential work, not scheduled: keep save-import and browser checks current; if AI Lab work resumes, evaluate reliability separately from speed and test deployments and tokens as a separate task. The [independent-seed benchmark](benchmarks/README.md#independent-seed-replication) is complete and did not change the live autopilot.

Longer-term ideas, not commitments: mobile and accessibility polish, profiling before moving AI training off the main thread, and additional progression or community features. Share feedback in [GitHub Issues](https://github.com/oliverlaudan-ops/AI-Idle/issues).
