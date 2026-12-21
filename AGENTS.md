# Vehicle Manager working agreements

Keep names concise and task-specific without a codex label. Use [the documentation index](docs/README.md) and keep the root README short. Preserve existing work, accounts and shared data. Use disposable profiles and simulated shares for tests. Report real Windows endpoint and company SMB acceptance separately.

## Interface

Read [the design contract](docs/design.md) and inspect the nearest sibling workflow before UI changes. Keep the navy engineering identity and bilingual layout. Reuse src/theme.ts, the App ConfigProvider, src/Refined.css and shared Ant Design controls. Extend shared owners for recurring patterns. Preserve control sizes, spacing, action hierarchy, table behavior and keyboard focus. Use library overlay motion and respect reduced motion without layout animation or new runtime dependencies.

Check sibling screens, populated, empty, error and disabled states, keyboard interaction and narrow layouts. Compare geometry across English and Chinese and when opening and closing overlays. Preserve scrollbar reservation and a stable working area. Update the design contract and shared tokens together for intentional system changes.

## Verification and publication

Use [the developer guide](docs/developer-guide.md) and the relevant checks from [Verify](.github/workflows/verify.yml). Run npm run check:version before building because the build synchronizes generated files. Protect other worktrees and user changes.

Follow [the publication and release rules](docs/releases.md) before committing, opening a PR, packaging or publishing. Use English for Git and delivery materials and type(scope) subjects for commits and PRs. Keep package.json as the version source. Use a PR for main. Publish only with explicit authorization from clean synchronized main after all release checks, including the extracted package. Never replace published artifacts or move release tags.
