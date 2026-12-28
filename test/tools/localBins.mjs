import fs from 'fs'
import path from 'path'


/**
 * 測試用: 以本機鏡像(bin/之切割zip分片, 結構<鏡像>/<套件>/<sha256>/<name>)離線供應ffmpeg.exe, 快取放於測試暫存夾, 不連外網、不寫套件根之bin-cache/
 *
 * setup設定環境變數W_BIN_CACHE、W_BIN_MIRROR、W_BIN_OFFLINE並攔截全域fetch(記錄後拋錯), teardown還原並刪除暫存夾
 *
 * @param {String} name 輸入暫存夾名稱字串, 位於test/_tmp/之下, 各測試檔不可相同(測試檔平行執行)
 * @returns {Object} 回傳物件, 含fdt(暫存夾)、netCalls(被攔截之網址)、fpCacheOf(快取夾)=>(該快取夾內ffmpeg.exe之路徑)、setup、teardown
 */
function localBins(name) {
    let fdt = path.resolve('./test/_tmp', name)
    let manifest = JSON.parse(fs.readFileSync('bin/manifest.json', 'utf8'))
    let keys = ['W_BIN_CACHE', 'W_BIN_MIRROR', 'W_BIN_OFFLINE']
    let bak = {}
    let fetchBak = null
    let netCalls = []

    //fpCacheOf, 快取夾內ffmpeg.exe之應在位置
    let fpCacheOf = (fdCache = path.join(fdt, 'cache')) => {
        return path.join(fdCache, manifest.pkg, manifest.files[0].extract.sha256, 'ffmpeg.exe')
    }

    let setup = () => {
        fs.rmSync(fdt, { recursive: true, force: true })
        for (let p of manifest.files[0].parts) {
            let fd = path.join(fdt, 'mirror', manifest.pkg, p.sha256)
            fs.mkdirSync(fd, { recursive: true })
            fs.copyFileSync(p.path, path.join(fd, path.posix.basename(p.path)))
        }
        for (let k of keys) {
            bak[k] = process.env[k]
        }
        process.env.W_BIN_CACHE = path.join(fdt, 'cache')
        process.env.W_BIN_MIRROR = path.join(fdt, 'mirror')
        process.env.W_BIN_OFFLINE = '1'
        fetchBak = globalThis.fetch
        globalThis.fetch = (url) => {
            netCalls.push(String(url))
            throw new Error(`network access is forbidden in tests: ${url}`)
        }
    }

    let teardown = () => {
        if (fetchBak !== null) {
            globalThis.fetch = fetchBak
            for (let k of keys) {
                if (bak[k] === undefined) {
                    delete process.env[k]
                }
                else {
                    process.env[k] = bak[k]
                }
            }
        }
        fs.rmSync(fdt, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    }

    return { fdt, netCalls, fpCacheOf, setup, teardown }
}


export default localBins
