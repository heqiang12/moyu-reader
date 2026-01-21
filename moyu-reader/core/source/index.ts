import type { BookSource } from '../types'

/**
 * 书源管理类
 */
export class SourceManager {
  private sources: Map<string, BookSource> = new Map()

  /**
   * 添加书源
   * @param source 书源对象
   */
  addSource(source: BookSource): void {
    source.bookSourceUrl = source.bookSourceUrl.trim()
    source.enabled = source.enabled !== undefined ? source.enabled : true
    source.createdAt = source.createdAt || new Date().toISOString()
    this.sources.set(source.bookSourceUrl, source)
  }

  /**
   * 批量添加书源
   * @param sources 书源数组
   */
  addSources(sources: BookSource[]): void {
    sources.forEach((source) => this.addSource(source))
  }

  /**
   * 删除书源
   * @param sourceUrl 书源URL
   */
  deleteSource(sourceUrl: string): void {
    this.sources.delete(sourceUrl)
  }

  /**
   * 更新书源
   * @param source 书源对象
   */
  updateSource(source: BookSource): void {
    if (this.sources.has(source.bookSourceUrl)) {
      const existing = this.sources.get(source.bookSourceUrl)!
      // 保留创建时间
      source.createdAt = existing.createdAt
      this.sources.set(source.bookSourceUrl, source)
    } else {
      this.addSource(source)
    }
  }

  /**
   * 获取书源
   * @param sourceUrl 书源URL
   * @returns 书源对象
   */
  getSource(sourceUrl: string): BookSource | undefined {
    return this.sources.get(sourceUrl)
  }

  /**
   * 获取所有书源
   * @returns 书源数组
   */
  getAllSources(): BookSource[] {
    return Array.from(this.sources.values())
  }

  /**
   * 获取启用的书源
   * @returns 启用的书源数组
   */
  getEnabledSources(): BookSource[] {
    return this.getAllSources().filter((source) => source.enabled)
  }

  /**
   * 获取禁用的书源
   * @returns 禁用的书源数组
   */
  getDisabledSources(): BookSource[] {
    return this.getAllSources().filter((source) => !source.enabled)
  }

  /**
   * 按分组获取书源
   * @param group 分组名称
   * @returns 书源数组
   */
  getSourcesByGroup(group: string): BookSource[] {
    return this.getAllSources().filter((source) => source.bookSourceGroup === group)
  }

  /**
   * 获取所有分组
   * @returns 分组数组
   */
  getGroups(): string[] {
    const groups = new Set<string>()
    this.sources.forEach((source) => {
      if (source.bookSourceGroup) {
        groups.add(source.bookSourceGroup)
      }
    })
    return Array.from(groups).sort()
  }

  /**
   * 启用书源
   * @param sourceUrl 书源URL
   */
  enableSource(sourceUrl: string): void {
    const source = this.sources.get(sourceUrl)
    if (source) {
      source.enabled = true
    }
  }

  /**
   * 禁用书源
   * @param sourceUrl 书源URL
   */
  disableSource(sourceUrl: string): void {
    const source = this.sources.get(sourceUrl)
    if (source) {
      source.enabled = false
    }
  }

  /**
   * 切换书源启用状态
   * @param sourceUrl 书源URL
   */
  toggleSource(sourceUrl: string): void {
    const source = this.sources.get(sourceUrl)
    if (source) {
      source.enabled = !source.enabled
    }
  }

  /**
   * 搜索书源
   * @param keyword 关键词
   * @returns 匹配的书源数组
   */
  searchSources(keyword: string): BookSource[] {
    const lowerKeyword = keyword.toLowerCase()
    return this.getAllSources().filter(
      (source) =>
        source.bookSourceName.toLowerCase().includes(lowerKeyword) ||
        source.bookSourceUrl.toLowerCase().includes(lowerKeyword) ||
        (source.bookSourceGroup && source.bookSourceGroup.toLowerCase().includes(lowerKeyword))
    )
  }

  /**
   * 导出书源为 JSON
   * @param sources 可选，指定要导出的书源，默认导出所有
   * @returns JSON 字符串
   */
  exportToJson(sources?: BookSource[]): string {
    const sourcesToExport = sources || this.getAllSources()
    return JSON.stringify(sourcesToExport, null, 2)
  }

  /**
   * 从 JSON 导入书源
   * @param json JSON 字符串
   * @returns 导入的书源数量
   */
  importFromJson(json: string): number {
    try {
      const sources: BookSource[] = JSON.parse(json)

      // 支持单个书源和数组两种格式
      const sourcesArray = Array.isArray(sources) ? sources : [sources]

      let count = 0
      sourcesArray.forEach((source) => {
        try {
          this.addSource(source)
          count++
        } catch (e) {
          console.error('导入书源失败:', source, e)
        }
      })

      return count
    } catch (e) {
      console.error('解析 JSON 失败:', e)
      return 0
    }
  }

  /**
   * 从 YAML 导入书源（Legado 格式）
   * @param yaml YAML 字符串
   * @returns 导入的书源数量
   */
  importFromYaml(yaml: string): number {
    // TODO: 实现 YAML 解析
    console.warn('YAML 导入功能尚未实现')
    return 0
  }

  /**
   * 清空所有书源
   */
  clearAll(): void {
    this.sources.clear()
  }

  /**
   * 获取书源数量
   * @returns 书源数量
   */
  getCount(): number {
    return this.sources.size
  }

  /**
   * 获取启用书源数量
   * @returns 启用书源数量
   */
  getEnabledCount(): number {
    return this.getEnabledSources().length
  }

  /**
   * 验证书源
   * @param source 书源对象
   * @returns 验证结果
   */
  validateSource(source: BookSource): { valid: boolean; errors: string[] } {
    const errors: string[] = []

    if (!source.bookSourceUrl) {
      errors.push('书源URL不能为空')
    }

    if (!source.bookSourceName) {
      errors.push('书源名称不能为空')
    }

    if (!source.ruleSearch || !source.ruleSearch.searchUrl) {
      errors.push('搜索URL规则不能为空')
    }

    if (!source.ruleBookInfo || !source.ruleBookInfo.name) {
      errors.push('书名规则不能为空')
    }

    if (!source.ruleToc || !source.ruleToc.chapterName || !source.ruleToc.chapterUrl) {
      errors.push('章节规则不能为空')
    }

    if (!source.ruleContent || !source.ruleContent.content) {
      errors.push('正文规则不能为空')
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  }

  /**
   * 导入 Legado 格式的书源（多选导入）
   * @param sourcesData 书源数据（JSON 或 YAML 格式）
   * @returns 导入统计
   */
  importSources(sourcesData: string): { success: number; failed: number; errors: string[] } {
    const result = {
      success: 0,
      failed: 0,
      errors: [] as string[],
    }

    try {
      // 尝试解析 JSON
      const parsed = JSON.parse(sourcesData)
      const sources = Array.isArray(parsed) ? parsed : [parsed]

      sources.forEach((source: any) => {
        try {
          const validation = this.validateSource(source)
          if (validation.valid) {
            this.addSource(source)
            result.success++
          } else {
            result.failed++
            result.errors.push(
              `${source.bookSourceName || '未知书源'}: ${validation.errors.join(', ')}`
            )
          }
        } catch (e: any) {
          result.failed++
          result.errors.push(`${source.bookSourceName || '未知书源'}: ${e.message}`)
        }
      })
    } catch (e) {
      result.failed++
      result.errors.push(`解析失败: ${(e as Error).message}`)
    }

    return result
  }
}

// 导出单例
export const sourceManager = new SourceManager()
