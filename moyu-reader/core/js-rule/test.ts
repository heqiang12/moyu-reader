import * as vm from 'vm'

// JS 规则执行器 - 测试版本

export interface JsRuleContext {
  key: string
  page: number
  baseUrl: string
  result: string
  url: string
  book?: any
  java: LegadoApiAdapter
  source?: any
}

export interface JsRuleResult {
  success: boolean
  data: any
  error?: string
}

// 简化版 Legado API 适配器（测试用）
export class LegadoApiAdapter {
  private context: Map<string, any> = new Map()
  private baseUrl: string = ''

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl
  }

  md5Encode(str: string): string {
    const crypto = require('crypto')
    return crypto.createHash('md5').update(str, 'utf8').digest('hex')
  }

  put(key: string, value: any): any {
    this.context.set(key, value)
    return value
  }

  get(key: string): any {
    return this.context.get(key)
  }

  ajax: async (url: string) => {
    return 'mock_response'
  }

  clear(): void {
    this.context.clear()
  }
}

export class JsRuleExecutor {
  private timeout: number

  constructor(timeout: number = 5000) {
    this.timeout = timeout
  }

  async execute(
    script: string,
    context: JsRuleContext
  ): Promise<JsRuleResult> {
    try {
      const sandbox = {
        ...context,
        console: {
          log: (...args: any[]) => console.log('[JS Rule]', ...args),
          error: (...args: any[]) => console.error('[JS Rule]', ...args),
          warn: (...args: any[]) => console.warn('[JS Rule]', ...args)
        },
        // 常用内置函数
        encodeURIComponent,
        decodeURIComponent,
        Math,
        Date,
        JSON,
        parseInt,
        parseFloat,
        String,
        Number,
        Array,
        Object,
        RegExp
      }

      const vmContext = vm.createContext(sandbox)

      // 不包装，直接执行
      const scriptObj = new vm.Script(script)

      const execution = scriptObj.runInContext(vmContext, {
        timeout: this.timeout
      })

      let result
      if (execution instanceof Promise) {
        result = await execution
      } else {
        result = execution
      }

      return {
        success: true,
        data: result
      }
    } catch (e: any) {
      return {
        success: false,
        data: null,
        error: e.message
      }
    }
  }

  async executeSearchUrl(
    searchUrl: string,
    keyword: string,
    page: number = 1,
    baseUrl: string,
    source?: any
  ): Promise<{ url: string; options: any }> {
    const context: JsRuleContext = {
      key: keyword,
      page,
      baseUrl,
      result: '',
      url: '',
      java: new LegadoApiAdapter(baseUrl),
      source
    }

    const result = await this.execute(searchUrl, context)

    if (!result.success) {
      throw new Error(`JS searchUrl execution failed: ${result.error}`)
    }

    let url: string
    let options: any = {}

    const data = result.data

    if (typeof data === 'string') {
      if (data.includes(',')) {
        const parts = data.split(',')
        url = parts[0]
        try {
          options = JSON.parse(parts.slice(1).join(','))
        } catch {
          // JSON 解析失败，忽略选项
        }
      } else {
        url = data
      }
    } else if (data !== undefined && data !== null) {
      url = String(data)
      options = {}
    }

    return { url, options }
  }

  static isJsRule(rule: string): boolean {
    return rule.startsWith('@js:') || rule.startsWith('<js>') || rule.startsWith('js:')
  }

  static extractJsCode(rule: string): string {
    if (rule.startsWith('@js:')) {
      return rule.substring(4)
    }
    if (rule.startsWith('<js>')) {
      return rule.substring(5).replace('</js>', '')
    }
    if (rule.startsWith('js:')) {
      return rule.substring(3)
    }
    return rule
  }
}

export const jsRuleExecutor = new JsRuleExecutor(10000)
