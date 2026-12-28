import fs from 'fs'
import path from 'path'
import assert from 'assert/strict'
import cp from 'child_process'
import { EventEmitter } from 'events'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import WFfmpeg from '../src/WFfmpeg.mjs'
import localBins from './tools/localBins.mjs'


let MSG_ARGS = 'invalid args: must be a non-empty array or a non-empty string'
let MSG_NUL = 'invalid args: must not contain a NUL character'
let MSG_SPACE = `invalid args: must be an array with one element per argument, or be given with opt.mode 'exec' when it is a string containing whitespace`
let MSG_EXISTS = 'the output file already exists and was not written: give -y to overwrite it, or -n to keep it'


//本檔以替身取代ffmpeg.exe之啟動, 驗交給它之引數、選項與其輸出之判讀(規則帳本R-INPUT-01、R-EXISTS-01); 替身不寫檔、不讀stdin、不受逾時終止, 該三者於WFfmpeg.test.mjs以真的ffmpeg.exe驗
describe('unit-WFfmpegInput (pending on other systems: WFfmpeg only runs on Windows)', function() {
    this.timeout(180000)

    let bins = localBins('unit-WFfmpegInput')
    let bak = { spawn: cp.spawn, exec: cp.exec, execFile: cp.execFile }

    //calls, 各次啟動{ mode, args }, exec者之args為整條指令去掉執行檔路徑後之字串; out, 替身之輸出與離開碼
    let calls = []
    let out = {}

    //mk, 只取代ffmpeg.exe之啟動, 其餘(解壓等)照原函數
    let mk = (mode) => (prog, args, ...rest) => {
        let fpExe = bins.fpCacheOf()
        let s = String(prog)
        if (!s.includes(fpExe)) {
            return bak[mode](prog, args, ...rest)
        }
        calls.push({ mode, args: mode === 'exec' ? s.replace(fpExe, '').replace(/& exit$/, '').trim() : [...args] })
        let r = new EventEmitter()
        r.stdout = new EventEmitter()
        r.stderr = new EventEmitter()
        let { stdout = '', stderr = '', code = 0 } = out
        setImmediate(() => {
            r.stdout.emit('data', Buffer.from(stdout))
            r.stderr.emit('data', Buffer.from(stderr))
            r.emit('close', code)
        })
        return r
    }

    before(function() {
        if (process.platform !== 'win32') {
            this.skip()
        }
        bins.setup()
        for (let k of Object.keys(bak)) {
            cp[k] = mk(k)
        }
    })

    after(function() {
        Object.assign(cp, bak)
        bins.teardown()
    })

    beforeEach(function() {
        calls = []
        out = {}
    })

    //settle, 取得落定結果
    let settle = (p) => p.then((v) => ({ state: 'resolve', msg: v }), (v) => ({ state: 'reject', msg: v }))

    //started, 以指定之args與opt執行, 回傳啟動情形(須恰啟動一次且resolve)
    let started = async (...params) => {
        calls = []
        let r = await settle(WFfmpeg(...params))
        assert.equal(r.state, 'resolve', String(r.msg))
        assert.equal(calls.length, 1)
        return calls[0]
    }

    it('should use the args given at the time of the call (R-INPUT-01)', async function() {
        for (let change of [
            (a) => {
                a[3] = 'other.mp3' //改值
            },
            (a) => {
                a.length = 0 //刪除
            },
            (a) => {
                a.push('-vn', 'more.mp3') //加上
            },
        ]) {
            calls = []
            let args = ['-y', '-i', 'in.mp4', 'out.mp3']
            let p = WFfmpeg(args)
            change(args)
            await p
            assert.deepEqual(calls, [{ mode: 'spawn', args: ['-nostdin', '-y', '-i', 'in.mp4', 'out.mp3'] }])
        }
    })

    it('should use the opt given at the time of the call (R-INPUT-01)', async function() {

        //big5之「中」, 以utf8解碼則為無效字元
        out = { stdout: Buffer.from([0xa4, 0xa4]), stderr: 'err' }

        let mkOpt = (hits, tag) => ({
            cbStdout: (v) => hits.push(`${tag}-out-${v}`),
            cbStderr: (v) => hits.push(`${tag}-err-${v}`),
            codeCmd: tag === 'a' ? 'big5' : 'latin1',
            mode: tag === 'a' ? 'execFile' : 'spawn',
        })

        //改值與刪除: 仍用呼叫當下者
        for (let change of [
            (o, hits) => Object.assign(o, mkOpt(hits, 'b')),
            (o) => {
                for (let k of Object.keys(o)) {
                    delete o[k]
                }
            },
        ]) {
            calls = []
            let hits = []
            let opt = mkOpt(hits, 'a')
            let p = WFfmpeg(['-version'], opt)
            change(opt, hits)
            assert.equal(await p, '中err')
            assert.deepEqual(hits, ['a-out-中', 'a-err-err'])
            assert.deepEqual(calls.map((v) => v.mode), ['execFile'])
        }

        //加上原本沒有之鍵: 不採用
        calls = []
        let hits = []
        let opt = {}
        let p = WFfmpeg(['-version'], opt)
        Object.assign(opt, mkOpt(hits, 'a'))
        let msg = await p
        assert.equal(msg.includes('中'), false)
        assert.deepEqual(hits, [])
        assert.deepEqual(calls.map((v) => v.mode), ['spawn'])

    })

    it('should read each key of opt once and before obtaining ffmpeg.exe (R-INPUT-01)', async function() {
        let kv = { cbStdout: undefined, cbStderr: undefined, timeout: 60000, codeCmd: 'utf8', mode: 'execFile' }
        let reads = []
        let opt = {}
        for (let k of Object.keys(kv)) {
            Object.defineProperty(opt, k, {
                enumerable: true,
                get() {
                    reads.push(k)
                    return kv[k]
                },
            })
        }
        let p = WFfmpeg(['-version'], opt)
        assert.deepEqual([...reads].sort(), Object.keys(kv).sort()) //呼叫返回時即已讀完
        await p
        assert.equal(reads.length, Object.keys(kv).length)
        assert.deepEqual(calls.map((v) => v.mode), ['execFile'])
    })

    it('should only use own properties of a plain opt and take the default for anything else (R-INPUT-01)', async function() {

        //對照: 一般物件之自有屬性採用
        assert.equal((await started(['-version'], { mode: 'execFile' })).mode, 'execFile')

        //非一般物件視為未給
        class Opt {
            mode = 'execFile'
        }
        let revoked = Proxy.revocable({}, {})
        revoked.revoke()
        for (let [name, opt] of [
            ['undefined', undefined],
            ['null', null],
            ['inherited', Object.create({ mode: 'execFile' })],
            ['array', Object.assign([], { mode: 'execFile' })],
            ['class instance', new Opt()],
            ['string', 'execFile'],
            ['revoked proxy', revoked.proxy],
        ]) {
            assert.equal((await started(['-version'], opt)).mode, 'spawn', name)
        }

        //Object.prototype上之同名鍵不採用
        try {
            Object.prototype.mode = 'execFile' // eslint-disable-line no-extend-native
            assert.equal((await started(['-version'], {})).mode, 'spawn')
        }
        finally {
            delete Object.prototype.mode
        }

    })

    it('should take the default for a key that is invalid or can not be read, and still use the other keys (R-INPUT-01)', async function() {
        out = { stdout: 'text' }
        assert.equal((await started(['-version'], { mode: 'shell' })).mode, 'spawn')
        for (let k of ['cbStdout', 'cbStderr', 'timeout', 'codeCmd', 'mode']) {
            let hits = []
            let opt = { cbStdout: (v) => hits.push(v), mode: 'execFile' }
            Object.defineProperty(opt, k, {
                enumerable: true,
                get() {
                    throw new Error('can not read')
                },
            })
            let c = await started(['-version'], opt)
            assert.equal(c.mode, k === 'mode' ? 'spawn' : 'execFile', k)
            assert.deepEqual(hits, k === 'cbStdout' ? [] : ['text'], k)
        }
    })

    it('should warn about an invalid key only when opt.debug is true (R-INPUT-01)', async function() {
        let bad = { timeout: 0, codeCmd: 'not-an-encoding', mode: 'shell' }
        let msgs = []
        let funLog = (msg, info) => msgs.push([msg, info.key])

        getOptReader.resetWarned()
        await started(['-version'], { ...bad, funLog })
        assert.deepEqual(msgs, [])

        await started(['-version'], { ...bad, funLog, debug: true })
        assert.deepEqual(msgs.map((v) => v[1]).sort(), ['mode', 'opt.codeCmd', 'opt.timeout'])
        let m = msgs.find((v) => v[1] === 'mode')[0]
        assert.equal(m, `[w-ffmpeg WFfmpeg] invalid opt.mode: must be one of 'spawn', 'exec', 'execFile', using default 'spawn'`)
        getOptReader.resetWarned()
    })

    it('should reject invalid args with a fixed message before obtaining ffmpeg.exe (R-INPUT-01)', async function() {

        //快取為空而鏡像可用: 若未先檢測, 會解壓而使快取夾出現
        let fdCache = path.join(bins.fdt, 'cache-empty')
        let envBak = process.env.W_BIN_CACHE
        process.env.W_BIN_CACHE = fdCache
        try {
            let revoked = Proxy.revocable([], {})
            revoked.revoke()
            let thrower = Object.defineProperty(['a', 'b'], 1, {
                get() {
                    throw new Error('can not read')
                },
            })
            for (let [name, args, msg] of [
                ['undefined', undefined, MSG_ARGS],
                ['null', null, MSG_ARGS],
                ['number', 123, MSG_ARGS],
                ['object', {}, MSG_ARGS],
                ['empty array', [], MSG_ARGS],
                ['empty string', '', MSG_ARGS],
                ['wrapped string', new String('-version'), MSG_ARGS], // eslint-disable-line no-new-wrappers
                ['fake array', { [Symbol.toStringTag]: 'Array', length: 1, 0: '-version' }, MSG_ARGS],
                ['revoked proxy', revoked.proxy, MSG_ARGS],
                ['element that can not be read', thrower, MSG_ARGS],
                ['null element', [null], 'invalid args[0]: must be a string or a valid number'],
                ['null and string', ['-i', null], 'invalid args[1]: must be a string or a valid number'],
                ['NaN', ['-t', NaN], 'invalid args[1]: must be a string or a valid number'],
                ['Infinity', ['-t', Infinity], 'invalid args[1]: must be a string or a valid number'],
                ['boolean', ['-t', true], 'invalid args[1]: must be a string or a valid number'],
                ['sparse', new Array(2), 'invalid args[0]: must be a string or a valid number'],
                ['NUL in an element', ['-i', 'a\0b'], 'invalid args[1]: must not contain a NUL character'],
                ['NUL in a string', '-ver\0sion', MSG_NUL],
                ['string with a space', '-hide_banner -version', MSG_SPACE],
                ['string with a tab', '-hide_banner\t-version', MSG_SPACE],
            ]) {
                let r = await settle(WFfmpeg(args))
                assert.deepEqual(r, { state: 'reject', msg }, name)
            }

            //含空白之字串只有mode為exec時可用; NUL於各模式皆無效
            for (let mode of ['spawn', 'execFile', 'shell', null]) {
                assert.deepEqual(await settle(WFfmpeg('-hide_banner -version', { mode })), { state: 'reject', msg: MSG_SPACE }, String(mode))
            }
            assert.deepEqual(await settle(WFfmpeg('-hide_banner \0', { mode: 'exec' })), { state: 'reject', msg: MSG_NUL })

            assert.deepEqual(calls, [])
            assert.equal(fs.existsSync(fdCache), false)
        }
        finally {
            process.env.W_BIN_CACHE = envBak
        }

        //對照: 有效之args會取得ffmpeg.exe並啟動
        await started(['-version'])
        assert.equal(fs.existsSync(bins.fpCacheOf()), true)
        assert.deepEqual(bins.netCalls, [])

    })

    it('should pass valid args unchanged, only adding -nostdin in front of an array without -stdin and -nostdin (R-INPUT-01, R-EXISTS-01)', async function() {
        for (let [args, opt, expected] of [
            [['-i', 'in 1.mp4', '-t', 1.5, '-ss', 0, ''], undefined, { mode: 'spawn', args: ['-nostdin', '-i', 'in 1.mp4', '-t', '1.5', '-ss', '0', ''] }],
            [['-i', 'in.mp4', '-stdin', 'out.mp3'], undefined, { mode: 'spawn', args: ['-i', 'in.mp4', '-stdin', 'out.mp3'] }],
            [['-i', 'in.mp4', '-nostdin', 'out.mp3'], undefined, { mode: 'spawn', args: ['-i', 'in.mp4', '-nostdin', 'out.mp3'] }],
            [['-i', 'in.mp4'], { mode: 'execFile' }, { mode: 'execFile', args: ['-nostdin', '-i', 'in.mp4'] }],
            [['-i', 'in 1.mp4'], { mode: 'exec' }, { mode: 'exec', args: '-nostdin -i "in 1.mp4"' }],
            ['-version', undefined, { mode: 'spawn', args: ['-version'] }],
            ['-version', { mode: 'execFile' }, { mode: 'execFile', args: ['-version'] }],
            ['-i "in 1.mp4" out.mp3', { mode: 'exec' }, { mode: 'exec', args: '-i "in 1.mp4" out.mp3' }],
        ]) {
            assert.deepEqual(await started(args, opt), expected)
        }
    })

    it('should reject when ffmpeg reports that the output file exists, unless -y or -n is given (R-EXISTS-01)', async function() {
        let line = `File 'C:\\out dir\\it's.mp3' already exists. Exiting.`
        let base = ['-i', 'in.mp4', 'none.mp3']
        for (let [name, args, opt, stderr, state] of [
            ['alone', base, undefined, `${line}\n`, 'reject'],
            ['without line end', base, undefined, line, 'reject'],
            ['between other lines', base, undefined, `ffmpeg version\r\n${line}\r\nError opening output file x.\r\nStatistics: 1 bytes read\r\n`, 'reject'],
            ['with the level flag', base, undefined, `[fatal] ${line}\n[error] Error opening output file x.\n`, 'reject'],
            ['command line', '-nostdin -i in.mp4 none.mp3', { mode: 'exec' }, `${line}\n`, 'reject'],
            ['given -n', ['-n', ...base], undefined, `${line}\n`, 'resolve'],
            ['given -y', ['-y', ...base], undefined, `${line}\n`, 'resolve'],
            ['command line with -n', '-nostdin -n -i in.mp4 none.mp3', { mode: 'exec' }, `${line}\n`, 'resolve'],
            ['command line with -y', '-i in.mp4 none.mp3 -y', { mode: 'exec' }, `${line}\n`, 'resolve'],
            ['same words inside metadata', base, undefined, `    title           : ${line}\n`, 'resolve'],
            ['same words followed by others', base, undefined, `${line} no\n`, 'resolve'],
            ['no output and no such file', base, undefined, '', 'resolve'],
        ]) {
            out = { stderr }
            let r = await settle(WFfmpeg(args, opt))
            assert.deepEqual(r, { state, msg: state === 'reject' ? MSG_EXISTS : stderr }, name)
        }

        //離開碼非0者維持execProcess之訊息
        out = { stderr: `${line}\n`, code: 1 }
        assert.deepEqual(await settle(WFfmpeg(base)), { state: 'reject', msg: `code[1]:\n${line}\n` })
    })

    it('should judge by the last argument when ffmpeg prints nothing: reject only if it was a file and did not change (R-EXISTS-01)', async function() {
        let fp = path.join(bins.fdt, 'silent.mp3')
        let fd = path.join(bins.fdt, 'silent-folder')
        fs.mkdirSync(fd, { recursive: true })

        //未改變: 視為未寫入
        fs.writeFileSync(fp, 'OLD')
        assert.deepEqual(await settle(WFfmpeg(['-i', 'in.mp4', fp])), { state: 'reject', msg: MSG_EXISTS })

        //有任何輸出而無該訊息者不以此判定
        out = { stderr: 'done' }
        assert.deepEqual(await settle(WFfmpeg(['-i', 'in.mp4', fp])), { state: 'resolve', msg: 'done' })

        //給了-n或-y者不判定
        out = {}
        assert.deepEqual(await settle(WFfmpeg(['-n', '-i', 'in.mp4', fp])), { state: 'resolve', msg: '' })
        assert.deepEqual(await settle(WFfmpeg(['-y', '-i', 'in.mp4', fp])), { state: 'resolve', msg: '' })

        //資料夾、單一字串不判定
        assert.deepEqual(await settle(WFfmpeg(['-i', 'in.mp4', fd])), { state: 'resolve', msg: '' })
        assert.deepEqual(await settle(WFfmpeg(`-nostdin ${path.relative('.', fp)}`, { mode: 'exec' })), { state: 'resolve', msg: '' })

        //字串亦不以其末個字元為檔名判定(工作目錄內恰有該檔時)
        let cwd = process.cwd()
        try {
            process.chdir(bins.fdt)
            fs.writeFileSync('x', 'OLD')
            assert.deepEqual(await settle(WFfmpeg('-nostdin -i in.mp4 silent-folder/x', { mode: 'exec' })), { state: 'resolve', msg: '' })
        }
        finally {
            process.chdir(cwd)
        }

        //執行期間改變(大小相同而修改時間不同, 修改時間相同而大小不同): 視為已寫入
        let t0 = new Date('2026-01-01T00:00:00Z')
        for (let [name, text, time] of [['time', 'NEW', new Date('2026-01-02T00:00:00Z')], ['size', 'NEWER', t0]]) {
            fs.writeFileSync(fp, 'OLD')
            fs.utimesSync(fp, t0, t0)
            out = {
                get code() {
                    fs.writeFileSync(fp, text)
                    fs.utimesSync(fp, time, time)
                    return 0
                },
            }
            assert.deepEqual(await settle(WFfmpeg(['-i', 'in.mp4', fp])), { state: 'resolve', msg: '' }, name)
        }
    })

})
