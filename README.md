# w-ffmpeg
A wrapper for ffmpeg.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-ffmpeg.svg?style=flat)](https://npmjs.org/package/w-ffmpeg) 
[![license](https://img.shields.io/npm/l/w-ffmpeg.svg?style=flat)](https://npmjs.org/package/w-ffmpeg) 
[![npm download](https://img.shields.io/npm/dt/w-ffmpeg.svg)](https://npmjs.org/package/w-ffmpeg) 
[![npm download](https://img.shields.io/npm/dm/w-ffmpeg.svg)](https://npmjs.org/package/w-ffmpeg) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-ffmpeg.svg)](https://www.jsdelivr.com/package/npm/w-ffmpeg)

## 定位
包裝ffmpeg執行檔之影音轉換工具

## 何時用 / 不適用
- 適用:在Windows上以ffmpeg參數做影音轉檔、抽取音訊等
- 適用:不另外安裝ffmpeg,首次使用時取得釘選版本並校驗(亦可用鏡像離線提供,見〈外部執行檔〉)
- 不適用:非Windows平台
- 不適用:下載網站之影音串流請用`w-dwload-dlp`;網頁播放音訊請用`w-howler`或`w-audioplayer-vue`

## API 一覽
<!-- wpt:api:start files=WFfmpeg.mjs -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WFfmpeg | args, [opt], [opt.cwd], [opt.cbStdout], [opt.cbStderr], [opt.timeout], [opt.codeCmd], [opt.mode], [opt.debug], [opt.funLog] | 調用ffmpeg，傳入參數交由套件自帶的ffmpeg.exe執行，只能用於Windows作業系統 |

<!-- wpt:api:end -->

## Core
> `w-ffmpeg` should run in `Windows`.

> The ffmpeg.exe file is too large and is stored in this repository as split zip files (`bin/ffmpeg.zip.001`~`.005`), which are not part of the npm package. On first use they are downloaded, verified against `bin/manifest.json` (SHA-256 and size), assembled and extracted into a cache folder; see [External executable](#外部執行檔).

## Installation

### Using npm(ES6 module):
```alias
npm i w-ffmpeg
```

#### Example:
> **Link:** [[dev source code](https://github.com/yuda-lyu/w-ffmpeg/blob/master/g.mjs)]
```alias
import fs from 'fs'
import WFfmpeg from 'w-ffmpeg/src/WFfmpeg.mjs'

async function test() {

    //fpIn, 輸入視訊檔, 改為自己的檔案
    let fpIn = './input.mp4'

    //fpOut, 輸出音訊檔
    let fpOut = './output.mp3'

    //args, 自input.mp4提取音訊輸出為output.mp3 (-y覆蓋既有檔, -vn去除視訊軌)
    let args = ['-y', '-i', fpIn, '-vn', fpOut]

    //cbStdout
    let cbStdout = (msg) => {
        console.log(msg)
    }

    //cbStderr, ffmpeg的轉檔進度與資訊預設輸出至stderr
    let cbStderr = (msg) => {
        console.log(msg)
    }

    //WFfmpeg
    await WFfmpeg(args, { cbStdout, cbStderr })

    //len, 輸出檔之位元組數, 依輸入檔而異
    let len = fs.statSync(fpOut).size
    console.log('len', len)

    console.log('done')
}
test()
    .catch((err) => {
        console.log('catch', err)
    })
// len 65102
// done
```

## 用法

首次使用時下載`ffmpeg.exe`(須可連GitHub;離線見〈外部執行檔〉).取自`g.mjs`之精簡,`./input.mp4`改為實際之輸入檔:

```alias
import WFfmpeg from 'w-ffmpeg'

//自input.mp4抽取音訊為output.mp3 (-y覆蓋既有檔, -vn去除視訊軌)
await WFfmpeg(['-y', '-i', './input.mp4', '-vn', './output.mp3'])
console.log('done')
```

- 輸出檔可能已存在時,`args` 給 `-y`(覆寫)或 `-n`(保留既有檔,不轉檔,仍為 resolve).兩者皆未給而輸出檔已存在者不寫檔,以 `the output file already exists and was not written: …` reject.有多個輸出檔,或 `-loglevel` 給 `quiet`、`panic` 者,請一律明給其一:`quiet`、`panic` 而有 `-nostdin`(陣列者自動加上)時 ffmpeg 沒有任何輸出,`args` 為字串者不判定是否寫入,為陣列者只看末個參數(輸出檔不在末個者看不出),皆可能未寫檔而 resolve 空字串.
- 兩者皆未給、`args` 為陣列而 ffmpeg 沒有任何輸出時,以末個參數之檔案於執行前後有無改變判定是否寫入.該檔被占用或無權限而讀不到其狀態者重試約 1 秒,仍讀不到即以 `the output file can not be checked, so whether it was written is unknown: …` reject(檔案可能已寫入);明給 `-y` 或 `-n` 者不作此判定.
- `args` 為陣列時一個元素為一個參數,元素為字串或有限數字;`opt.mode` 為 `'exec'` 時元素不可含換行.不含 `-stdin`、`-nostdin` 者自動於最前面加上 `-nostdin`,ffmpeg 不會停下來等待回答.
- `args` 為字串時不會拆成多個參數,只有一個參數時才適用(如 `'-version'`).含空白之字串須明給 `opt.mode` 為 `'exec'`,視為自組之命令列而原樣執行,不自動加 `-nostdin`.
- 有沒有給 `-y`、`-n`、`-stdin`、`-nostdin`,以整個參數判定.命令列之雙引號內之文字是該參數之一部分,`-i "my -y clip.mp4"` 不算給了 `-y`;整個參數以引號包住者(`"-y"`)算.選項之值恰為這些文字時(例如檔名就叫 `-y`)會被當成旗標,檔名請寫成 `./-y`.
- `args` 內之相對路徑依呼叫當下之工作目錄,首次取得 `ffmpeg.exe` 之期間呼叫端切換工作目錄不影響讀寫何處.要以別的資料夾為基準者給 `opt.cwd`(ffmpeg 子程序之工作目錄;相對者依呼叫當下之工作目錄,不存在或非資料夾者以 `spawn[ENOENT]:\ninvalid cwd: must be an existing folder` reject).
- `opt.mode` 預設為 `'spawn'`.`'exec'` 經由命令直譯器執行,引數含特殊字元者用預設之 `'spawn'`.`'exec'` 與 `'execFile'` 有輸出上限,stdout 或 stderr 任一超過 1 MB 時 ffmpeg 會被中止而 reject,長時間轉檔用預設之 `'spawn'`.
- `opt.timeout`(毫秒)須大於 0 且不大於 2147483647(約 24.8 天),超出者視為無效而不限制.只計 ffmpeg 之執行.首次取得 `ffmpeg.exe`(下載、校驗、解壓)另有自己之時限,可先呼叫 `WFfmpeg.ensureBins()` 完成.
- `args` 與 `opt` 於呼叫當下取用,之後改動不影響該次執行.`opt` 只讀一般物件之自有屬性,無效或無法讀取之鍵用預設;給 `opt.debug` 為 `true` 時,`timeout`、`codeCmd`、`mode`、`cwd` 無效者輸出警告(`opt.funLog` 可換輸出函數).讀取時拋錯之 `timeout`、`codeCmd` 視為未給,不警告;`mode`、`cwd` 者警告.`codeCmd` 為空字串視為未給.

## Breaking changes

晚於 1.0.99 之版本:

| 項目 | 改前 | 改後 | 使用端怎麼改 |
| --- | --- | --- | --- |
| 陣列 `args` 未給 `-y` 與 `-n`、ffmpeg 沒有任何輸出(`-loglevel` 為 `quiet`、`panic`),而末個參數之檔案被占用或無權限致讀不到其狀態 | resolve 空字串 | 重試約 1 秒;讀到者照常判定,仍讀不到者以 `the output file can not be checked, so whether it was written is unknown: …` reject | 要覆寫者給 `-y`,要保留既有檔者給 `-n` |
| 取不到 `ffmpeg.exe`,而錯誤沒有訊息或不是 Error | 說明為空、`undefined` 或 `[object Object]` | 取其原因、各項錯誤或內容之文字;皆無者為 `unknown error` | 不需改動 |

晚於 1.0.98 之版本:

| 項目 | 改前 | 改後 | 使用端怎麼改 |
| --- | --- | --- | --- |
| `args` 內之相對路徑,而取得 `ffmpeg.exe` 期間呼叫端切換工作目錄 | 依 ffmpeg 啟動當時之工作目錄 | 依呼叫當下之工作目錄 | 要以別的資料夾為基準者給 `opt.cwd` |
| 給了 `opt.cwd` | 不採用 | 作為 ffmpeg 子程序之工作目錄;不存在或非資料夾者以 `spawn[ENOENT]:\ninvalid cwd: must be an existing folder` reject | 不以此鍵夾帶他物;給則須為既有資料夾 |
| 取不到 `ffmpeg.exe` 之 reject 字串含多行說明者(如下載回應錯誤、大小不符) | 說明含換行 | 併為一行,文字不變 | 需逐行判讀者改用 `WFfmpeg.ensureBins()` 之 Error |
| `args` 為代理物件,而讀取長度與屬性描述子皆回報同一不實值,或列舉鍵時回報超出長度之索引 | 以 `invalid args: …` reject | 依讀到之長度取用 | 改傳一般陣列 |

晚於 1.0.97 之版本:

| 項目 | 改前 | 改後 | 使用端怎麼改 |
| --- | --- | --- | --- |
| 字串 `args`(`opt.mode` 為 `'exec'`)之引號內有 `-y` 或 `-n` 字樣,如 `-i "my -y clip.mp4"` | 當成給了該旗標,輸出檔已存在而未寫入者仍 resolve | 不算給了旗標,輸出檔已存在而未寫入者以 `the output file already exists and was not written: …` reject | 要覆寫或保留既有檔者,另外給 `-y` 或 `-n` |
| 不含 `-nostdin` 之字串 `args`(`opt.mode` 為 `'exec'`),或含 `-stdin` 之陣列,未給 `-y` 與 `-n` 而輸出檔已存在 | 不寫檔;依 wsemi 之版本為 resolve,或停下來等待回答 | 不寫檔,以 `the output file already exists and was not written: …` reject | 要覆寫者給 `-y`,要保留既有檔者給 `-n` |
| 字串 `args`(`opt.mode` 為 `'exec'`)中以引號包住之 `"-y"`、`"-n"` | 不算給了旗標,`"-n"` 而輸出檔已存在者 reject | 算給了旗標,`"-n"` 而輸出檔已存在者 resolve | 不需改動 |
| 陣列之 `args` 而 `opt.mode` 為 `'exec'`,元素含換行 | 取得執行檔後才以 `invalid args[索引]: …` reject,索引含自動加上之 `-nostdin` | 取得執行檔前以 `invalid args[索引]: must not contain a line break in exec mode` reject,索引為所給陣列者 | 改用預設之 `opt.mode` |
| `args` 為回報不實 `length` 之代理物件 | 依其回報之長度取用,少報者少傳參數 | 以 `invalid args: must be a non-empty array or a non-empty string` reject | 改傳一般陣列 |

晚於 1.0.96 之版本:

| 項目 | 改前 | 改後 | 使用端怎麼改 |
| --- | --- | --- | --- |
| 輸出檔已存在,而未給 `-y` 與 `-n` | ffmpeg 停下來等待回答,未給 `opt.timeout` 者不會結束 | 不寫檔,以 `the output file already exists and was not written: …` reject | 要覆寫者給 `-y`,要保留既有檔者給 `-n` |
| 陣列之 `args` 不含 `-stdin`、`-nostdin` | 原樣執行 | 最前面加上 `-nostdin`,輸出文字少 `Press [q] to stop, [?] for help` 一列,輸出檔不變 | 以該列判讀者改看其他列,或明給 `-stdin` |
| 含空白之字串 `args`,而未給 `opt.mode` 為 `'exec'` | 整個字串成為一個引數,由 ffmpeg 回報失敗 | 立即以 `invalid args: must be an array …` reject | 改用陣列,或明給 `opt.mode` 為 `'exec'` |
| 無效之 `args` | 訊息為 `args is not an effective array or string`,部分情形於取得執行檔後才失敗 | 一律於取得執行檔前 reject,訊息為 `invalid args: must be …` 或 `invalid args[索引]: must …` | 以訊息判斷者改比對開頭之 `invalid args` |
| `opt` 之讀取 | 亦採用繼承之屬性與非一般物件(類別實例、陣列等)之屬性;讀取時拋錯者以該錯誤 reject | 只讀一般物件之自有屬性;無法讀取之鍵用預設 | 改傳一般物件,如 `{ timeout: cfg.timeout }` |
| 呼叫後才改動 `args`、`opt` | 可能影響該次執行 | 不影響,以呼叫當下者為準 | 呼叫前即備妥 |

## 外部執行檔

本套件執行時需要下列外部執行檔,不含於 npm 包:

| 檔名 | 用途 | 來源 |
|---|---|---|
| ffmpeg.exe | 影音轉換 | 本套件 GitHub repo 之 `bin/ffmpeg.zip.001`~`.005`(切割 zip,釘選提交;組合後解出 `ffmpeg.exe`) |

- 首次使用到 `WFfmpeg` 時自動下載(或預先呼叫本套件匯出之 `WFfmpeg.ensureBins()`),以 `bin/manifest.json` 所載之 SHA-256 與大小逐一校驗各分割、組合後再校驗、解壓後再校驗,存於 `<套件根>/bin-cache/<sha256>/ffmpeg.exe`;之後自快取取得(亦校驗).安裝時不下載.
- 環境變數:
  - `W_BIN_CACHE=<資料夾>`:快取改放 `<資料夾>/w-ffmpeg/`(套件所在之 `node_modules` 唯讀時使用,多套件可共用同一資料夾).
  - `W_BIN_MIRROR=<資料夾或 http(s) 網址>`:內網鏡像,先找鏡像再連 GitHub;結構為 `<鏡像>/w-ffmpeg/<sha256>/<檔名>`(最終檔 `ffmpeg.exe` 或各分割檔 `ffmpeg.zip.001`~`.005` 皆可).鏡像之檔同樣以清單校驗,不符即不用.
  - `W_BIN_OFFLINE=1`:不連 GitHub,只用快取與鏡像(鏡像為網址時仍會連到該鏡像);缺檔時 reject 帶 `code === 'E_OFFLINE_MISSING'` 之錯誤,其訊息只列缺哪個檔(檔名)與準備方法,不帶路徑與 sha256;缺檔之 sha256、大小、應放之位置(`cachePath` 為快取內之完整路徑,有設鏡像時另有 `mirrorPath`)、各分割檔之位置與來源網址在錯誤物件之 `err.missing[]`(見下).
- 離線部署:
  1. 在可連網之電腦設 `W_BIN_CACHE=<空資料夾>`,呼叫 `WFfmpeg.ensureBins()` 一次(或使用到 `WFfmpeg` 一次).
  2. 把該資料夾整個帶到內網電腦,設 `W_BIN_MIRROR=<該資料夾>`(全離線時另設 `W_BIN_OFFLINE=1`).
- 離線缺檔時之放置位置自 `err.missing[]` 讀取(`WFfmpeg.ensureBins()` reject 之 Error 帶 `code` 與 `missing`):
  ```js
  import WFfmpeg from 'w-ffmpeg'

  try {
      await WFfmpeg.ensureBins()
  }
  catch (err) {
      if (err.code === 'E_OFFLINE_MISSING') {
          //err.missing[0]: { name, sha256, size, cachePath, mirrorPath, url, member, parts: [{ name, sha256, size, url, mirrorPath }], ... }
          //把 ffmpeg.exe 放在 cachePath,或把各分割檔放在 parts[].mirrorPath(未設鏡像時 mirrorPath 為 null)
          console.log(err.missing)
      }
  }
  ```
- 取不到 `ffmpeg.exe` 時,`WFfmpeg` 以字串 reject(維持既有型態),內容為 `[錯誤碼] 說明`(如 `[E_OFFLINE_MISSING]`、`[E_HASH_MISMATCH]`);離線缺檔(`E_OFFLINE_MISSING`)之字串只含檔名與固定說明(離線準備請呼叫 `ensureBins()` 並讀 `err.missing[]` 取得放置位置),不帶路徑與 sha256.`WFfmpeg.ensureBins()` 則 reject 帶 `code` 與 `missing` 之 Error.
- 舊的 `w-ffmpeg/src/autoDownloadFiles.mjs` 保留為相容用之薄包裝(`@deprecated`,改用 `ensureBins`);`ffmpeg.exe` 不再位於 `src/`,依舊路徑查找者請改用 `WFfmpeg.ensureBins()` 取得路徑.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-ffmpeg/global.html).
