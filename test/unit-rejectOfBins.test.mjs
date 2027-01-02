//取不到ffmpeg.exe時之reject字串(帳本R-INPUT-01): 取自fsEnsureBins錯誤物件之rejectText; 以真的fsEnsureBins與注入之fetch造各類失敗, 不連網
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import fsEnsureBins from 'wsemi/src/fsEnsureBins.mjs'
import rejectOfBins from '../src/rejectOfBins.mjs'


let HINT = 'missing from the cache and the mirror while offline; for offline preparation call ensureBins() and read err.missing[] (cachePath, mirrorPath) to get where to put it'


describe('unit-rejectOfBins', function() {

    let fdt = path.resolve('./test/_tmp', 'unit-rejectOfBins')

    before(function() {
        fs.rmSync(fdt, { recursive: true, force: true })
        fs.mkdirSync(fdt, { recursive: true })
    })

    after(function() {
        fs.rmSync(fdt, { recursive: true, force: true })
    })

    //fail, 以空快取取ffmpeg.exe而失敗之錯誤物件; env不帶W_BIN_*
    let fail = async (name, opt) => {
        let err = null
        await fsEnsureBins('bin/manifest.json', { pkgRoot: path.resolve('.'), cacheDir: path.join(fdt, name), env: {}, ...opt })
            .catch((e) => {
                err = e
            })
        assert.notEqual(err, null)
        return err
    }

    it('離線缺檔: 只列檔名與固定之準備說明, 不帶路徑與sha256', async function() {
        let err = await fail('offline', { offline: true })
        assert.equal(err.code, 'E_OFFLINE_MISSING')
        assert.equal(rejectOfBins(err), `[E_OFFLINE_MISSING] ffmpeg.exe: ${HINT}`)
    })

    for (let [name, opt, code] of [
        ['下載回應404', { fetch: async () => new Response('x', { status: 404 }) }, 'E_HTTP'],
        ['下載內容之大小不符', { fetch: async () => new Response('x', { status: 200 }) }, 'E_SIZE_MISMATCH'],
        ['清單不存在', { pkgRoot: path.resolve('./test') }, 'E_MANIFEST'],
        ['選項無效', { names: ['none.exe'] }, 'E_ARG'],
    ]) {
        it(`${name}: 為[錯誤碼]加原訊息, 多行者併為一行`, async function() {
            let err = await fail(code, opt)
            assert.equal(err.code, code)
            let s = rejectOfBins(err)
            assert.equal(s, `[${code}] ${err.message.split('\n').join(' ')}`)
            assert.equal(s.includes(fdt), false)
        })
    }

    it('沒有rejectText、或其未帶原訊息者, 以code與message組成; 無code者為E_ENSURE_BINS', function() {
        let err = Object.assign(new Error('boom'), { code: 'E_X' })
        assert.equal(rejectOfBins(err), '[E_X] boom')
        assert.equal(rejectOfBins(Object.assign(err, { rejectText: '[E_X] operation failed' })), '[E_X] boom')
        assert.equal(rejectOfBins(Object.assign(new Error('boom'), { rejectText: '[E_UNKNOWN] operation failed' })), '[E_ENSURE_BINS] boom')
        assert.equal(rejectOfBins(Object.assign(new Error('boom'), { rejectText: '' })), '[E_ENSURE_BINS] boom')
        assert.equal(rejectOfBins('text only'), '[E_ENSURE_BINS] text only')
    })

    it('錯誤之訊息為空、讀不到或不是Error者, 取其餘可得之文字; 皆無者為unknown error', function() {
        let thrower = Object.defineProperty(new Error('q'), 'message', {
            get() {
                throw new Error('x')
            },
        })
        for (let [err, text] of [
            [new Error('', { cause: new Error('root') }), 'root'],
            [new AggregateError([new Error('e1'), new Error('e2')], ''), 'e1; e2'],
            [{ a: 1 }, '{"a":1}'],
            [{ message: { a: 1 } }, '{"a":1}'],
            [Object.assign(Object.create(null), { a: 1 }), '{"a":1}'],
            [new Error(''), 'unknown error'],
            ['', 'unknown error'],
            [null, 'unknown error'],
            [undefined, 'unknown error'],
        ]) {
            assert.equal(rejectOfBins(err), `[E_ENSURE_BINS] ${text}`)
        }
        assert.equal(typeof rejectOfBins(thrower), 'string')
    })

    it('有rejectText且帶原訊息者原樣採用, 含以固定詞彙加錯誤碼結尾者', function() {
        let err = Object.assign(new Error('a\nb'), { code: 'E_FS', rejectText: '[E_FS] a b: operation failed (code ENOENT)' })
        assert.equal(rejectOfBins(err), '[E_FS] a b: operation failed (code ENOENT)')
        assert.equal(rejectOfBins(Object.assign(err, { rejectText: '[E_FS] the operation failed' })), '[E_FS] the operation failed')
    })

})
