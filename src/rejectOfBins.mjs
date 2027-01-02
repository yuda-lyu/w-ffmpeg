import get from 'lodash-es/get.js'
import isestr from 'wsemi/src/isestr.mjs'
import getErrorMessage from 'wsemi/src/getErrorMessage.mjs'


//reNoDetail, rejectText於非fsEnsureBins所建之錯誤只有固定詞彙'operation failed', 未帶原訊息
let reNoDetail = /^\[[^\]]*\] operation failed$/


//rejectOfBins, 取不到ffmpeg.exe時之字串reject內容`[錯誤碼] 說明`: 用fsEnsureBins附於錯誤物件之rejectText(不含路徑、網址與sha256; 離線缺檔只列檔名與固定之準備說明)
//  沒有rejectText(凍結之錯誤物件等)或其未帶原訊息(非fsEnsureBins所建之錯誤)者, 以code與getErrorMessage所取之訊息組成, 沒有訊息者為固定之unknown error
function rejectOfBins(err) {
    let text = get(err, 'rejectText')
    if (isestr(text) && !reNoDetail.test(text)) {
        return text
    }
    return `[${get(err, 'code', 'E_ENSURE_BINS')}] ${getErrorMessage(err) || 'unknown error'}`
}


export default rejectOfBins
