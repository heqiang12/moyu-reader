/**
 * 调试单个 JS 规则
 */

import { JsRuleExecutor } from './core/js-rule'
import { SearchService } from './electron/services/searchService'

async function debugSingleSource() {
  const searchService = new SearchService()

  // 使用阅读助手书源测试
  const source = {
    bookSourceName: "阅读助手（优+++）",
    bookSourceUrl: "https://api-bc.wtzw.com",
    enabled: true,
    ruleSearch: {
      searchUrl: "@js:\nsign_key='d3dGiJc651gSQ8w1'\n\nheaders={'app-version':'51110','platform':'android','reg':'0','AUTHORIZATION':'','application-id':'com.****.reader','net-env':'1','channel':'unknown','qm-params':''}\n\nparams={'gender':'3','imei_ip':'2937357107','page':page,'wd':key}\n\nvar urlEncode = function (param, key, encode) {  \n  if(param==null) return '';  \n  var paramStr = '';  \n  var t = typeof (param);  \n  if (t == 'string' || t == 'number' || t == 'boolean') {  \n    paramStr += '&' + key + '=' + ((encode==null||encode) ? encodeURIComponent(param) : param);  \n  } else {  \n    for (var i in param) {  \n      var k = key == null ? i : key + (param instanceof Array ? '[' + i + ']' : '.' + i);  \n      paramStr += urlEncode(param[i], k, encode);  \n    }  \n  }  \n  return paramStr;  \n};\n\nheaderSign=String(java.md5Encode(Object.keys(headers).sort().reduce((pre,n)=>pre+n+'='+headers[n],'')+sign_key))\nparamSign=String(java.md5Encode(Object.keys(params).sort().reduce((pre,n)=>pre+n+'='+params[n],'')+sign_key))\nheaders['sign']=headerSign\nparams['sign']=paramSign\nbody=urlEncode(params)\n\n\"/api/v5/search/words?\" +body+\",\"+java.put(\"headers\",JSON.stringify({\"headers\":headers}))",
      bookList: "data.books",
      author: "original_author",
      bookUrl: "@js:\nsign_key='d3dGiJc651gSQ8w1'\n\nparams={'id':{{$.id}},'imei_ip':'2937357107','teeny_mode':0}\n\nvar urlEncode = function (param, key, encode) {  \n  if(param==null) return '';  \n  var paramStr = '';  \n  var t = typeof (param);  \n  if (t == 'string' || t == 'number' || t == 'boolean') {  \n    paramStr += '&' + key + '=' + ((encode==null||encode) ? encodeURIComponent(param) : param);  \n  } else {  \n    for (var i in param) {  \n      var k = key == null ? i : key + (param instanceof Array ? '[' + i + ']' : '.' + i);  \n      paramStr += urlEncode(param[i], k, encode);  \n    }  \n  }  \n  return paramStr;  \n};\nparamSign=String(java.md5Encode(Object.keys(params).sort().reduce((pre,n)=>pre+n+'='+params[n],'')+sign_key))\nparams['sign']=paramSign\n\"/api/v4/book/detail?\"+urlEncode(params)+\",\"+java.get(\"headers\")",
      name: "original_title",
    }
  }

  const keyword = "龙"

  console.log('========================================')
  console.log('调试 JS 规则执行')
  console.log('========================================\n')

  console.log(`书源: ${source.bookSourceName}`)
  console.log(`关键词: ${keyword}\n`)

  // 提取并执行 JS 规则
  const rawSearchUrl = source.ruleSearch.searchUrl
  console.log(`原始 JS 规则:\n${rawSearchUrl.substring(0, 300)}...\n`)

  // 直接使用 executor 测试
  const executor = new JsRuleExecutor()

  try {
    const jsCode = JsRuleExecutor.extractJsCode(rawSearchUrl)
    console.log(`提取的 JS 代码:\n${jsCode.substring(0, 500)}...\n`)

    const context = {
      key: keyword,
      page: 1,
      baseUrl: source.bookSourceUrl,
      result: '',
      url: '',
      java: executor.getAdapter(),
      source: source
    }

    console.log('开始执行 JS 规则...')
    const startTime = Date.now()

    const result = await executor.execute(jsCode, context)

    const duration = Date.now() - startTime

    console.log(`执行耗时: ${duration}ms`)
    console.log(`执行结果: ${JSON.stringify(result, null, 2)}`)

    if (result.success) {
      console.log(`\n返回数据: ${result.data}`)
      console.log(`返回数据类型: ${typeof result.data}`)

      if (result.data !== undefined) {
        console.log(`返回数据长度: ${String(result.data).length}`)
      }
    } else {
      console.log(`\n错误: ${result.error}`)
    }
  } catch (e: any) {
    console.log(`\n执行异常: ${e.message}`)
    console.log(e.stack)
  }

  console.log('\n========================================')
}

debugSingleSource().catch(e => {
  console.error('调试失败:', e)
  process.exit(1)
})
