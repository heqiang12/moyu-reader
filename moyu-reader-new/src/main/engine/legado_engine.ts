import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import * as iconv from 'iconv-lite';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar } from 'tough-cookie';
import * as xpath from 'xpath';
import { DOMParser, XMLSerializer } from 'xmldom';
import { JSONPath } from 'jsonpath-plus';
import { BookSource, BookItem, ChapterItem } from './types';

const jar = new CookieJar();
const client = wrapper(axios.create({ jar }));


export class LegadoEngine {
    private mockAdapter: ((url: string) => string | null) | null = null;

    constructor(private source: BookSource) {}

    public setMockAdapter(handler: (url: string) => string | null) {
        this.mockAdapter = handler;
    }

    private async fetchPage(url: string, options: AxiosRequestConfig = {}): Promise<string> {
        console.log(`[Engine] fetchPage: ${url}`);
        
        if (this.mockAdapter) {
            const mock = this.mockAdapter(url);
            if (mock) {
                console.log(`[Engine] Mock HIT.`);
                return mock;
            }
        }

        // Dynamic import to support both Node scripts (debugging) and Electron Main
        let net: any;
        try {
            const electron = require('electron');
            net = electron.net;
        } catch (e) {
            console.warn('[Engine] electron.net not available, falling back to axios');
        }

        if (!net) {
             // Fallback for debug scripts
             return this.fetchPageAxios(url, options);
        }

        return new Promise((resolve, reject) => {
            const method = options.method || 'GET';
            const request = net.request({
                method,
                url,
                redirect: 'follow'
            });

            // Default Headers (Mimic Browser)
            request.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            if (!options.headers?.['Referer']) {
               // Logic to set referer? Or default?
               // net.request manages some headers.
            }
            
            if (options.headers) {
                for (const [key, value] of Object.entries(options.headers)) {
                    if (value) request.setHeader(key, value as string);
                }
            }

            // Auto-fix Content-Type for POST
            if (method === 'POST' && !request.getHeader('Content-Type')) {
                request.setHeader('Content-Type', 'application/x-www-form-urlencoded');
            }

            request.on('response', (response: any) => {
                const chunks: Buffer[] = [];
                response.on('data', (chunk: Buffer) => chunks.push(chunk));
                response.on('end', () => {
                    const buffer = Buffer.concat(chunks);
                    let charset = 'utf-8';
                    const contentType = response.headers['content-type'];
                    if (contentType && Array.isArray(contentType) && contentType[0].includes('charset=')) {
                        charset = contentType[0].split('charset=')[1].trim();
                    } else if (typeof contentType === 'string' && contentType.includes('charset=')) {
                        charset = contentType.split('charset=')[1].trim();
                    }

                    // Heuristic
                   if (url.includes('80zw') || url.includes('qiushu') || (this.source.bookSourceUrl && this.source.bookSourceUrl.includes('80zw'))) {
                        charset = 'gbk';
                    }

                    let decoded: string;
                    if (/gbk|gb2312/i.test(charset)) {
                        decoded = iconv.decode(buffer, 'gbk');
                    } else {
                        decoded = buffer.toString();
                    }
                    console.log(`[Engine] Response Length: ${decoded.length}`);
                    resolve(decoded);
                });
            });

            request.on('error', (error: any) => {
                console.error(`[Engine] Net Error: ${error.message}`);
                reject(error);
            });

            if (options.data) {
                request.write(options.data);
            }
            
            request.end();
        });
    }

    private async fetchPageAxios(url: string, options: AxiosRequestConfig): Promise<string> {
        // ... (Existing Axios Logic for fallback) ...
        const headers: any = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
            ...options.headers
        };
        // Auto-fix GBK POST
        if (options.method === 'POST' && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }
        try {
            const response = await client({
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
            if (url.includes('80zw') || url.includes('qiushu') || (this.source.bookSourceUrl && this.source.bookSourceUrl.includes('80zw'))) {
                charset = 'gbk';
            }
            if (/gbk|gb2312/i.test(charset)) {
                return iconv.decode(response.data, 'gbk');
            }
            return response.data.toString();
        } catch (e) {
            console.error(`[Engine] Axios Error: ${e}`);
            return '';
        }
    }

    /**
     * Parse a rule string like: "class.foo@tag.a@text##Regex"
     */
    /**
     * Master Rule Dispatcher
     */
    private parseRule(context: any, ruleStr: string): string | string[] {
        if (!ruleStr) return '';

        // 1. Identify Rule Type
        if (ruleStr.startsWith('@xpath:')) {
            return this.parseXpath(context, ruleStr.substring(7));
        }
        if (ruleStr.startsWith('//')) { // XPath implicit
             return this.parseXpath(context, ruleStr);
        }
        
        if (ruleStr.startsWith('@json:') || ruleStr.startsWith('$.')) {
            const rule = ruleStr.startsWith('@json:') ? ruleStr.substring(6) : ruleStr;
            return this.parseJson(context, rule);
        }
        
        if (ruleStr.startsWith('@js:')) {
            return this.parseJs(context, ruleStr.substring(4));
        }

        // Default: CSS Selector
        let cssRule = ruleStr;
        if (ruleStr.startsWith('@css:')) {
            cssRule = ruleStr.substring(5);
        }
        return this.parseCss(context, cssRule);
    }
    
    // --- Specific Parsers ---

    private parseCss(context: any, ruleStr: string): string | string[] {
        // 1. Split Regex Replacement: ##
        const parts = ruleStr.split('##');
        const selectorPart = parts[0];
        const regexPart = parts.length > 1 ? parts[1] : null;
        const replacementPart = parts.length > 2 ? parts[2] : ''; 

        // 2. Split Selector Flow: @
        const flows = selectorPart.split('@');
        
        let currentContext = context;
        let result: string | string[] = '';

        for (let i = 0; i < flows.length; i++) {
            const flow = flows[i].trim();
            if (!flow) continue;

            // Check operation type
            if (['text', 'textNodes', 'html', 'href', 'src', 'title', 'alt'].includes(flow)) {
                 // Final Extraction Step
                 if (currentContext.length && !currentContext.find) { // Heuristic for Array/Collection
                     // If we have a list 
                     const ctx = currentContext as any[];
                      // @ts-ignore
                     result = ctx.map((el: any) => this.extractAttr(cheerio.load(el).root(), flow)).get ? ctx.map((el: any) => this.extractAttr(cheerio.load(el).root(), flow)).get() : ctx.map((el: any) => this.extractAttr(cheerio.load(el).root(), flow));
                 } else {
                     result = this.extractAttr(currentContext, flow);
                 }
            } else {
                let cssSelector = flow;
                let index: number | null = null;
                
                const segments = flow.split('.');
                if (segments.length > 1 && /^-?\d+$/.test(segments[segments.length - 1])) {
                    index = parseInt(segments.pop()!);
                    cssSelector = segments.join('.');
                }
                
                if (cssSelector.startsWith('id.')) {
                    cssSelector = '#' + cssSelector.substring(3);
                } else if (cssSelector.startsWith('class.')) {
                    cssSelector = '.' + cssSelector.substring(6);
                }

                const $ = currentContext as any;
                let selection = $.find ? $.find(cssSelector) : $(cssSelector);
                
                if (index !== null) {
                    if (index < 0) {
                         selection = selection.eq(selection.length + index);
                    } else {
                         selection = selection.eq(index);
                    }
                }
                
                currentContext = selection;
            }
        }

        if (regexPart) {
            const regex = new RegExp(regexPart, 'g');
            if (Array.isArray(result)) {
                result = result.map(s => s.replace(regex, replacementPart));
            } else if (typeof result === 'string') {
                result = result.replace(regex, replacementPart);
            }
        }

        return result;
    }

    private parseXpath(context: any, rule: string): string | string[] {
        let xmlStr = '';
        // 1. Extract XML/HTML String from Context
        if (typeof context === 'string') {
            xmlStr = context;
        } else if (context && typeof context === 'object') {
             if (typeof context.html === 'function') {
                 // Cheerio Loaded Object or Selection
                 xmlStr = context.html() || ''; 
             } else if (Array.isArray(context)) {
                 // Array of Cheerio objects? Join them? 
                 // XPath usually applies to a single document. 
                 // If we have a list, we might ideally map. 
                 // But for simplicity, we assume we want to query a fresh document or the first element.
                 // Ideally, the caller should handle lists.
                 if (context.length > 0 && typeof context[0].html === 'function') {
                     xmlStr = context.map((c: any) => c.html()).join('\n');
                 }
             }
        }
        
        if (!xmlStr) {
             console.warn(`[Engine] parseXpath: Empty context string.`);
             return '';
        }

        try {
            // 2. Parse to DOM
            // Note: xmldom is strict. We suppress errors for loose HTML.
            const doc = new DOMParser({
                errorHandler: {
                    warning: () => {},
                    error: () => {},
                    fatalError: () => {},
                },
            }).parseFromString(xmlStr, 'text/html');

            // 3. Select
            const nodes = xpath.select(rule, doc);

            // 4. Map Results
            if (Array.isArray(nodes)) {
                return nodes.map((node: any) => {
                    // Attribute
                    if (node.nodeType === 2) return node.value;
                    // Text
                    if (node.nodeType === 3) return node.data;
                    // Element - Serialize back to string
                    return node.toString();
                });
            } else if (typeof nodes === 'object' && nodes !== null) {
                 // Single Node
                 const node = nodes as any;
                 if (node.nodeType === 2) return node.value;
                 if (node.nodeType === 3) return node.data;
                 return node.toString();
            } else {
                // Scalar (string, number, boolean)
                return String(nodes);
            }
        } catch (error) {
            console.error(`[Engine] XPath Error: ${error}`, { rule });
            return '';
        }
    }

    private parseJson(context: any, rule: string): string | string[] {
        try {
             let jsonDoc = context;
             // Ensure context is JSON object
             if (typeof context === 'string') {
                 try {
                     jsonDoc = JSON.parse(context);
                 } catch {
                     // If parsing fails, maybe it's not JSON.
                     // But if rule is JSON, we must try.
                     console.warn(`[Engine] parseJson: Context is string but not valid JSON`);
                     return '';
                 }
             } else if (context && typeof context.html === 'function') {
                 // If passed cheerio object, try to get text?
                 // Usually means mismatched rule/content types.
                 // Try getting body text just in case
                 try {
                     jsonDoc = JSON.parse(context.text());
                 } catch {
                     return '';
                 }
             }

             const result = JSONPath({ path: rule, json: jsonDoc, wrap: false });
             
             // Normalize result
             if (Array.isArray(result)) {
                 // If elements are objects, stringify them? 
                 // Or keep as objects? Legado engine expects strings mostly for display, 
                 // but for intermediate steps (like bookList) it might need objects.
                 // However, rule output is typed as string | string[].
                 // For now, stringify objects.
                 return result.map(r => typeof r === 'object' ? JSON.stringify(r) : String(r));
             }
             return typeof result === 'object' ? JSON.stringify(result) : String(result);

        } catch (error) {
            console.error(`[Engine] JSONPath Error: ${error}`, { rule });
            return '';
        }
    }

    private parseJs(context: any, script: string): string | string[] {
        try {
            // Context injection
            // result: the current result in the pipe
            // baseUrl: ?
            // java: legacy interface (mocked)
            const result = context; 
            const java = {
                log: console.log,
                ajax: (url: string) => { console.log('Mock Ajax:', url); return ''; }
            };
            
            // Safe Eval? No, using Function used as sandbox
            // Note: This is NOT strictly safe. 
            const func = new Function('result', 'java', `
                try {
                    ${script.includes('return') ? script : 'return ' + script}
                } catch(e) { return null; }
            `);
            
            const output = func(result, java);
            return output === null ? '' : output;
        } catch (error) {
             console.error(`[Engine] JS Error: ${error}`);
             return '';
        }
    }

    private extractAttr($el: any, attr: string): string {
        const el = $el;
        if (attr === 'textNodes') {
             return el.contents().filter((_: any, e: any) => e.type === 'text').text();
        }
        if (attr === 'text') return el.text().trim();
        if (attr === 'html') return el.html() || '';
        if (attr === 'href') return el.attr('href') || '';
        if (attr === 'src') return el.attr('src') || '';
        return '';
    }
    
    // --- Public API ---

    async search(keyword: string): Promise<BookItem[]> {
        console.log(`[Engine] Search START for: "${keyword}"`);
        
        // Warm up Cookie
        try {
            await this.fetchPage(this.source.bookSourceUrl);
        } catch (e) {
            console.error('[Engine] Warmup failed (ignoring):', e);
        }
        
        // 1. Build URL
        let url = this.source.searchUrl || '';
        let method = 'GET';
        let body = null;
        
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
        
        // Replace placeholders
        if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + url;
        }
        url = url.replace('{{key}}', encodeURIComponent(keyword)); 
        
        if (body) {
             const buf = iconv.encode(keyword, 'gbk');
             const encodedKey = Array.from(buf).map(b => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('');
             body = body.replace('{{key}}', encodedKey);
        }
        
        // Cache Buster
        if (method === 'POST') {
             url += (url.includes('?') ? '&' : '?') + 't=' + Date.now();
        }

        console.log(`[Engine] Fetching ${method} ${url}`);
        const html = await this.fetchPage(url, {
            method: method,
            data: body,
            headers: {
               'Content-Type': method === 'POST' ? 'application/x-www-form-urlencoded; charset=gbk' : undefined
            }
        });

        // 2. Parse List
        const listRule = this.source.ruleSearch?.bookList;
        const books: BookItem[] = [];
        let items: any[] = [];

        try {
            if (listRule) {
                 if (listRule.startsWith('//') || listRule.startsWith('@xpath:')) {
                    // XPath
                    const rule = listRule.replace('@xpath:', '');
                    const doc = new DOMParser().parseFromString(html, 'text/html');
                    const nodes = xpath.select(rule, doc);
                    if (Array.isArray(nodes)) items = nodes;
                    else if (nodes) items = [nodes];
                } else if (listRule.startsWith('$.') || listRule.startsWith('@json:')) {
                    // JSON
                    const rule = listRule.startsWith('@json:') ? listRule.substring(6) : listRule;
                    const json = JSON.parse(html);
                    const result = JSONPath({path: rule, json, wrap: false});
                    if (Array.isArray(result)) items = result;
                    else if (result) items = [result];
                } else {
                    // CSS
                    let val = listRule;
                    if (val.startsWith('@css:')) val = val.substring(5);
                    const $ = cheerio.load(html);
                    const selection = $(val);
                    items = selection.toArray().map(el => $(el));
                }
            }
        } catch (e) {
             console.error('List Parsing Error', e);
        }
        
        console.log(`[Debug] Found ${items.length} items.`);

        const mapRule = (context: any, rule?: string) => {
             // @ts-ignore
            if (!rule) return '';
             // @ts-ignore
            const val = this.parseRule(context, rule);
            return Array.isArray(val) ? val.join(' ') : val;
        };

        items.forEach((item) => {
            try {
                books.push({
                    name: String(mapRule(item, this.source.ruleSearch?.name)),
                    author: String(mapRule(item, this.source.ruleSearch?.author)),
                    url: String(mapRule(item, this.source.ruleSearch?.bookUrl)),
                    cover: String(mapRule(item, this.source.ruleSearch?.coverUrl)),
                    latestChapter: String(mapRule(item, this.source.ruleSearch?.lastChapter))
                });
            } catch (e) {
                console.error('Error parsing book item:', e);
            }
        });

        return books;
    }
    
    async getToc(bookUrl: string): Promise<ChapterItem[]> {
         // Resolve relative URL
         if (!bookUrl.startsWith('http')) {
             bookUrl = this.source.bookSourceUrl + (bookUrl.startsWith('/') ? '' : '/') + bookUrl;
         }
         console.log(`[Engine] calling getToc with resolved URL: "${bookUrl}"`);
         
         const html = await this.fetchPage(bookUrl);
         
         const listRule = this.source.ruleToc?.chapterList;
         const chapters: ChapterItem[] = [];
         let items: any[] = [];

         // Helper to parse list
         try {
             if(listRule) {
                 if (listRule.startsWith('//') || listRule.startsWith('@xpath:')) {
                    const rule = listRule.replace('@xpath:', '');
                    const doc = new DOMParser().parseFromString(html, 'text/html');
                    const nodes = xpath.select(rule, doc);
                    items = Array.isArray(nodes) ? nodes : [nodes];
                 } else if (listRule.startsWith('$.') || listRule.startsWith('@json:')) {
                    const rule = listRule.startsWith('@json:') ? listRule.substring(6) : listRule;
                    const json = JSON.parse(html);
                    const result = JSONPath({path: rule, json, wrap: false});
                    items = Array.isArray(result) ? items.concat(result) : items.concat([result]);
                 } else {
                     // CSS
                     let css = listRule;
                     if (css.startsWith('@css:')) css = css.substring(5);
                     // Fix old prefixes
                     css = css.replace(/id\./g, '#').replace(/class\./g, '.').replace(/@/g, ' '); 
                     
                     const $ = cheerio.load(html);
                     items = $(css).toArray().map(el => $(el));
                 }
             }
         } catch(e) { console.error('TOC List Error', e); }

         console.log(`[Debug] getToc found ${items.length} items.`);

         const mapRule = (context: any, rule?: string) => {
            if (!rule) return '';
            // @ts-ignore
            const val = this.parseRule(context, rule);
            return Array.isArray(val) ? val.join(' ') : val;
        };

         items.forEach((item) => {
             const name = String(mapRule(item, this.source.ruleToc?.chapterName)).trim();
             const url = String(mapRule(item, this.source.ruleToc?.chapterUrl));
             if(name && url) {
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
         
         const html = await this.fetchPage(chapterUrl);
         const $ = cheerio.load(html);
         
         const contentRule = this.source.ruleContent?.content || '';
         let selector = contentRule.split('@')[0];
         if (selector.startsWith('id.')) {
             selector = '#' + selector.substring(3);
         } else if (selector.startsWith('class.')) {
             selector = '.' + selector.substring(6);
         }
         
         console.log(`[Debug] Content Selector: ${selector}`);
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
