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

    // 规范化 CSS 选择器
    // 处理 Legado 格式: "class.xxx" -> ".xxx"
    let normalizedRule = rule
    if (/^class\.[a-zA-Z0-9_-]/.test(rule)) {
      normalizedRule = '.' + rule.substring(6)
    }

    const $ = cheerio.load(html)
    return $(normalizedRule)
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

  /**
   * 解析 Legado 格式的规则
   * 支持格式: selector@text, selector@attr, selector.index@attr
   * 支持或运算: rule1 || rule2 || rule3
   * @param html HTML 字符串
   * @param rule Legado 规则字符串
   * @returns 解析结果
   */
  parseLegadoRule(html: string, rule: string): string {
    if (!rule || !html) return ''

    // 处理或运算符: || (例如: .name@text || h4.name a@text)
    const orRules = rule.split('||').map(r => r.trim())

    // 尝试每个规则，返回第一个非空结果
    for (const orRule of orRules) {
      const result = this.parseSingleLegadoRule(html, orRule)
      if (result) {
        return result
      }
    }

    return ''
  }

  /**
   * 解析单个 Legado 规则（不含 || 运算符）
   */
  private parseSingleLegadoRule(html: string, rule: string): string {
    if (!rule || !html) return ''

    // 解析规则: selector@attr 或 selector.N@attr
    // 例如: .author@text, a.0@href, img@src, h4@a@text

    // 处理链式规则 (如 h4@a@text -> 先取 h4, 再取 a, 再取 text)
    const parts = rule.split('@')

    if (parts.length < 2) {
      // 没有 @, 直接当作选择器取 text
      return this.parseFirstText(html, rule)
    }

    const $ = cheerio.load(html)
    let selector = parts[0]

    // 规范化选择器: "class.xxx" -> ".xxx"
    if (/^class\.[a-zA-Z0-9_-]/.test(selector)) {
      selector = '.' + selector.substring(6)
    }

    const attrOrChain = parts.slice(1)

    // 处理 selector.N 格式 (取第 N 个元素)
    const indexMatch = selector.match(/^(.+?)\.(\d+)$/)
    let element: cheerio.Cheerio<any>

    if (indexMatch) {
      selector = indexMatch[1]
      const index = parseInt(indexMatch[2], 10)
      element = $(selector).eq(index)
    } else {
      element = $(selector).first()
    }

    if (element.length === 0) return ''

    // 处理属性链
    for (let i = 0; i < attrOrChain.length; i++) {
      const attr = attrOrChain[i].toLowerCase()

      if (attr === 'text') {
        return element.text().trim()
      } else if (attr === 'html') {
        return element.html() || ''
      } else if (attr === 'textNodes') {
        // 获取直接文本节点
        return element.contents().filter(function() {
          return this.type === 'text'
        }).text().trim()
      } else {
        // 可能是属性名，也可能是子选择器
        const attrValue = element.attr(attr)
        if (attrValue) {
          return attrValue
        }

        // 尝试作为子选择器
        const child = element.find(attr).first()
        if (child.length > 0) {
          element = child
          // 如果是最后一个且不是特殊值，取 text
          if (i === attrOrChain.length - 1) {
            return child.text().trim()
          }
        }
      }
    }

    // 默认返回 text
    return element.text().trim()
  }
}

// 导出单例
export const cssParser = new CssParser()
