import { JSONPath } from 'jsonpath-plus'

// JSONPath 解析器
export class JsonPathParser {
  /**
   * 从 JSON 中解析出文本
   * @param json JSON 字符串或对象
   * @param rule JSONPath 规则
   * @returns 解析结果
   */
  parseText(json: string | object, rule: string): string {
    if (!rule || !json) return ''

    try {
      const data = typeof json === 'string' ? JSON.parse(json) : json
      const result = JSONPath({ path: rule, json: data })

      if (result.length === 0) return ''

      // 获取所有匹配项的文本并合并
      return result.map((item: any) => String(item)).join('\n')
    } catch (e) {
      console.error('JSONPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 JSON 中解析出第一个匹配的文本
   * @param json JSON 字符串或对象
   * @param rule JSONPath 规则
   * @returns 解析结果
   */
  parseFirstText(json: string | object, rule: string): string {
    if (!rule || !json) return ''

    try {
      const data = typeof json === 'string' ? JSON.parse(json) : json
      const result = JSONPath({ path: rule, json: data })

      if (result.length === 0) return ''

      return String(result[0])
    } catch (e) {
      console.error('JSONPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 JSON 中解析出多个匹配项（用于列表）
   * @param json JSON 字符串或对象
   * @param rule JSONPath 规则
   * @returns 解析结果数组
   */
  parseList(json: string | object, rule: string): any[] {
    if (!rule || !json) return []

    try {
      const data = typeof json === 'string' ? JSON.parse(json) : json
      const result = JSONPath({ path: rule, json: data })

      return result || []
    } catch (e) {
      console.error('JSONPath 解析错误:', e)
      return []
    }
  }

  /**
   * 替换文本中的正则表达式
   * @param text 原始文本
   * @param regex 正则表达式
   * @param replacement 替换文本
   * @returns 替换后的文本
   */
  replace(text: string, regex: string, replacement: string = ''): string {
    try {
      const reg = new RegExp(regex, 'g')
      return text.replace(reg, replacement)
    } catch (e) {
      console.error('正则表达式错误:', e)
      return text
    }
  }

  /**
   * 解析并应用替换规则
   * @param json JSON 字符串或对象
   * @param rule JSONPath 规则
   * @param replaceRegex 替换 正则
   * @param replacement 替换文本
   * @returns 解析并替换后的文本
   */
  parseAndReplace(json: string | object, rule: string, replaceRegex?: string, replacement: string = ''): string {
    const text = this.parseText(json, rule)

    if (replaceRegex) {
      return this.replace(text, replaceRegex, replacement)
    }

    return text
  }

  /**
   * 安全地解析 JSON 字符串
   * @param json JSON 字符串
   * @returns 解析后的对象，失败返回 null
   */
  safeParseJson(json: string): object | null {
    try {
      return JSON.parse(json)
    } catch (e) {
      console.error('JSON 解析错误:', e)
      return null
    }
  }
}

// 导出单例
export const jsonPathParser = new JsonPathParser()
