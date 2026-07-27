# GitHub workflow example · GitHub 工作流程範例

[`contract-guard.yml`](contract-guard.yml) shows how to run the Action on every
pull request that touches your data files.

Key points:

- `permissions: contents: read` — the Action needs nothing more. No `contents: write`,
  no `GITHUB_TOKEN`, no network access.
- Breaking changes fail the check (`fail-on: breaking`) and appear as inline
  annotations plus a Step Summary.
- Point `paths` at your data and `contract` at your contract file.

The Action never uploads your data and never prints raw values.
