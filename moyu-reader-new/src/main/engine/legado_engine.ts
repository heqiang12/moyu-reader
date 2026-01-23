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
                timeout: 15000,
                validateStatus: () => true, 
            });

            let charset = 'utf-8';
            const contentType = response.headers['content-type'];
            if (contentType && contentType.includes('charset=')) {
                charset = contentType.split('charset=')[1].trim();
            }
            // Heuristic (Exclude WAP which is UTF-8)
            if ((url.includes('80zw') || url.includes('qiushu')) && !url.includes('wap.80zw')) {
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
    private async parseRule(context: any, ruleStr: string): Promise<string | string[]> {
        if (!ruleStr) return '';

        // 0. Handle Template Replacement {{...}}
        if (ruleStr.includes('{{') && ruleStr.includes('}}')) {
             const matches = ruleStr.match(/{{(.*?)}}/g) || [];
             for (const match of matches) {
                 const rule = match.substring(2, match.length - 2);
                 try {
                     // Recursively parse the rule inside {{ }}
                     const val = await this.parseRule(context, rule);
                     const valStr = Array.isArray(val) ? val.join('') : String(val);
                     ruleStr = ruleStr.replace(match, valStr);
                 } catch(e) {}
             }
        }

        // Unwrap context if it's the wrapper {result, java, ...}
        const item = context && context.result !== undefined && context.java ? context.result : context;

        // Heuristic: If context is plain object (not cheerio), assume JSON logic (implicit @json:)
        // Cheerio objects usually have .cheerio, .html(), or are functions
        const isCheerio = item && (
            (item.cheerio !== undefined) || 
            (typeof item.html === 'function') || 
            (typeof item === 'function') || // Cheerio function
            (Array.isArray(item) && item.length > 0 && item[0] && typeof item[0].html === 'function')
        );

        // If not cheerio and is object, and rule has no prefix (or starts with $.), treat as JSON
        if (!isCheerio && typeof item === 'object' && item !== null && (!ruleStr.startsWith('@') || ruleStr.startsWith('@json:') || ruleStr.startsWith('$.'))) {
             const rule = ruleStr.startsWith('@json:') ? ruleStr.substring(6) : ruleStr;
             return this.parseJson(item, rule);
        }
        if (ruleStr.startsWith('@xpath:')) {
            return this.parseXpath(item, ruleStr.substring(7));
        }
        if (ruleStr.startsWith('//')) { // XPath implicit
             return this.parseXpath(item, ruleStr);
        }
        
        if (ruleStr.startsWith('@json:') || ruleStr.startsWith('$.')) {
            const rule = ruleStr.startsWith('@json:') ? ruleStr.substring(6) : ruleStr;
            return this.parseJson(item, rule);
        }
        if (ruleStr.startsWith('@js:')) {
            // Pass FULL context (with java) to parseJs
            return await this.parseJs(context, ruleStr.substring(4));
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

    private injectImplicitReturn(script: string): string {
        const lines = script.trim().split('\n');
        if (lines.length === 0) return script;
        
        let lastLineIndex = lines.length - 1;
        while (lastLineIndex >= 0 && !lines[lastLineIndex].trim()) {
            lastLineIndex--;
        }
        if (lastLineIndex < 0) return script;
        
        const lastLine = lines[lastLineIndex];
        const trimmedLast = lastLine.trim();
        
        // Simple heuristic: if not starting with keyword, prepend return
        if (!/^(var|let|const|if|for|while|do|try|throw|return|function|class|switch|case|default|break|continue|debugger)\b/.test(trimmedLast)) {
             lines[lastLineIndex] = 'return ' + lastLine;
        }
        return lines.join('\n');
    }

    private getJavaMock() {
        const crypto = require('crypto');
        
        class MockCipher {
            key: any; iv: any; algo: string;
            constructor(algo: string) { this.algo = algo; }
            init(mode: number, keyObj: any, ivObj: any) {
                this.key = keyObj.key;
                this.iv = ivObj.iv;
            }
            doFinal(data: any) {
                // Assuming AES/CBC/PKCS5Padding -> aes-128-cbc
                // Key length determines variant? Key is 16 bytes -> 128 bit.
                const cipher = crypto.createDecipheriv('aes-128-cbc', Buffer.from(this.key), Buffer.from(this.iv));
                cipher.setAutoPadding(true); // PKCS5 is default
                let decrypted = cipher.update(Buffer.from(data));
                decrypted = Buffer.concat([decrypted, cipher.final()]);
                return decrypted.toString('utf8');
            }
        }

        // Mock class mimicking JavaImporter behavior for 'with' statement
        class JavaImporter {
            [key: string]: any;
            constructor() {
                this.importPackage = () => {};
                // Mock Classes used by 阅读助手
                this.Base64 = { 
                    getDecoder: () => ({ 
                        decode: (str: string) => Buffer.from(str, 'base64') 
                    }) 
                };
                this.SecretKeySpec = (key: any, algo: string) => ({ key, algo });
                this.IvParameterSpec = (iv: any) => ({ iv });
                this.Cipher = {
                    getInstance: (transform: string) => new MockCipher(transform)
                };
                this.Arrays = {
                    copyOfRange: (arr: any, from: number, to: number) => {
                        const buf = Buffer.from(arr);
                        return buf.slice(from, to);
                    }
                };
                // Mock Java String with getBytes
                this.String = function(item: any) {
                    const str = String(item);
                    const wrapper: any = new String(str);
                    wrapper.getBytes = (charset?: string) => {
                        const encoding = (charset ? charset.replace('UTF-8', 'utf8').toLowerCase() : 'utf8') as any;
                        return Buffer.from(str, encoding);
                    };
                    return wrapper;
                } as any;
                
                // Expose Packages for standard imports (ignored but prevents crash)
                this.Packages = {}; 
            }
        }
        return JavaImporter;
    }

    private async parseJs(context: any, script: string): Promise<string> {
        try {
            const page = context && context.page ? context.page : 1;
            const key = context && context.key ? context.key : '';
            
            // 1. Handle Replacement {{...}} within script
            let finalScript = script;
            // Async replacement loop
            const matches = finalScript.match(/{{(.*?)}}/g) || [];
            for (const match of matches) {
                const rule = match.substring(2, match.length - 2);
                try {
                    const ctx = { result: context.result !== undefined ? context.result : context, java: context.java };
                    const val = await this.parseRule(ctx, rule); 
                    const valStr = Array.isArray(val) ? val.join('') : String(val);
                    finalScript = finalScript.replace(match, valStr);
                } catch(e) {}
            }

            // 2. Inject await for java.ajax/connect
            finalScript = finalScript.replace(/java\.ajax\(/g, 'await java.ajax(');
            finalScript = finalScript.replace(/java\.connect\(/g, 'await java.connect(');
            
            // 3. Inject Implicit Return
            finalScript = this.injectImplicitReturn(finalScript);

            // Unpack context or use defaults
            const result = context && context.result !== undefined ? context.result : context;
            const java = context && context.java ? context.java : this.createJavaContext();
            const source = context && context.source ? context.source : this.source;
            const cookie = context && context.cookie ? context.cookie : { removeCookie: () => {} };
            const baseUrl = context && context.baseUrl ? context.baseUrl : this.source.bookSourceUrl;
            const JavaImporter = this.getJavaMock();
            const Packages = { java: { lang: {}, util: {} }, javax: { crypto: {} } };

            // Run in async function IIFE
            const runner = new Function('result', 'java', 'source', 'cookie', 'page', 'key', 'JavaImporter', 'Packages', 'baseUrl', `
                return (async () => {
                    try {
                        ${finalScript}
                    } catch(e) {
                        java.log('JS Eval Error: ' + e.message);
                        java.log('Script: ' + ${JSON.stringify(finalScript)});
                        return null;
                    }
                })();
            `);
            
            const output = await runner(result, java, source, cookie, page, key, JavaImporter, Packages, baseUrl);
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
        
        if (!this.source.searchUrl) return [];

        let url = (this.source.searchUrl || '').trim();
        let method = 'GET';
        let body = '';
        let headers: any = {};
        
        // Hoist java for shared use in mapRule
        const java = { 
            put: (k: string, v: any) => { (this as any)[k] = v; return v; },
            get: (k: string) => (this as any)[k],
            md5Encode: (str: string) => {
                const crypto = require('crypto');
                return crypto.createHash('md5').update(str).digest('hex');
            },
            log: console.log
        };

        // 1a. Handle @js: or <js> in searchUrl
        if (url.startsWith('@js:') || url.startsWith('<js>')) {
            const jsCode = url.substring(url.indexOf(':') + 1);
            const context = {
                key: keyword,
                page: 1, // Default page 1 for search
                java: java,
                source: {
                    getKey: () => this.source.bookSourceUrl
                },
                cookie: {
                    removeCookie: () => {}
                }
            };
            
            
            try {
               const result = await this.parseJs(context, jsCode); 
               // parseJs returns string/string[]. We need to adapt it or use evalJs logic manually if parseJs is too limited.
               // Actually parseJs creates a new function.
               
               if (typeof result === 'string') {
                   // Check if result implies a JSON config: "url, {options}"
                   const jsonMatch = result.match(/(.+?),\s*(\{.*\})/);
                   if (jsonMatch) {
                        url = jsonMatch[1];
                        try {
                            const options = JSON.parse(jsonMatch[2]);
                            method = options.method || method;
                            body = options.body || body;
                            headers = options.headers || headers;
                        } catch(e) {}
                   } else {
                       url = result;
                   }
               } else if (typeof result === 'object') { // Should not happen with parseJs signature, but let's be safe if we change it
                   const r = result as any;
                   url = r.url || url;
                   method = r.method || method;
                   body = r.body || body;
                   headers = r.headers || headers;
               }
            } catch(e) {
                console.error('[Engine] JS Search URL Error:', e);
            }
        }
        
        // 1b. Check for legacy JSON config "url,{json}" (if not handled by JS above or JS returned comma string)
        if (url.includes(',{')) {
            const splitIndex = url.indexOf(',{');
            const urlPart = url.substring(0, splitIndex);
            const jsonPart = url.substring(splitIndex + 1);
            try {
                const config = JSON.parse(jsonPart);
                url = urlPart;
                method = config.method || method; // Preserve if set by JS
                body = config.body || body;
                headers = {...headers, ...config.headers};
            } catch (e) {
                console.error('Failed to parse searchUrl JSON', e);
            }
        }
        
        // Replace placeholders
        if (!url.startsWith('http')) {
             if (this.source.bookSourceUrl.endsWith('/') && url.startsWith('/')) {
                 url = this.source.bookSourceUrl + url.substring(1);
             } else if (!this.source.bookSourceUrl.endsWith('/') && !url.startsWith('/')) {
                 url = this.source.bookSourceUrl + '/' + url;
             } else {
                 url = this.source.bookSourceUrl + url;
             }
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
        
        const finalHeaders: any = {
            'Referer': this.source.bookSourceUrl,
            ...headers
        };
        if (method === 'POST' && !finalHeaders['Content-Type']) {
            finalHeaders['Content-Type'] = 'application/x-www-form-urlencoded; charset=gbk';
        }

        const html = await this.fetchPage(url, {
            method: method,
            data: body,
            headers: finalHeaders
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
                } else {
                    // Check for JSON response first
                    let isJson = false;
                    try {
                        const trimmed = html.trim();
                        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                             const json = JSON.parse(html);
                             isJson = true;
                             // Heuristic: If strict JSON rule or implicit default
                             let rule = listRule;
                             if (rule.startsWith('@json:')) rule = rule.substring(6);
                             // If it starts with $. or just alphanumeric properties
                             if (!rule.startsWith('$.') && !rule.startsWith('@')) {
                                 rule = '$.' + rule;
                             }
                             const result = JSONPath({path: rule, json, wrap: false});
                             if (Array.isArray(result)) items = result;
                             else if (result) items = [result];
                        }
                    } catch(e) {}
                    
                    if (!isJson) {
                         // CSS (Default for HTML)
                        let val = listRule;
                        if (val.startsWith('@css:')) val = val.substring(5);
                        const $ = cheerio.load(html);
                        const selection = $(val);
                        items = selection.toArray().map(el => $(el));
                    }
                }
            }
        } catch (e) {
             console.error('List Parsing Error', e);
        }
        
        if (items.length === 0) {
            console.log(`[Debug] Found 0 items. Response preview: ${html.substring(0, 500)}`);
        } else {
            console.log(`[Debug] Found ${items.length} items.`);
        }

        const mapRule = async (item: any, rule?: string) => {
             // @ts-ignore
            if (!rule) return '';
             // @ts-ignore
            // Pass the stateful java object alongside the item
            const ruleContext = {
                result: item,
                java: java // The java object from search scope
            };
            const val = await this.parseRule(ruleContext, rule);
            return Array.isArray(val) ? val.join(' ') : val;
        };

        for (const item of items) {
            try {
                books.push({
                    name: String(await mapRule(item, this.source.ruleSearch?.name)),
                    author: String(await mapRule(item, this.source.ruleSearch?.author)),
                    url: String(await mapRule(item, this.source.ruleSearch?.bookUrl)),
                    cover: String(await mapRule(item, this.source.ruleSearch?.coverUrl)),
                    latestChapter: String(await mapRule(item, this.source.ruleSearch?.lastChapter))
                });
            } catch (e) {
                console.error('Error parsing book item:', e);
            }
        }

        return books;
    }
    
    private createJavaContext() {
        return {
            put: (k: string, v: any) => { (this as any)[k] = v; return v; },
            get: (k: string) => (this as any)[k],
            md5Encode: (str: string) => {
                const crypto = require('crypto');
                return crypto.createHash('md5').update(str).digest('hex');
            },
            log: console.log,
            ajax: async (url: string) => {
                const { url: u, method, body, headers } = this.parseUrlConfig(url);
                return await this.fetchPage(u, { method, data: body, headers });
            },
            connect: async (url: string) => {
                 // Simplified connect - same as ajax for now
                const { url: u, method, body, headers } = this.parseUrlConfig(url);
                return {
                    body: () => {
                         // This is tricky. connect().body() implies sync return? 
                         // But we replaced java.connect() with await java.connect().
                         // So it returns THIS object.
                         // But if caller does .body().text()?
                         // We can't make .text() async if the script doesn't expect it.
                         // BUT Legado java.connect(url) returns Connection object.
                         // Connection.execute().body() ...
                         // This is hard to mock async if chain is sync.
                         // Hopefully source uses simple ajax(url).
                         // For now throw error or return promise-like object?
                         // If script is await-transformed: 
                         // await java.connect(url) -> returns Obj.
                         // Obj.body() -> returns Obj. 
                         // If any method does IO, it won't work.
                         // Fortunately 阅读助手 uses java.ajax(url).
                         return "Not Implemented";
                    }
                }
            }
        };
    }

    private parseUrlConfig(urlStr: string) {
         let method = 'GET';
         let headers = {};
         let body = undefined;
         let url = urlStr;

         if (urlStr.includes(',{')) {
            const splitIndex = urlStr.indexOf(',{');
            const urlPart = urlStr.substring(0, splitIndex);
            const jsonPart = urlStr.substring(splitIndex + 1);
            try {
                const config = JSON.parse(jsonPart);
                url = urlPart;
                method = config.method || method;
                body = config.body;
                headers = config.headers || {};
            } catch (e) { console.error('URL Config Error', e); }
         }
         return { url, method, body, headers };
    }

    async getToc(bookUrl: string): Promise<ChapterItem[]> {
         // 1. Initial Fetch (Book Info Page)
         let { url, method, body, headers } = this.parseUrlConfig(bookUrl);

         // Resolve relative URL
         if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + (url.startsWith('/') ? '' : '/') + url;
         }
         console.log(`[Engine] calling getToc with resolved URL: "${url}"`);
         
         let html = await this.fetchPage(url, { method, data: body, headers });

         // 2. Check for ruleBookInfo.tocUrl redirection
         if (this.source.ruleBookInfo?.tocUrl) {
              console.log('[Engine] Resolving separate TOC URL...');
              let context: any = html;
              try {
                  const trimmed = html.trim();
                  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                      context = JSON.parse(html);
                  } else {
                      context = cheerio.load(html);
                  }
              } catch(e) {}
              
              const java = this.createJavaContext();
              
              // Handle 'init' rule to narrow context (critical for 阅读助手)
              if (this.source.ruleBookInfo.init) {
                  try {
                      if (!this.source.ruleBookInfo.init.startsWith('@')) {
                           // Simple rule (JSONPath or CSS)
                           // Reuse parseRule logic or manual JSONPath?
                           // parseRule handles it if we pass it correctly.
                           // But parseRule returns string/array. We want Object.
                           // If JSONPath allows returning object? Yes.
                           // But parseRule flattens to string/array of strings usually for fields.
                           // For 'init', we want the RAW object.
                           let initPath = this.source.ruleBookInfo.init;
                           if (!initPath.startsWith('$.') && !initPath.startsWith('@')) {
                               initPath = '$.' + initPath;
                           }
                           
                           if (initPath.startsWith('$.')) {
                               const initRes = JSONPath({path: initPath, json: context, wrap: false});
                               if (initRes) context = initRes;
                           }
                      }
                  } catch(e) { console.error('Init Rule Error', e); }
              }

              // Inject 'bid' if possible (from context.id or bookUrl)
              if (context && typeof context === 'object' && context.id) {
                  java.put('bid', context.id);
              } else {
                  // Try regex from url
                  const bidMatch = bookUrl.match(/[?&]id=(\d+)/);
                  if (bidMatch) java.put('bid', bidMatch[1]);
              }

              const ctx = { result: context, java, baseUrl: bookUrl };
              
              const tocUrlRaw = String(await this.parseRule(ctx, this.source.ruleBookInfo.tocUrl));
              if (tocUrlRaw && tocUrlRaw !== bookUrl) {
                   const cfg = this.parseUrlConfig(tocUrlRaw);
                   let nextUrl = cfg.url;
                   // Resolve relative
                   if (!nextUrl.startsWith('http')) {
                        nextUrl = this.source.bookSourceUrl + (nextUrl.startsWith('/') ? '' : '/') + nextUrl;
                   }
                   console.log(`[Engine] Fetching Real TOC URL: ${nextUrl}`);
                   html = await this.fetchPage(nextUrl, { method: cfg.method, data: cfg.body, headers: cfg.headers });
              }
         }
         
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
                 } else {
                     // Check for JSON response first
                    let isJson = false;
                    try {
                        const trimmed = html.trim();
                        if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                             const json = JSON.parse(html);
                             isJson = true;
                             // Heuristic: If strict JSON rule or implicit default
                             let rule = listRule;
                             if (rule.startsWith('@json:')) rule = rule.substring(6);
                             // If it starts with $. or just alphanumeric properties
                             if (!rule.startsWith('$.') && !rule.startsWith('@')) {
                                 rule = '$.' + rule;
                             }
                             const result = JSONPath({path: rule, json, wrap: false});
                             items = Array.isArray(result) ? items.concat(result) : items.concat([result]);
                        }
                    } catch(e) {}

                    if (!isJson) {
                         // CSS
                         let css = listRule;
                         if (css.startsWith('@css:')) css = css.substring(5);
                         // Fix old prefixes
                         css = css.replace(/id\./g, '#').replace(/class\./g, '.').replace(/@/g, ' '); 
                         
                         const $ = cheerio.load(html);
                         items = $(css).toArray().map(el => $(el));
                    }
                 }
             }
         } catch(e) { console.error('TOC List Error', e); }
         
         // Filter undefined/null items to prevent crash
         items = items.filter(i => i !== undefined && i !== null);

         console.log(`[Debug] getToc found ${items.length} items.`);
         console.log(`[Debug] HTML preview: ${html.substring(0, 200)}`);
         if (items.length > 0) {
             const str = JSON.stringify(items[0]);
             console.log('[Debug] Item 0:', str ? str.substring(0, 200) : 'undefined');
         }

         const mapRule = async (context: any, rule?: string) => {
            if (!rule) return '';
            // @ts-ignore
            const val = await this.parseRule(context, rule);
            return Array.isArray(val) ? val.join(' ') : val;
        };

         for (const item of items) {
             const name = String(await mapRule(item, this.source.ruleToc?.chapterName)).trim();
             const url = String(await mapRule(item, this.source.ruleToc?.chapterUrl));
             if(name && url) {
                 chapters.push({ name, url, isVip: false });
             }
         }
         
         return chapters;
    }
    
    async getContent(chapterUrl: string): Promise<string> {
         let { url, method, body, headers } = this.parseUrlConfig(chapterUrl);

         if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + (url.startsWith('/') ? '' : '/') + url;
         }
         console.log(`[Engine] Fetching Content from ${url}`);
         
         
         const html = await this.fetchPage(url, { method, data: body, headers });
         
         const contentRule = this.source.ruleContent?.content || '';
         let content = '';

         // Implicit JSON Check or Explicit JS Rule
         let isJson = false;
         try {
             // 1. Check if rule is @js
             if (contentRule.startsWith('@js:')) {
                 const ctx = { result: html, java: this.createJavaContext(), baseUrl: url };
                 content = String(await this.parseRule(ctx, contentRule));
                 isJson = true; 
             } else {
                 const trimmed = html.trim();
                 if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
                     const json = JSON.parse(html);
                     isJson = true;
                     // Use parseRule to handle rule resolution
                     const ctx = { result: json, java: this.createJavaContext(), baseUrl: url };
                     content = String(await this.parseRule(ctx, contentRule));
                 }
             }
         } catch(e) {}

         if (!isJson) {
             const $ = cheerio.load(html);
             let selector = contentRule.split('@')[0];
         if (selector.startsWith('id.')) {
             selector = '#' + selector.substring(3);
         } else if (selector.startsWith('class.')) {
             selector = '.' + selector.substring(6);
         }
         
         console.log(`[Debug] Content Selector: ${selector}`);
         content = $(selector).html() || '';
         
         // Basic Cleanup
         content = content.replace(/<br\s*\/?>/gi, '\n');
         
         // Clean Regex
         if (this.source.ruleContent?.replaceRegex) {
             // "##Regex"
             const regexStr = this.source.ruleContent.replaceRegex.replace(/^##/, '');
             const re = new RegExp(regexStr, 'g');
             content = content.replace(re, '');
         }
         }
         
         return content;
    }
}
