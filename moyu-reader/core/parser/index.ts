import { cssParser } from './css'
import { xPathParser } from './xpath'
import { jsonPathParser } from './jsonpath'
import { regexParser } from './regex'
import { httpClient } from '../http'
import { XMLSerializer } from 'xmldom'
import * as cheerio from 'cheerio'

// 规则类型枚举
export enum RuleType {
  CSS = 'css',
  XPATH = 'xpath',
  JSONPATH = 'jsonpath',
  REGEX = 'regex',
}

// 解析结果类型
export interface ParseResult<T = string> {
  success: boolean
  data: T
  error?: string
}

// 规则解析选项
export interface RuleParseOptions {
  // 属性名（用于解析属性）
  attr?: string
  // 替换正则
  replaceRegex?: string
  // 替换文本
  replacement?: string
  // 是否返回第一个匹配项
  first?: boolean
  // 是否返回数组（用于列表）
  array?: boolean
}

// 规则定义
export interface Rule {
  type?: RuleType
  rule: string
  replaceRegex?: string
  replacement?: string
}

/**
 * 规则引擎 - 统一解析接口
 */
export class RuleEngine {
  /**
   * 自动检测规则类型
   * @param rule 规则字符串
   * @returns 规则类型
   */
  detectRuleType(rule: string): RuleType {
    if (!rule) return RuleType.CSS

    // 检测 XPath: 必须以 / 或 // 开头
    if (/^\/|^[^a-zA-Z]*\/\/.*/.test(rule)) {
      return RuleType.XPATH
    }

    // 检测 JSONPath: 以 $ 开头或包含数组访问
    if (/^\$\.|\[[0-9]+\]/.test(rule)) {
      return RuleType.JSONPATH
    }

    // 检测 Regex: 包含正则语法 (以 / 开头结尾，或者包含 ?)
    // 使用简单的字符串判断代替复杂的正则匹配，避免 esbuild 解析错误
    if ((rule.startsWith('/') && rule.endsWith('/')) || (!rule.startsWith('$') && !rule.startsWith('/') && rule.includes('?'))) {
      return RuleType.REGEX
    }

    // 默认为 CSS 选择器 (包括 Legado 格式如 .name@text, a@href)
    return RuleType.CSS
  }

  /**
   * 解析规则
   * @param content HTML/JSON/文本内容
   * @param rule 规则定义或规则字符串
   * @param options 解析选项
   * @returns 解析结果
   */
  parseRule(content: string, rule: Rule | string, options: RuleParseOptions = {}): ParseResult {
    try {
      const ruleDef: Rule = typeof rule === 'string' ? { rule } : rule
      const ruleType = ruleDef.type || this.detectRuleType(ruleDef.rule)

      let result: string | string[] = ''

      // 根据规则类型选择解析器
      switch (ruleType) {
        case RuleType.CSS:
          result = this.parseCss(content, ruleDef.rule, options)
          break

        case RuleType.XPATH:
          result = this.parseXPath(content, ruleDef.rule, options)
          break

        case RuleType.JSONPATH:
          result = this.parseJsonPath(content, ruleDef.rule, options)
          break

        case RuleType.REGEX:
          result = this.parseRegex(content, ruleDef.rule, options)
          break

        default:
          return {
            success: false,
            data: '',
            error: `未知的规则类型: ${ruleType}`,
          }
      }

      // 应用替换规则
      const replaceRegex = options.replaceRegex || ruleDef.replaceRegex
      const replacement = options.replacement || ruleDef.replacement
      if (replaceRegex) {
        result = this.applyReplace(result, replaceRegex, replacement)
      }

      return {
        success: true,
        data: result as string,
      }
    } catch (error: any) {
      return {
        success: false,
        data: '',
        error: error.message || '解析失败',
      }
    }
  }

  /**
   * 解析 CSS 规则
   */
  private parseCss(content: string, rule: string, options: RuleParseOptions): string {
    // 检测 Legado 格式规则 (包含 @ 符号)
    if (rule.includes('@')) {
      return cssParser.parseLegadoRule(content, rule)
    }
    
    if (options.attr) {
      return cssParser.parseAttr(content, rule, options.attr)
    }

    if (options.array) {
      const list = cssParser.parseList(content, rule)
      return list
        .map((el: any) => (el as any).text?.() || '')
        .get()
        .join('\n')
    }

    return options.first
      ? cssParser.parseFirstText(content, rule)
      : cssParser.parseText(content, rule)
  }

  /**
   * 解析 XPath 规则
   */
  private parseXPath(content: string, rule: string, options: RuleParseOptions): string {
    if (options.attr) {
      return xPathParser.parseAttr(content, rule, options.attr)
    }

    if (options.array) {
      const list = xPathParser.parseList(content, rule)
      return list
        .map((node: any) => node.textContent?.trim() || '')
        .join('\n')
    }

    return options.first
      ? xPathParser.parseFirstText(content, rule)
      : xPathParser.parseText(content, rule)
  }

  /**
   * 解析 JSONPath 规则
   */
  private parseJsonPath(content: string, rule: string, options: RuleParseOptions): string {
    if (options.array) {
      const list = jsonPathParser.parseList(content, rule)
      return list.map((item: any) => String(item)).join('\n')
    }

    return options.first
      ? jsonPathParser.parseFirstText(content, rule)
      : jsonPathParser.parseText(content, rule)
  }

  /**
   * 解析 Regex 规则
   */
  private parseRegex(content: string, rule: string, options: RuleParseOptions): string {
    if (options.array) {
      return regexParser.parseMatches(content, rule).join('\n')
    }

    return regexParser.parseFirstMatch(content, rule)
  }

  /**
   * 应用替换规则
   */
  private applyReplace(content: string | string[], regex: string, replacement: string = ''): string {
    const str = Array.isArray(content) ? content.join('\n') : content
    return regexParser.replace(str, regex, replacement)
  }

  /**
   * 批量解析多个规则
   * @param content HTML/JSON/文本内容
   * @param rules 规则映射
   * @returns 解析结果映射
   */
  parseRules<TRules extends Record<string, Rule | string>>(
    content: string,
    rules: TRules
  ): Record<keyof TRules, string> {
    const results = {} as Record<keyof TRules, string>

    for (const [key, rule] of Object.entries(rules)) {
      const result = this.parseRule(content, rule)
      results[key as keyof TRules] = result.success ? result.data : ''
    }

    return results
  }

  /**
   * 解析列表规则（用于书架、章节列表等）
   * @param content HTML/JSON/文本内容
   * @param listRule 列表规则
   * @param itemRules 列表项规则映射
   * @returns 解析结果数组
   */
  parseList<T = Record<string, string>>(
    content: string,
    listRule: Rule | string,
    itemRules: Record<string, Rule | string>
  ): T[] {
    const listType = typeof listRule === 'string' ? this.detectRuleType(listRule) : listRule.type!
    const ruleStr = typeof listRule === 'string' ? listRule : listRule.rule

    const items: T[] = []

    // 根据列表类型获取列表项
    let listItems: any[] = []

    switch (listType) {
      case RuleType.CSS:
        const cheerioList = cssParser.parseList(content, ruleStr)
        cheerioList.each((_, el: any) => {
          listItems.push(el)
        })
        break

      case RuleType.XPATH:
        listItems = xPathParser.parseList(content, ruleStr)
        break

      case RuleType.JSONPATH:
        // JSONPath 返回的是匹配结果的数组
        // 如果匹配结果是数组中包含数组（如 $.data 返回 [data数组]），需要展开
        const jsonPathResult = jsonPathParser.parseList(content, ruleStr)
        if (jsonPathResult.length === 1 && Array.isArray(jsonPathResult[0])) {
          // 展开嵌套数组，如 $.data 返回 [[书籍1, 书籍2, ...]] 的情况
          listItems = jsonPathResult[0]
        } else {
          listItems = jsonPathResult
        }
        break

      default:
        // Regex 直接解析
        listItems = jsonPathParser.parseList(content, ruleStr)
        break
    }

    // 解析每个列表项
    for (const item of listItems) {
      let itemContent: string
      let itemData: object | undefined

      // 根据列表类型获取单项内容
      if (listType === RuleType.CSS) {
        // 使用 cheerio 获取元素的外部 HTML (包括自身标签)
        const $ = cheerio.load('<root></root>')
        $('root').append(item)
        itemContent = $('root').html() || ''
      } else if (listType === RuleType.XPATH) {
        const serializer = new XMLSerializer()
        itemContent = serializer.serializeToString(item)
      } else if (listType === RuleType.JSONPATH && typeof item === 'object' && item !== null) {
        // JSONPath 返回的是对象时，直接使用对象解析字段
        itemContent = ''
        itemData = item
      } else {
        itemContent = String(item)
      }

      // 解析项的各个字段
      const parsedItem = {} as T
      for (const [key, rule] of Object.entries(itemRules)) {
        let result
        if (itemData && typeof rule === 'string') {
          if (rule.startsWith('$')) {
            // JSONPath规则：在itemData上直接执行
            const textResult = jsonPathParser.parseFirstText(itemData, rule)
            result = { success: !!textResult, data: textResult }
          } else if (rule.includes('{{')) {
            // URL模板规则：需要替换变量
            // 例如：/detail?book_id={{$.book_id}}&source={{$.source}}
            let resolved = rule
            // 匹配 {{$.字段名}} 或 {{字段名}} 格式
            const varMatches = rule.match(/\{\{([^}]+)\}\}/g)
            if (varMatches) {
              for (const match of varMatches) {
                const varPath = match.slice(2, -2).trim()  // 去掉 {{ 和 }}
                const varValue = jsonPathParser.parseFirstText(itemData, varPath)
                if (varValue) {
                  resolved = resolved.replace(match, varValue)
                }
              }
            }
            result = { success: !!resolved, data: resolved }
          } else {
            // 其他字符串规则
            result = { success: true, data: rule }
          }
        } else {
          result = this.parseRule(itemContent, rule)
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ;(parsedItem as any)[key] = result.success ? result.data : ''
      }
      items.push(parsedItem)
    }

    return items
  }

  /**
   * 完整的URL处理（处理相对路径）
   * @param baseUrl 基础URL
   * @param url 可能是相对路径的URL
   * @returns 绝对URL
   */
  resolveUrl(baseUrl: string, url: string): string {
    try {
      // 如果已经是完整URL，直接返回
      if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
        return url.startsWith('//') ? 'https:' + url : url
      }

      // 处理相对路径
      if (url.startsWith('/')) {
        const base = new URL(baseUrl)
        return base.origin + url
      }

      // 处理其他相对路径
      return new URL(url, baseUrl).href
    } catch (e) {
      console.error('URL 解析错误:', e)
      return url
    }
  }
}

// 导出单例
export const ruleEngine = new RuleEngine()
