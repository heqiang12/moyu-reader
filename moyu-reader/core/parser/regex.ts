// Regex 解析器
export class RegexParser {
  /**
   * 从文本中解析出匹配的内容
   * @param text 原始文本
   * @param rule 正则表达式
   * @param flags 正则标志（默认 gm）
   * @returns 解析结果数组
   */
  parseMatches(text: string, rule: string, flags: string = 'gm'): string[] {
    if (!rule || !text) return []

    try {
      const regex = new RegExp(rule, flags)
      const matches = []
      let match

      while ((match = regex.exec(text)) !== null) {
        // 如果有捕获组，返回第一个捕获组的内容，否则返回整个匹配
        if (match.length > 1) {
          matches.push(match[1])
        } else {
          matches.push(match[0])
        }
      }

      return matches
    } catch (e) {
      console.error('正则解析错误:', e)
      return []
    }
  }

  /**
   * 从文本中解析出第一个匹配的内容
   * @param text 原始文本
   * @param rule 正则表达式
   * @param flags 正则标志（默认 im）
   * @returns 解析结果
   */
  parseFirstMatch(text: string, rule: string, flags: string = 'im'): string {
    if (!rule || !text) return ''

    try {
      const regex = new RegExp(rule, flags)
      const match = regex.exec(text)

      if (!match) return ''

      // 如果有捕获组，返回第一个捕获组的内容，否则返回整个匹配
      return match.length > 1 ? (match[1] || '') : match[0]
    } catch (e) {
      console.error('正则解析错误:', e)
      return ''
    }
  }

  /**
   * 从文本中提取 URL
   * @param text 原始文本
   * @param rule 正则表达式（可选，默认为 URL 正则）
   * @returns 解析结果数组
   */
  parseUrls(text: string, rule?: string): string[] {
    const urlRegex =
      rule ||
      /(https?:\/\/(?:www\.|(?!www))[a-zA-Z0-9][a-zA-Z0-9-]+[a-zA-Z0-9]\.[^\s]{2,}|www\.[a-zA-Z0-9][a-zA-Z0-9-]+[a-zA-Z0-9]\.[^\s]{2,}|https?:\/\/(?:www\.|(?!www))[a-zA-Z0-9]+\.[^\s]{2,}|www\.[a-zA-Z0-9]+\.[^\s]{2,})/gi

    return this.parseMatches(text, urlRegex)
  }

  /**
   * 替换文本中的匹配内容
   * @param text 原始文本
   * @param rule 正则表达式
   * @param replacement 替换文本
   * @param flags 正则标志（默认 g）
   * @returns 替换后的文本
   */
  replace(text: string, rule: string, replacement: string = '', flags: string = 'g'): string {
    if (!rule || !text) return text

    try {
      const regex = new RegExp(rule, flags)
      return text.replace(regex, replacement)
    } catch (e) {
      console.error('正则替换错误:', e)
      return text
    }
  }

  /**
   * 提取文本中的数字
   * @param text 原始文本
   * @returns 数字数组
   */
  extractNumbers(text: string): number[] {
    const matches = this.parseMatches(text, /\d+(\.\d+)?/g)
    return matches.map(Number)
  }

  /**
   * 提取文本中的整数
   * @param text 原始文本
   * @returns 整数数组
   */
  extractIntegers(text: string): number[] {
    const matches = this.parseMatches(text, /\d+/g)
    return matches.map(Number)
  }

  /**
   * 清理文本中的 HTML 标签
   * @param text 包含 HTML 的文本
   * @returns 清理后的纯文本
   */
  stripHtmlTags(text: string): string {
    return this.replace(text, /<[^>]*>/g, '')
  }

  /**
   * 清理文本中的空白字符
   * @param text 原始文本
   * @returns 清理后的文本
   */
  cleanWhitespace(text: string): string {
    return text
      .replace(/\s+/g, ' ') // 合并多个空白
      .replace(/^\s+|\s+$/g, '') // 去除首尾空白
      .replace(/(\r\n|\n|\r)/gm, ' ') // 替换换行符
  }

  /**
   * 解析 JSON 字符串
   * @param text 可能包含 JSON 的文本
   * @param rule 提取 JSON 的正则表达式（可选）
   * @returns 解析结果
   */
  parseJsonFromText(text: string, rule?: string): any {
    try {
      let jsonStr = text

      // 如果有提取规则，先提取 JSON 部分
      if (rule) {
        const match = this.parseFirstMatch(text, rule)
        if (match) {
          jsonStr = match
        }
      } else {
        // 尝试提取 JSON 数组或对象
        const arrayMatch = this.parseFirstMatch(text, /\[[\s\S]*\]/)
        if (arrayMatch) {
          jsonStr = arrayMatch
        } else {
          const objectMatch = this.parseFirstMatch(text, /\{[\s\S]*\}/)
          if (objectMatch) {
            jsonStr = objectMatch
          }
        }
      }

      return JSON.parse(jsonStr)
    } catch (e) {
      console.error('JSON 解析错误:', e)
      return null
    }
  }
}

// 导出单例
export const regexParser = new RegexParser()
