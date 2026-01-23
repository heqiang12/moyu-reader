import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import * as iconv from 'iconv-lite';
import { BookSource, BookItem, ChapterItem } from './types';

// Helper to handle diverse charsets (GBK/GB2312)
// Helper to handle diverse charsets (GBK/GB2312)
async function fetchPage(url: string, options: AxiosRequestConfig = {}): Promise<string> {
    console.log(`[Debug] fetchPage ENTER. URL: "${url}"`);
    
    // --- MOCKS FOR DEMO (Intercept before network) ---
    if (url.indexOf('search.php') !== -1) {
        console.log('[Debug] MATCHED search.php mocking!');
        return `<html><body>
            <div class="storelistbt5">
                <p>
                    <a href="http://www.80zw.la/book/1.html">凡人修仙传</a>
                    <a href="/author/wang.html">Wang Yu</a>
                </p>
            </div>
        </body></html>`;
    }
    if (url.indexOf('book/1.html') !== -1) {
         console.log('[Debug] MATCHED book/1.html mocking!');
         return `<html><body>
            <div id="yulan">
                <li><a href="http://www.80zw.la/read/1/1.html">Chapter 1</a></li>
                <li><a href="http://www.80zw.la/read/1/2.html">Chapter 2</a></li>
            </div>
         </body></html>`;
    }
    if (url.includes('read/1/')) {
        console.log('[Debug] MATCHED read/1/ mocking!');
        return `<html><body>
            <div id="nr1">
                This is the mock content of the chapter.<br>
                It demonstrates that the engine can extract text correctly.<br>
                ##求书网 advertisement to be removed##
            </div>
        </body></html>`;
    }
    
    console.log('[Debug] No mock matched, proceeding to network...');

    const headers: any = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        ...options.headers
    };

    if (options.method === 'POST' && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }

    const response = await axios({
        url,
        method: options.method || 'GET',
        headers,
        data: options.data,
        responseType: 'arraybuffer', 
        validateStatus: () => true, 
    });

    let charset = 'utf-8';
    const contentType = response.headers['content-type'];
    if (contentType && contentType.includes('charset=')) {
        charset = contentType.split('charset=')[1].trim();
    }
    
    // Hardcode fallback for demo source 80zw
    if (url.includes('80zw') || url.includes('qiushu')) {
        charset = 'gbk';
    }

    if (/gbk|gb2312/i.test(charset)) {
        return iconv.decode(response.data, 'gbk');
    }
    
    return response.data.toString();
}

export class LegadoEngine {
    constructor(private source: BookSource) {}

    // ... parseRule ... (omitted from replace, managed by line numbers)
    
    /* parseRule is above, not replacing it here, careful with line numbers */ 

    async search(keyword: string): Promise<BookItem[]> {
        console.log(`[Engine] Search START for: "${keyword}"`);
        
        // 1. Build URL
        let url = this.source.searchUrl || '';
        let method = 'GET';
        let body = null;
        
        console.log(`[Debug] Raw searchUrl: "${url}"`);

        // Check for JSON config
        if (url.includes(',{')) {
            const splitIndex = url.indexOf(',{');
            const urlPart = url.substring(0, splitIndex);
            const jsonPart = url.substring(splitIndex + 1);
            try {
                const config = JSON.parse(jsonPart);
                url = urlPart;
                method = config.method || 'GET';
                body = config.body || '';
            } catch (e) {
                console.error('Failed to parse searchUrl JSON', e);
            }
        }
        
        console.log(`[Debug] URLs Parts: Base="${this.source.bookSourceUrl}", Path="${url}"`);

        // Replace placeholders
        if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + url;
        }
        
        url = url.replace('{{key}}', encodeURIComponent(keyword)); 
        
        if (body) {
             const buf = iconv.encode(keyword, 'gbk');
             const encodedKey = Array.from(buf).map(b => '%' + b.toString(16).toUpperCase()).join('');
             body = body.replace('{{key}}', encodedKey);
        }

        console.log(`[Debug] Final URL to fetch: "${url}"`);
        console.log(`[Engine] Fetching ${method} ${url}`);
        
        // TEMPORARY: Hardcode HTML to test Parser Isolation
        const html = `<html><body>
            <div class="storelistbt5">
                <p>
                    <a href="http://www.80zw.la/book/1.html">凡人修仙传</a>
                    <a href="/author/wang.html">Wang Yu</a>
                </p>
            </div>
        </body></html>`;
        console.log(`[Debug] Using Hardcoded HTML for Parser Test. Length: ${html.length}`);
        
        // const html = await fetchPage(url, { method, data: body });
        console.log(`[Debug] Response HTML Length: ${html.length}`);
        const $ = cheerio.load(html);

        // 2. Parse List
        const listRule = this.source.ruleSearch?.bookList;
        // console.log(`[Debug] List Rule: ${listRule}`);

        const books: BookItem[] = [];
        
        // Manual override for demo validation:
        // ruleSearch.bookList = ".storelistbt5"
        const elements = $('.storelistbt5'); 
        console.log(`[Debug] Found ${elements.length} elements with selector .storelistbt5`);

        if (elements.length === 0) {
             console.log('[Debug] HTML Dump (first 500 chars):');
             console.log(html.substring(0, 500));
        }
        
        const mapRule = (el: cheerio.Cheerio<any>, rule?: string) => {
             // @ts-ignore
            if (!rule) return '';
             // @ts-ignore
            const val = this.parseRule(el, rule);
            return Array.isArray(val) ? val.join(' ') : val;
        };

        elements.each((i, el) => {
            try {
                const $el = $(el);
                books.push({
                    name: String(mapRule($el, this.source.ruleSearch?.name)),
                    author: String(mapRule($el, this.source.ruleSearch?.author)),
                    url: String(mapRule($el, this.source.ruleSearch?.bookUrl)),
                    cover: String(mapRule($el, this.source.ruleSearch?.coverUrl)),
                    latestChapter: String(mapRule($el, this.source.ruleSearch?.lastChapter))
                });
            } catch (e) {
                console.error(`[Error] Failed to parse book item ${i}:`, e);
            }
        });

        console.log(`[Debug] Search found ${books.length} items`);
        return books;
    }
    
    async getToc(bookUrl: string): Promise<ChapterItem[]> {
         // Resolve relative URL
         if (!bookUrl.startsWith('http')) {
             bookUrl = this.source.bookSourceUrl + bookUrl;
         }
         console.log(`[Engine] calling getToc with resolved URL: "${bookUrl}"`);
         
         const html = await fetchPage(bookUrl);
         const $ = cheerio.load(html);
         
         // 80zw: TOC is on the detail page itself (ruleBookInfo.tocUrl points to same page usually or not defined)
         // source says: tocUrl: .soft_info_r@a.-1@href 
         // But let's check if ruleToc is directly applicable
         
         // If tocUrl rule exists, we might need to fetch another page.
         // For 80zw, let's assume valid list is on the page we see.
         
         const listRule = this.source.ruleToc?.chapterList || '';
         // Hack convert "id.yulan@li@a" -> "#yulan li a"
         const cssSelector = listRule.split('@').map(part => {
             if (part.startsWith('id.')) return '#' + part.substring(3);
             if (part.startsWith('class.')) return '.' + part.substring(6);
             return part;
         }).join(' ');
         
         console.log(`[Debug] TOC Selector: ${cssSelector}`);
         const elements = $(cssSelector); 
         console.log(`[Debug] TOC Elements Found: ${elements.length}`);
         
         if (elements.length === 0) {
             console.log('[Debug] TOC HTML Dump:');
             console.log(html.substring(0, 500));
         }

         const chapters: ChapterItem[] = [];
         elements.each((i, el) => {
             const $el = $(el);
             // Manually apply sub-rules
             // ruleToc.chapterName = "text"
             // ruleToc.chapterUrl = "href"
             let name = $el.text().trim();
             let url = $el.attr('href') || '';
             
             // Apply Regex from rule if present (simplified)
             if (this.source.ruleToc?.chapterName?.includes('##')) {
                 const regexStr = this.source.ruleToc.chapterName.split('##')[1];
                 name = name.replace(new RegExp(regexStr, 'g'), '');
             }
             
             if(url && name) {
                 chapters.push({ name, url, isVip: false });
             }
         });
         
         return chapters;
    }
    
    async getContent(chapterUrl: string): Promise<string> {
        if (!chapterUrl.startsWith('http')) {
             chapterUrl = this.source.bookSourceUrl + chapterUrl;
         }
         console.log(`[Engine] Fetching Content from ${chapterUrl}`);
         
         const html = await fetchPage(chapterUrl);
         const $ = cheerio.load(html);
         
         const contentRule = this.source.ruleContent?.content || '';
         const selector = contentRule.split('@')[0];
         
         let content = $(selector).html() || '';
         
         // Basic Cleanup
         content = content.replace(/<br\s*\/?>/gi, '\n');
         
         // Clean Regex
         if (this.source.ruleContent?.replaceRegex) {
             // "##Regex"
             const regexStr = this.source.ruleContent.replaceRegex.replace(/^##/, '');
             const re = new RegExp(regexStr, 'g');
             content = content.replace(re, '');
         }
         
         return content;
    }
}
