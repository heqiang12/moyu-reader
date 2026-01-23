/**
 * 狗狗书籍预置书源配置
 *
 * 网站: http://www.qiushu.info
 * 特点:
 *   - 搜索功能: POST /search.php + searchkey
 *   - 章节链接: 相对路径格式 (如 59756906.html)
 *   - 正文内容: #content 元素
 *   - 需要使用 resolveUrl 进行相对路径解析
 *
 * 已修复问题:
 *   - ruleToc.chapterList 从 ".book_con_list@li>a" 改为 "a[href$='.html']"
 *   - resolveUrl 方法支持传入 refererUrl 进行相对路径解析
 *   - getChapters 方法传入书籍URL作为 referer
 */

import type { BookSource } from '../types'

/**
 * 狗狗书籍书源配置
 */
export const dogshuSource: BookSource = {
  // ==================== 基础信息 ====================
  bookSourceUrl: 'http://www.qiushu.info',
  bookSourceName: '🎉 狗狗书籍',
  bookSourceGroup: '🎉 精选',
  bookSourceIcon: '🐕',

  // ==================== 搜索配置 ====================
  /**
   * 搜索URL (Legado 格式)
   * 使用 POST 请求，body 中传递 searchkey 参数
   */
  searchUrl: '/search.php,{\n  "method": "post",\n  "body": "searchkey={{key}}"\n}',

  /**
   * 搜索规则
   */
  ruleSearch: {
    // 搜索URL
    searchUrl: '/search.php,{\n  "method": "post",\n  "body": "searchkey={{key}}"\n}',

    // 书籍列表选择器
    // 结构: <ul class="read_list"><li><dl>...</dl></li></ul>
    bookList: '.read_list@li',

    // 书名规则
    // 结构: <span class="t1"><a href="/t/123456/" class="c1">《书名》</a></span>
    name: '.t1>a@text##《|》',

    // 作者规则
    // 结构: <span class="t2">作者：作者名</span>
    author: '.t2@text##作者：',

    // 简介规则
    // 结构: <span class="t3">简介内容...</span>
    intro: '.t3@text',

    // 分类规则
    kind: '',

    // 最后一章规则
    // 结构: <span class="t4"><div class="tl">最新章节 <a href="...">章节名</a></div></span>
    lastChapter: '.tl>a@text',

    // 字数规则
    wordCount: '',

    // 封面规则
    coverUrl: 'dt>div.pic>img@src',

    // 书籍URL规则
    // 结构: <a href="/t/123456/" class="c1">《书名》</a>
    bookUrl: '.t1>a@href'
  },

  // ==================== 书籍详情页规则 ====================
  ruleBookInfo: {
    // 书名规则
    // 使用 Open Graph meta 标签
    name: 'meta[property="og:title"]@content##\\(.*?\\)|（.*?）|最新章节.*',

    // 作者规则
    author: 'meta[property="og:novel:author"]@content',

    // 简介规则
    intro: 'meta[property="og:description"]@content',

    // 分类规则
    kind: 'meta[property="og:novel:category"]@content',

    // 字数规则
    wordCount: '',

    // 封面规则
    coverUrl: 'meta[property="og:image"]@content',

    // 目录URL规则
    tocUrl: ''
  },

  // ==================== 目录规则 ====================
  ruleToc: {
    /**
     * 章节列表选择器
     *
     * 问题分析:
     *   - 原配置使用 ".book_con_list@li>a, #yulan@li@a"
     *   - 但书籍详情页中这些选择器不存在
     *   - 实际章节链接是直接以相对路径形式存在的
     *
     * 解决方案:
     *   - 使用 "a[href$='.html']" 匹配所有以 .html 结尾的链接
     *   - 这些链接的格式如: 59756906.html, 59611045.html 等
     *   - 需要配合 resolveUrl 方法进行相对路径解析
     */
    chapterList: "a[href$='.html']",

    /**
     * 章节名称规则
     * 直接提取链接文本
     */
    chapterName: 'text',

    /**
     * 章节URL规则
     * 提取 href 属性值
     */
    chapterUrl: 'href',

    /**
     * 下一页URL规则
     */
    nextTocUrl: ''
  },

  // ==================== 正文规则 ====================
  ruleContent: {
    /**
     * 正文内容选择器
     * 结构: <div id="content">正文内容...</div>
     * 内容包含多个文本节点，需要使用 textNodes
     */
    content: '#content@textNodes',

    /**
     * 下一页内容URL规则
     */
    nextContentUrl: '',

    /**
     * 净化规则（正则表达式数组）
     */
    replaceRegex: [
      '&nbsp;## ',  // 清理 HTML 空格实体
      '&lt;##<',    // 清理 HTML 小于号实体
      '&gt;##>',    // 清理 HTML 大于号实体
      '&amp;##&'    // 清理 HTML 和号实体
    ]
  },

  // ==================== 探索规则（分类浏览） ====================
  ruleExplore: {
    // 书籍列表选择器（复用搜索规则）
    bookList: '.read_list@li',

    // 书名规则
    name: '.t1>a@text##《|》',

    // 作者规则
    author: '.t2@text##作者：',

    // 简介规则
    intro: '.t3@text',

    // 分类规则
    kind: '',

    // 最后一章规则
    lastChapter: '.tl>a@text',

    // 字数规则
    wordCount: '',

    // 封面规则
    coverUrl: 'dt>div.pic>img@src',

    // 书籍URL规则
    bookUrl: '.t1>a@href'
  },

  // ==================== 其他配置 ====================
  /**
   * 是否启用
   */
  enabled: true,

  /**
   * 是否为预置书源（不可删除）
   */
  isPreset: true,

  /**
   * 预置书源版本（用于更新检测）
   */
  presetVersion: 1,

  /**
   * 创建时间
   */
  createdAt: new Date().toISOString(),

  /**
   * 响应时间（毫秒）
   */
  respondTime: 5000,

  /**
   * 权重（用于排序）
   */
  weight: 100,

  /**
   * 自定义排序顺序
   */
  customOrder: 1,

  /**
   * 启用 Cookie Jar
   */
  enabledCookieJar: false,

  /**
   * 启用探索功能
   */
  enabledExplore: true
}

/**
 * 预置书源列表
 */
export const presetSources: BookSource[] = [dogshuSource]

/**
 * 获取所有预置书源
 */
export function getPresetSources(): BookSource[] {
  return presetSources.map(source => ({ ...source }))
}

/**
 * 根据URL获取预置书源
 */
export function getPresetSourceByUrl(url: string): BookSource | undefined {
  return presetSources.find(s => s.bookSourceUrl === url)
}
