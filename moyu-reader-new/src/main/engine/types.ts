export interface BookSource {
  bookSourceUrl: string;
  bookSourceName: string;
  bookSourceGroup?: string;
  loginUrl?: string;
  bookUrlPattern?: string;
  header?: string; // JSON string
  searchUrl?: string;
  exploreUrl?: string;

  ruleSearch?: RuleSearch;
  ruleBookInfo?: RuleBookInfo;
  ruleToc?: RuleToc;
  ruleContent?: RuleContent;

  weight?: number;
}

export interface RuleSearch {
  bookList?: string;
  name?: string;
  author?: string;
  intro?: string;
  kind?: string;
  lastChapter?: string;
  coverUrl?: string;
  bookUrl?: string;
  wordCount?: string;
  checkKeyWord?: string;
}

export interface RuleBookInfo {
  intro?: string;
  tocUrl?: string;
  init?: string; // bookInfoInit
  canReName?: string; // Boolean or check
  [key: string]: string | undefined;
}

export interface RuleToc {
  chapterList?: string;
  chapterName?: string;
  chapterUrl?: string;
  isVip?: string;
  nextTocUrl?: string;
  updateTime?: string;
}

export interface RuleContent {
  content?: string;
  nextContentUrl?: string;
  replaceRegex?: string;
  webJs?: string;
  sourceRegex?: string; // For auto-detection
}

export interface BookItem {
  name: string;
  author: string;
  url: string; // Detail page URL
  cover?: string;
  intro?: string;
  latestChapter?: string;
}

export interface ChapterItem {
  name: string;
  url: string;
  isVip?: boolean;
}
