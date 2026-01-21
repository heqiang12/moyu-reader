import { DOMParser, XMLSerializer } from 'xmldom'
import { select } from 'xpath'

// XPath 解析器
export class XPathParser {
  /**
   * 解析 HTML/XML 字符串
   * @param html HTML/XML 字符串
   * @returns Document 对象
   */
  private parseDocument(html: string): Document {
    const parser = new DOMParser()
    return parser.parseFromString(html, 'text/html')
  }

  /**
   * 从 HTML 中解析出文本
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @returns 解析结果
   */
  parseText(html: string, rule: string): string {
    if (!rule || !html) return ''

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)

      if (nodes.length === 0) return ''

      // 获取所有匹配节点的文本并合并
      return nodes
        .map((node: any) => {
          return node.textContent?.trim() || ''
        })
        .join('\n')
    } catch (e) {
      console.error('XPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 HTML 中解析出第一个匹配的文本
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @returns 解析结果
   */
  parseFirstText(html: string, rule: string): string {
    if (!rule || !html) return ''

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)

      if (nodes.length === 0) return ''

      return nodes[0].textContent?.trim() || ''
    } catch (e) {
      console.error('XPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 HTML 中解析出属性值
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @param attrName 属性名
   * @returns 解析结果
   */
  parseAttr(html: string, rule: string, attrName: string): string {
    if (!rule || !html) return ''

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)

      if (nodes.length === 0) return ''

      const node = nodes[0] as Element
      return node.getAttribute(attrName) || ''
    } catch (e) {
      console.error('XPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 HTML 中解析出所有属性值
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @param attrName 属性名
   * @returns 解析结果数组
   */
  parseAttrs(html: string, rule: string, attrName: string): string[] {
    if (!rule || !html) return []

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)

      return nodes
        .map((node: any) => {
          return node.getAttribute(attrName) || ''
        })
        .filter((v) => v) || []
    } catch (e) {
      console.error('XPath 解析错误:', e)
      return []
    }
  }

  /**
   * 从 HTML 中解析出 HTML 内容
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @returns 解析结果
   */
  parseHtml(html: string, rule: string): string {
    if (!rule || !html) return ''

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)

      if (nodes.length === 0) return ''

      // 将节点转换为 HTML 字符串
      const serializer = new XMLSerializer()
      return nodes
        .map((node: any) => {
          return serializer.serializeToString(node)
        })
        .join('\n')
    } catch (e) {
      console.error('XPath 解析错误:', e)
      return ''
    }
  }

  /**
   * 从 HTML 中解析出多个匹配项（用于列表）
   * @param html HTML 字符串
   * @param rule XPath 规则
   * @returns 节点数组
   */
  parseList(html: string, rule: string): any[] {
    if (!rule || !html) return []

    try {
      const doc = this.parseDocument(html)
      const nodes = select(rule, doc)
      return nodes || []
    } catch (e) {
      console.error('XPath 解析错误:', e)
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
   * @param html HTML 字符串
   * @param rule XPath 规则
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
export const xPathParser = new XPathParser()
