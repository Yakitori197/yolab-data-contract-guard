# 發布流程（草案）· Release process (draft)

回到 [文件中心](./README.md)。相關：[技術架構](./architecture.md)（兩條發布路徑）、[相依套件](./dependencies.md)。

> ⚠️ 本專案**目前刻意不提供會自動發布 npm 或 GitHub Marketplace 的 workflow**，
> 以免誤發布。以下為未來手動發布的建議步驟；請在確認要正式發布時再據此建立對應流程。

## 前置檢查

```bash
npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm run build          # 產生 lib/（CLI）與 dist/index.cjs（Action bundle）
npm pack --dry-run     # 確認只包含必要公開檔案
node scripts/smoke-packed-cli.mjs   # 實際安裝 .tgz 並執行安裝後的指令
git status --porcelain -- dist/     # 必須為空：已提交的 bundle 與重建結果一致
npm audit
npm audit --omit=dev
```

- 確認 `dist/index.cjs` 為最新（Action 使用者透過 `uses:` 取得的是版本控制中的 bundle）；CI 的 verify job 會在 Ubuntu 上自動比對。
- 建立 tag 前，README、docs/github-action.md 與 examples/ 中的 `@main` 改為對應版本（例如 `@v1`）。
- 確認 `CHANGELOG.md` 已從 `Unreleased` 整理出對應版本。
- 確認 Marketplace 名稱（`action.yml` 的 `name`）在 GitHub Marketplace 上唯一。

## npm 發布（手動）

```bash
npm version <patch|minor|major>
npm publish --access public   # 需已登入且具權限
```

## GitHub Action / Marketplace（手動）

1. 將 `dist/` 與 `action.yml` commit 進版本控制。
2. 建立 tag（例如 `v1`、`v1.0.0`）。
3. 建立 Release，並視需要在 Release UI 勾選「Publish this Action to the GitHub Marketplace」。

## 版本標籤建議

- 提供可移動的主版本標籤（`v1`）指向最新的 `v1.x.y`，方便使用者以 `@v1` 釘住。
