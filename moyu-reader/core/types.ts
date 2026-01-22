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


  // 目录规则
  ruleBookInfo: BookInfoRule

  // 目录规则
  ruleToc: TocRule

  // 正文规则
  ruleContent: ContentRule

  // 是否启用
  enabled: boolean

  // 创建时间
  createdAt?: string
}

export interface SearchRule {
  // 搜索URL
  searchUrl: string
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
