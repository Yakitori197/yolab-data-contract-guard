# 貢獻指南 · Contributing

歡迎貢獻！本專案是 [YoLab 軟體開發工作室](https://yakitori197.github.io/YoLab/) 的開源工具。

## 開發流程 · Development

需求：Node.js ≥ 22。

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
npm pack --dry-run
```

送出 Pull Request 前，請確保上述檢查全部通過，並填寫 PR 範本。

## 設計原則 · Principles

- **隱私優先**：任何變更都不得上傳資料、呼叫外部 API，或在報告／日誌輸出原始資料值、絕對路徑或環境變數。
- **核心與 adapter 分離**：分析邏輯放在 `src/core/`（不依賴 `process`、GitHub context 或 `console`）；CLI 與 Action 只是 adapter。
- **確定且保守的推論**：型別推論不使用 AI 或亂數，相同輸入必得相同結果。
- **型別安全**：TypeScript strict；避免 `any`，必要例外需加註解。
- **安全輸出**：所有使用者衍生字串都要經過對應逸出；不使用 `eval`／`Function`；不執行 contract 內容。
- **文件同步**：程式行為改變時，請一併更新 `docs/` 與 README。

## 新增一條 drift／validation 規則

1. 在對應的 `src/core/drift` 或 `src/core/validation` 加入規則，產生帶有穩定 `code`、`severity`、`category`、位置與計數的 finding（**不得包含原始值**）。
2. 在 `tests/` 加入涵蓋「會觸發」與「不會觸發」的測試。
3. 更新 `docs/contract-format.md` 或 README 的說明。

## Commit 訊息

建議採用 [Conventional Commits](https://www.conventionalcommits.org/)（`feat:`、`fix:`、`docs:`、`test:`、`refactor:`）。

## 示範資料

所有 fixtures／examples 必須是**完全虛構的合成資料**，不得包含真實姓名、Email、電話、公司資料、Token、路徑或連線字串。

## 行為準則

請遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
