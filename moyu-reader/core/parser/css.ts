import * as cheerio from 'cheerio'

// CSS 选择器解析器
export class CssParser {
  /**
   * 从 HTML 中解析出文本
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @returns 解析结果
   */
  parseText(html: string, rule: string): string {
    if (!rule || !html) return ''

    const $ = cheerio.load(html)
    const elements = $(rule)

    if (elements.length === 0) return ''

    // 获取所有匹配元素的文本并合并
    return elements
      .map((_, el) => {
        return $(el).text().trim()
      })
      .get()
      .join('\n')
  }

  /**
   * 从 HTML 中解析出第一个匹配的文本
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @returns 解析结果
   */
  parseFirstText(html: string, rule: string): string {
    if (!rule || !html) return ''

    const $ = cheerio.load(html)
    const element = $(rule).first()

    return element.text().trim()
  }

  /**
   * 从 HTML 中解析出属性值
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @param attrName 属性名
   * @returns 解析结果
   */
  parseAttr(html: string, rule: string, attrName: string): string {
    if (!rule || !html) return ''

    const $ = cheerio.load(html)
    const element = $(rule).first()

    return element.attr(attrName) || ''
  }

  /**
   * 从 HTML 中解析出所有属性值
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @param attrName 属性名
   * @returns 解析结果数组
   */
  parseAttrs(html: string, rule: string, attrName: string): string[] {
    if (!rule || !html) return []

    const $ = cheerio.load(html)
    const elements = $(rule)

    return (
      elements
        .map((_, el) => {
          return $(el).attr(attrName) || ''
        })
        .get()
        .filter((v) => v) || []
    )
  }

  /**
   * 从 HTML 中解析出 HTML 内容
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @returns 解析结果
   */
  parseHtml(html: string, rule: string): string {
    if (!rule || !html) return ''

    const $ = cheerio.load(html)
    const element = $(rule).first()

    return element.html() || ''
  }

  /**
   * 从 HTML 中解析出多个匹配项（用于列表）
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @returns cheerio 元素列表
   */
  parseList(html: string, rule: string): cheerio.Cheerio<any> {
    if (!rule || !html) return cheerio.load('')('')

    const $ = cheerio.load(html)
    return $(rule)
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
   * @param html HTML 字符串
   * @param rule CSS 选择器规则
   * @param replaceRegex 替换正则
   * @param replacement 替换文本
   * @returns 解析并替换后的文本
   */
  parseAndReplace(html: string, rule: string, replaceRegex?: string, replacement: string = ''): string {
    const text = this.parseText(html, rule)

    if (replaceRegex) {
      return this.replace(text, replaceRegex, replacement)
    }

    return text
  }
}

// 导出单例
export const cssParser = new CssParser()
