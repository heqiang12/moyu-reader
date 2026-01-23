export interface BookSource {
  // 唯一标识
  bookSourceUrl: string
  // 书源名称
  bookSourceName: string
  // 书源分组
  bookSourceGroup?: string
  // 书源图标
  bookSourceIcon?: string

  // 基础URL
  baseUrl?: string

  // 搜索URL (Legado 格式通常在这里)
  searchUrl?: string

  // 搜索规则
  ruleSearch: SearchRule

  // 书籍详情页规则
  ruleBookInfo: BookInfoRule

  // 目录规则
  ruleToc: TocRule

  // 正文规则
  ruleContent: ContentRule

  // 探索规则（分类浏览）
  ruleExplore?: {
    bookList: string
    name: string
    author: string
    intro?: string
    kind?: string
    lastChapter?: string
    wordCount?: string
    coverUrl?: string
    bookUrl: string
  }

  // 是否启用
  enabled: boolean

  // 创建时间
  createdAt?: string

  // 是否为预置书源（不可删除）
  isPreset?: boolean

  // 预置书源版本（用于更新检测）
  presetVersion?: number

  // 响应时间（毫秒）
  respondTime?: number

  // 权重（用于排序）
  weight?: number

  // 自定义排序顺序
  customOrder?: number

  // 启用 Cookie Jar
  enabledCookieJar?: boolean

  // 启用探索功能
  enabledExplore?: boolean

  // 源类型
  bookSourceType?: number

  // 书源注释
  bookSourceComment?: string

  // 最后更新时间
  lastUpdateTime?: number

  // 登录URL
  loginUrl?: string
}

export interface SearchRule {
  // 搜索URL
  searchUrl: string
  // HTTP 方法 (支持 POST)
  method?: 'GET' | 'POST'
  // 请求体 (POST 时使用)
  body?: string
  // 书籍列表规则
  bookList: string | { type: string; rule: string }
  // 书名规则
  name: string | { type?: string; rule: string }
  // 作者规则
  author: string | { type?: string; rule: string }
  // 简介规则
  intro?: string | { type?: string; rule: string }
  // 分类规则
  kind?: string | { type?: string; rule: string }
  // 最后一章规则
  lastChapter?: string | { type?: string; rule: string }
  // 字数规则
  wordCount?: string | { type?: string; rule: string }
  // 封面规则
  coverUrl?: string | { type?: string; rule: string }
  // 书籍URL规则
  bookUrl: string | { type?: string; rule: string }
}

export interface BookInfoRule {
  // 书籍详情页规则
  name: string
  author: string
  intro?: string
  kind?: string
  wordCount?: string
  coverUrl?: string
  // 目录URL规则
  tocUrl?: string
}

export interface TocRule {
  // 目录URL
  chapterList?: string
  // 章节名称
  chapterName: string
  // 章节URL
  chapterUrl: string
  // 下一页URL规则
  nextTocUrl?: string
}

export interface ContentRule {
  // 正文规则
  content: string
  // 下一页内容URL规则
  nextContentUrl?: string
  // 净化规则
  replaceRegex?: string[]
}

export interface SearchBook {
  name: string
  author: string
  bookUrl: string
  coverUrl?: string
  intro?: string
  kind?: string
  lastChapter?: string
  wordCount?: string
  sourceId: string
  sourceName: string
}

export interface BookDetail extends SearchBook {
  chapters: Chapter[]
  tocUrl?: string
}

export interface Chapter {
  name: string
  url: string
  index: number
}
