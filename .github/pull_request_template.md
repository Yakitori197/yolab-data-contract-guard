## 摘要 · Summary
<!-- 這個 PR 做了什麼？為什麼？ -->

## 變更類型 · Type of change
- [ ] 🐛 修正錯誤 Bug fix
- [ ] ✨ 新功能 Feature
- [ ] 🩺 新增／調整 drift／validation 規則
- [ ] ♻️ 重構 Refactor
- [ ] 📝 文件 Docs

## 檢查清單 · Checklist
- [ ] `npm run lint` 通過
- [ ] `npm run typecheck` 通過
- [ ] `npm test` / `npm run test:coverage` 通過（核心覆蓋率 ≥ 90%）
- [ ] `npm run build` 通過（含 Action bundle）
- [ ] `npm pack --dry-run` 內容正確
- [ ] `npm audit` 與 `npm audit --omit=dev` 皆為 0
- [ ] 未輸出原始資料值、絕對路徑或環境變數
- [ ] 未使用 `eval`／`Function`；未執行 contract 內容
- [ ] 使用者衍生字串皆經逸出（ANSI／Markdown／workflow command）
- [ ] 若行為改變，已更新 `docs/` 與 README
- [ ] 未包含任何真實或敏感資料（fixtures/examples 皆為合成）

## 相關 Issue · Related issues
<!-- 例如 Closes #123 -->
