
import { LegadoEngine } from '../src/main/engine/legado_engine';
import { BookSource } from '../src/main/engine/types';

// The source provided by the user
const sourceJson: BookSource = {
    "bookSourceComment": "//原站：http://www.qiushu.info",
    "bookSourceGroup": "🎉 精选",
    "bookSourceName": "🎉 八零小说",
    "bookSourceType": 0,
    "bookSourceUrl": "http://www.80zw.la",
    "customOrder": 10,
    "enabled": true,
    "enabledCookieJar": true,
    "enabledExplore": true,
    "exploreUrl": "最近更新::/top/lastupdate/{{page}}.html",
    "lastUpdateTime": "1768786895424",
    "loginUrl": "",
    "respondTime": 10752,
    "ruleBookInfo": {
        "author": ".soft_info_r@a.0@text",
        "coverUrl": ".soft_info_r@img@src",
        "intro": "id.mainSoftIntro@text##(^|[。！？]+[”」）】]?)##$1<br>@js:result.replace(/.*推荐给你的朋友！|八零电子书.*|【展开】.*|更多.*TXT.*/g,\"\")",
        "kind": ".soft_info_r@li.6@strong@text&&.soft_info_r@li.7@textNodes##\\s..:.*",
        "lastChapter": ".soft_info_r@li.9@textNodes##正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
        "name": "id.soft_info_para@h1@text##TXT.*",
        "tocUrl": ".soft_info_r@a.-1@href"
    },
    "ruleContent": {
        "content": "id.nr1@text",
        "imageStyle": "",
        "nextContentUrl": "id.pt_next@href",
        "replaceRegex": "##求书网.*"
    },
    "ruleExplore": {
        "author": "a.1@text",
        "bookList": "id.list_art_2013",
        "bookUrl": "a.0@href",
        "coverUrl": "img@src",
        "intro": ".book_jj@text",
        "kind": "span.0@text&&em@text",
        "lastChapter": "b@text##正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
        "name": "a.0@text##TXT.*",
        "wordCount": ""
    },
    "ruleSearch": {
        "author": "a.2@text",
        "bookList": ".storelistbt5",
        "bookUrl": "a.1@href",
        "checkKeyWord": "",
        "coverUrl": "img@src",
        "intro": "p.1@text",
        "kind": "p.0@textNodes&&span.1@text&&p.2@text##.*更新.|最新.*|.*：|\\s",
        "lastChapter": "p.2@text##.*最新章节.|正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
        "name": "a.1@text##\\《|\\》.*",
        "wordCount": ""
    },
    "ruleToc": {
        "chapterList": "id.yulan@li@a",
        "chapterName": "text##正文卷.|正文.|VIP卷.|默认卷.|卷_|VIP章节.|免费章节.|章节目录.|最新章节.|[\\(（【].*?[求更票谢乐发订合补加架字修Kk].*?[】）\\)]",
        "chapterUrl": "href##www\\.qiushu\\.info\\/t##wap\\.80zw\\.la"
    },
    "searchUrl": "/modules/article/search.php,{\n  \"method\": \"post\",\n  \"headers\": {\"User-Agent\": \"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36\"}, \n  \"body\": \"searchkey={{key}}&searchtype=articlename\"\n}",
    "weight": 0
};

async function run() {
    console.log('--- Debugging Source: 80zw ---');
    const engine = new LegadoEngine(sourceJson);
    try {
        // Step 0: Warmup
        console.log('[Step 0] Warmup index...');
        const indexHtml = await engine['fetchPage'](sourceJson.bookSourceUrl);
        console.log(`[Warmup] Status: Length ${indexHtml.length}`);
        if (indexHtml.includes('<script')) {
            console.log(`[Warmup] Suspicious Script: ${indexHtml.substring(0, 100)}`);
        }

        // Step 1: Search
        console.log('[Step 1] Search "仙葫"...');
        const results = await engine.search('仙葫');
        console.log(`[Search] Found ${results.length} results.`);
        if (results.length > 0) {
            console.log('[Search Result 0]', results[0]);
        } else {
            console.error('[Search] Failed: No results.');
            return;
        }

        // Step 2: TOC
        const bookUrl = results[0].url;
        console.log(`[Step 2] Get TOC from ${bookUrl}...`);
        const chapters = await engine.getToc(bookUrl);
        console.log(`[TOC] Found ${chapters.length} chapters.`);
        if (chapters.length === 0) {
             console.error('[TOC] Failed: No chapters.');
             return;
        }

        // Step 3: Content
        const chapterUrl = chapters[0].url;
        console.log(`[Step 3] Get Content from ${chapterUrl}...`);
        const content = await engine.getContent(chapterUrl);
        console.log(`[Content] Length: ${content.length}`);
        console.log(`[Content Preview] ${content.substring(0, 50)}...`);
        
    } catch (e) {
        console.error('ERROR:', e);
    }
}

run();
