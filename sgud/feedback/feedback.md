# 回饋

本檔記錄任務中發現之他套件、全域技能、全域設定之調整建議(只是紀錄與提案,實際修改走全域設定 §5.2、§13,不在本套件自行改).一條一列:日期、類別、對象、內容、依據.

| 日期 | 類別 | 對象 | 內容 | 依據 |
| --- | --- | --- | --- | --- |
| 2026-11-18 | 自有套件 | wsemi(`fsEnsureBins`) | `E_OFFLINE_MISSING` 之訊息固定句指向「this error 之 `missing` 欄位」(`the ... are in the missing field of this error`、`put each file at the cachePath or mirrorPath of the missing field of this error`);以字串 reject 之使用端(本套件之 `WFfmpeg`、以及另一套 `WKriging`)轉述該訊息時,字串並無 `missing` 欄位,指引落空,故各自寫了一份 `rejectOfBins`(離線缺檔改為檔名＋固定說明「呼叫 `ensureBins()` 並讀 `err.missing[]`」).建議 wsemi 提供共用輔助(如 `fsEnsureBinsStr(err)` 回傳字串型態之 `[code] 說明`),使各套件不再各寫一份、說明用語一致 | `src/WFfmpeg.mjs` `rejectOfBins`;`test/api-ensureBins.test.mjs` 之 WFfmpeg 字串案 |
| 2026-11-18 | 全域技能 | role-coder-for-test(§5 執行) | 自編 mocha 指令時,`--cwd <目錄>` 等 mocha 不認得之旗標會被當成測試檔路徑:曾把 `--cwd` 放在 `quiet-run` 之 `--` 之後,mocha 把整個套件根當 spec 目錄,載入並執行根目錄之 `g*.mjs` 腳本(寫出 `ztest.png`、經 `ensureBins` 連網取檔、啟動錄製腳本),雖已清理仍屬副作用.建議於 §5 補一句:跑他處套件之測試以 `quiet-run` 之 `--cwd`(置於 `--` 之前)或 `npm --prefix`,不自行在 mocha 指令後附旗標 | 本輪 eb1 之誤跑紀錄(誤跑之 log 為 `tmp/quiet-run/…-eb1.log`,已清除;事後已刪其產物) |
| 2026-12-29 | 自有套件 | wsemi(`execProcess`) | #3 `mode` 為 `exec` 而引數為陣列時,只對含空白之元素加雙引號,其餘由命令直譯器解讀,程式收到之引數與 `spawn` 不同.涉及之字元:`&`、`\|`、`^`、`<`、`>`、`%名稱%`(元素含空白時亦同)、換行、雙引號、空字串之元素、含空白而以反斜線結尾之元素;執行檔路徑含 `&` 而無空白者起不來.最小例(`p.mjs` 印出 `process.argv.slice(2)` 之 JSON):`execProcess(process.execPath, ['p.mjs', 'a^b'], { mode: 'exec' })` 得 `["ab"]`,`mode` 為 `spawn` 得 `["a^b"]`;`['p.mjs', 'x', '', 'y']` 得 `["x","y"]`,`spawn` 得 `["x","","y"]`.建議補齊引用規則,或於 JSDoc 與 README 之 `mode` 說明補「`exec` 經由命令直譯器執行,引數含特殊字元者用預設之 `spawn`」 | wsemi 1.9.129,Windows 11 實測:13 種元素於 `spawn` 全部原樣收到,`exec` 有 11 種不同(`a&b c` 之類含空白而帶 `&` 者與括號相同) |
| 2026-12-29 | 自有套件 | wsemi(`execProcess`) | #4 `mode` 為 `exec`、`execFile` 時,stdout 或 stderr 任一超過 1 MB(各自計算,非合計)即中止子行程,reject 為 `code[null]` 加已收之輸出,看不出是輸出過多.建議 JSDoc 寫明上限為各串流 1 MB,並於訊息寫出原因 | 實測:stderr 700,000 加 stdout 700,000 位元組 resolve;單一串流 1,100,000 位元組 reject `code[null]`;`spawn` 無此限 |
| 2026-12-29 | 自有套件 | wsemi(`execProcess`) | #5 子行程之標準輸入為不關閉之管線,會停下來詢問之程式不會結束(未給 `timeout` 時).本套件以 ffmpeg 自己之 `-nostdin` 避開;建議於 JSDoc 寫明此行為,使包裝其他互動式程式者知道要自行關閉詢問 | 本套件 R-EXISTS-01;ffmpeg 遇輸出檔已存在而未給 `-y`、`-n` 時停在詢問,至 `timeout` 才結束 |
| 2026-12-29 | 自有套件 | wsemi(`fsEnsureBins`) | #6 環境變數 `W_BIN_CACHE` 之首尾空白先去除才檢測,`opt.cacheDir` 帶尾端空白則以 `E_ARG` 拒收,同一路徑兩種給法結果不同.建議統一,或於說明寫明 | wsemi 1.9.129 實測:`W_BIN_CACHE` 帶尾端空白得 `E_OFFLINE_MISSING` 且 `cachePath` 已無空白;`cacheDir` 同值得 `E_ARG` |
| 2026-12-29 | 自有套件 | wsemi(`fsEnsureBins`) | #7 `mirror` 為 http(s) 網址而含反斜線、中文或空白時,`err.missing[].mirrorPath` 照原字串組成,與實際請求之網址(經 URL 正規化)不一致.建議以正規化後之網址組成 | wsemi 1.9.129 實測:`mirror` 為 `http://127.0.0.1:8080/mirror\中文 區` 時 `mirrorPath` 仍含反斜線、中文與空白 |
| 2026-12-31 | 自有套件 | wsemi(`execProcess`) | #8 建議提供「把命令列字串拆成引數」之公開函數(雙引號、引號前之反斜線,依 Windows 程式收到引數之規則).使用端以字串給 `args` 而須判定有無某旗標時需要;現各自寫最小版本 | 本套件 `src/WFfmpeg.mjs` 之 `splitCmd`(規則帳本 R-EXISTS-01);wsemi 1.9.132 之 `src/` 無此類函數 |
| 2026-12-31 | 自有套件 | wsemi(`_arrayLength.mjs`) | #9 建議把陣列長度是否可信之判定(`isArrayLengthOk`、`readLength`)改為公開函數.先於 `execProcess` 檢測 `args` 之使用端須採相同判準,而內部檔不得匯入,只能另寫一份 | 本套件 `src/WFfmpeg.mjs` 之 `isLengthOk`(R-INPUT-01 規則 7) |
| 2026-12-31 | 自有套件 | wsemi(`execProcess`) | #3 之結果:wsemi 1.9.132 已對 `exec` 之陣列元素加引號(含空字串、特殊字元、尾端反斜線),換行者以固定訊息 reject;本套件只餘 `%名稱%` 仍由命令直譯器解讀之說明,無待辦 | wsemi 1.9.132 之 `execProcess` JSDoc;`test/unit-WFfmpegInput.test.mjs`〈空字串引數於三種模式皆保留〉 |
| 2026-12-31 | 處置 | #5 | 已修:wsemi 1.9.131 起於啟動後即關閉子行程之標準輸入;本套件另判讀 ffmpeg 准許詢問時之訊息(R-EXISTS-01) | `src/WFfmpeg.mjs` 之 `hasExistsMsg` |
| 2026-12-31 | 處置 | #8、#9 | 主控:目前各只有本套件一處使用,不公開;已記入主控之共用函數候選,另有套件需要時再議 | － |
| 2027-01-01 | 處置 | #9 | wsemi 1.9.134 起公開 `arrLength`,本套件已改用並移除自寫之 `isLengthOk` | `src/WFfmpeg.mjs` 之 `readArgs`;`sgud/rule/rulebook.md` R-INPUT-01 規則 7 |
| 2027-01-01 | 自有套件 | wsemi(`fsEnsureBins` 之 `rejectText`) | #10 低。多行之說明(`E_HTTP`、`E_SIZE_MISMATCH` 之提示列)併為一行,呼叫端轉交字串時分行資訊消失.建議保留換行,或另供多行版本.本套件照用(文字內容不變) | `src/rejectOfBins.mjs`;`test/unit-rejectOfBins.test.mjs` |
| 2027-01-01 | 處置 | #10 | 不採:`rejectText` 供放進單列訊息;要分行說明者讀 `WFfmpeg.ensureBins()` 所拒絕之 Error | README〈Breaking changes〉 |
| 2027-01-02 | 處置 | #11 | 已修(晚於 1.0.99):取末個引數之狀態時,讀不到(被占用、無權限)與不存在分開,重試後仍不明即 reject;取不到 `ffmpeg.exe` 之說明改用 wsemi `getErrorMessage` | `src/WFfmpeg.mjs` 之 `fileStamp`、`readStamp`;`src/rejectOfBins.mjs`;帳本 R-EXISTS-01、R-REJECT-01 |
