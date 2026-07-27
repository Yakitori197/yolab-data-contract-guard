# 文件中心 · Documentation

YoLab Data Contract Guard 的完整文件索引。專案本身的介紹、快速開始與範例請見根目錄的
[README.md](../README.md)；本目錄收錄各主題的深入說明。

## 依角色導覽 · By role

### 使用者 · Users（要在 CLI 或 CI 使用本工具）

- [CLI 使用說明](./cli.md) — 指令、選項、exit code、輸出約定。
- [Contract 格式](./contract-format.md) — YAML 欄位、型別相容性規則。
- [GitHub Action](./github-action.md) — inputs／outputs、行為、權限、runtime。
- [Findings 與報告](./findings-and-reports.md) — 穩定的 finding code 清單、severity、`fail-on` 判斷、text／markdown／json 格式。
- [限制與效能](./limits-and-performance.md) — 預設資源上限、串流方式、大型資料建議。
- [疑難排解](./troubleshooting.md) — 常見錯誤與 exit code 1／2 的處理。

### 貢獻者 · Contributors（要修改程式或文件）

- [開發指南](./development.md) — 前置需求、安裝、lint／typecheck／test／build／pack。
- [測試說明](./testing.md) — 測試分類、fixtures 與 examples 差異、覆蓋率目標、CI／CodeQL。
- [技術架構](./architecture.md) — 資料流、模組邊界、各資料夾責任。
- 根目錄：[CONTRIBUTING.md](../CONTRIBUTING.md)、[CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md)。

### 維護者 · Maintainers（要發布或管理相依）

- [相依套件](./dependencies.md) — 每個 direct 相依的用途、執行期／建置期、授權、overrides、稽核政策。
- [發布流程](./release-process.md) — 手動發布 npm／Marketplace 的建議步驟（目前刻意不自動發布）。
- [技術架構](./architecture.md) — Action bundle 與 npm CLI 兩條不同的發布路徑。

### 安全審查者 · Security reviewers

- [安全模型](./security-model.md) — 威脅面與對策、資料流、ReDoS 的線性時間保證、供應鏈。
- [限制與效能](./limits-and-performance.md) — fail-closed 行為與資源上限。
- 根目錄：[SECURITY.md](../SECURITY.md)（漏洞回報）、[PRIVACY.md](../PRIVACY.md)（不輸出原始資料的理由）。

## 根目錄標準文件 · Standard root files

| 檔案 | 內容 |
| --- | --- |
| [README.md](../README.md) | 專案介紹、快速開始、功能總覽。 |
| [LICENSE](../LICENSE) | MIT 授權條款。 |
| [CHANGELOG.md](../CHANGELOG.md) | 變更紀錄（Keep a Changelog）。 |
| [SECURITY.md](../SECURITY.md) | 安全政策與漏洞回報。 |
| [PRIVACY.md](../PRIVACY.md) | 隱私說明。 |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | 貢獻指南。 |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | 行為準則。 |

## 一句話定位 · What this tool is

偵測 CSV／JSON／NDJSON 資料檔的 **schema drift 與 breaking change**，可作為 CLI 或 GitHub Action；
全程在本機／runner 內執行，**不上傳資料、不呼叫外部 API、不需要 Token**，報告只含 schema／位置／計數／分類，
**不含原始資料值**。
