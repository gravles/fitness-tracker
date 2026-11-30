# Changelog routine state

A scheduled routine reviews changes merged since its last run, updates
`CHANGELOG.md`, `README.md`, the in-app Help page and Changelog modal, and
bumps the What's New splash (`src/components/WhatsNewModal.tsx`,
`APP_VERSION`) when a release is significant.

The next run should review `<last-reviewed-commit>..origin/main`.

| Run date   | Last reviewed commit | Result |
|------------|----------------------|--------|
| 2026-05-24 | `e481bf4`            | v2.0.0 changelog + What's New splash |
| 2026-11-30 | `143de2b`            | v3.0.0 "Kinetic" changelog, docs, What's New splash bumped to 3.0 |
