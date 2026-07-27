# 隱私政策 · Privacy Policy

**您的資料不會離開您的機器或 GitHub Actions runner。**
Your data never leaves your machine or your GitHub Actions runner.

## 如何處理資料 · How data is handled

- **完全本機處理**：所有解析與分析都在您執行的環境內完成，不會上傳、傳送或複製到任何伺服器，也不呼叫任何外部 API。
- **不需要帳號或 Token**：沒有登入、沒有後端、沒有 GitHub Token 需求。
- **不追蹤**：沒有 Analytics、遙測或第三方腳本。

## 報告內容 · What reports contain

報告（terminal／Markdown／JSON）與 GitHub annotation **只包含**：

- 資料集名稱、欄位名稱、欄位索引與位置資訊；
- 型別、計數、比例等統計數字；
- drift／違規的分類（breaking／warning／info）與規則代碼。

報告**不包含**：

- 原始資料 rows 或任何 cell 的實際值；
- `allowedValues`、`pattern`、`min`／`max` 等違規的**實際值**（只回報違規筆數）；
- 電腦上的絕對路徑或環境變數。

## 為什麼不輸出原始資料 · Why no raw values

資料契約檢查常在 CI 日誌、PR annotation 與 Step Summary 中執行，而這些位置可能被廣泛存取。
若把原始資料值印出來，等於把潛在的個人資料或商業機密散佈到日誌裡。
因此本工具**刻意只回報「哪裡、幾筆、屬於哪一類」**，而不回報「值是什麼」。

## 示範資料 · Demo data

`examples/` 與 `fixtures/` 內的所有檔案皆為**完全虛構的合成資料**，
不含真實姓名、Email、電話、公司資料、Token、路徑或連線字串。
