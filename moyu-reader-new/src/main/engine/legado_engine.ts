import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import * as iconv from 'iconv-lite';
import { wrapper } from 'axios-cookiejar-support';
import { CookieJar, Cookie } from 'tough-cookie';
import * as xpath from 'xpath';
import { DOMParser, XMLSerializer } from 'xmldom';
import { JSONPath } from 'jsonpath-plus';
import { BookSource, BookItem, ChapterItem } from './types';

import * as fs from 'fs';
import * as path from 'path';
import { app, net } from 'electron'; 

const USER_DATA_PATH = app.getPath('userData');
const COOKIE_FILE = path.join(USER_DATA_PATH, 'cookies.json');

const jar = new CookieJar();
const client = wrapper(axios.create({ jar }));

// Load cookies on startup
(async () => {
    try {
        if (fs.existsSync(COOKIE_FILE)) {
            const cookiesJson = JSON.parse(fs.readFileSync(COOKIE_FILE, 'utf-8'));
            const { Cookie } = require('tough-cookie');
            for (const c of cookiesJson) {
                 try {
                     // Reconstruct strict cookie objects
                     const cookie = Cookie.fromJSON(c);
                     // We don't have URL context here easily, so we just add to jar if possible?
                     // Actually tough-cookie internal store might be better to hydrate directly.
                     // But for now, let's just use setCookie if we have domain.
                     // A better way is to use jar.serialize/deserialize if using a store that supports it.
                     // Standard MemoryCookieStore doesn't expose easy hydration.
                     // Let's rely on updateGlobalCookieJar to save and just use this for initial load if we can map it back.
                     // SIMPLIFICATION: Using updateGlobalCookieJar logic is better.
                     // Let's just create a helper to save JAR to disk.
                 } catch(e) {}
            }
            // Better approach: tough-cookie-file-store involves dependencies. 
            // Minimal approach: 
            // jar.toJSON() returns { "version": ..., "storeType": ..., "rejectPublicSuffixes": ..., "cookies": [...] }
            // We can hydrate from this.
            const serialized = fs.readFileSync(COOKIE_FILE, 'utf-8');
            jar.removeAllCookiesSync();
            const data = JSON.parse(serialized);
            if(data.cookies && Array.isArray(data.cookies)) {
                // Manually re-add checks? No, use fromJSON if the jar supports it. 
                // Tough-cookie doesn't have fromJSON on Jar.
                // It has serialize/deserialize.
                (jar as any)._importCookies(data); // Internal? Risky.
            }
        }
    } catch (e) { console.error('[Engine] Failed to load cookies', e); }
})();

// Helper to save cookies
const saveCookiesToDisk = async () => {
    try {
        const serialized = (jar as any).toJSON();
        fs.writeFileSync(COOKIE_FILE, JSON.stringify(serialized, null, 2));
        console.log('[Engine] Cookies saved to disk.');
    } catch (e) {
        console.error('[Engine] Failed to save cookies', e); 
    }
};

export const loadCookiesFromDisk = async () => {
    try {
        if (fs.existsSync(COOKIE_FILE)) {
            const json = fs.readFileSync(COOKIE_FILE, 'utf-8');
            const data = JSON.parse(json);
            if (data.cookies && Array.isArray(data.cookies)) {
                 for (const c of data.cookies) {
                     const domain = c.domain;
                     if (domain) {
                        // Reconstruct strict cookie objects
                        const url = 'http://' + (domain.startsWith('.') ? 'www' + domain : domain) + c.path;
                         try {
                            const cookie = Cookie.fromJSON(c);
                            if(cookie) {
                                await jar.setCookie(cookie.toString(), url, { ignoreError: true });
                            }
                         } catch(e) {}
                     }
                 }
                 console.log(`[Engine] Loaded ${data.cookies.length} cookies from disk.`);
            }
        }
    } catch (e) { console.error('[Engine] Failed to load cookies', e); }
};

// Initial Load
loadCookiesFromDisk();

export const updateGlobalCookieJar = async (cookies: any[], url: string) => {
    console.log(`[Engine] updateGlobalCookieJar: ${cookies.length} cookies for ${url}`);
    
    for (const c of cookies) {
        try {
            const key = c.name;
            const value = c.value;
            let domain = c.domain;
            
            // Domain Normalization for 80zw (wap -> root)
            // If domain is wap.80zw.la, we want it to apply to www.80zw.la too.
            // So we force it to .80zw.la
            if (domain && domain.includes('80zw.la')) {
                domain = '.80zw.la';
            }

            if (!domain) {
                try { domain = new URL(url).hostname; } catch(e) {}
            }
            
            const cookie = new Cookie({
                key: key,
                value: value,
                domain: domain, 
                path: c.path || '/',
                secure: c.secure,
                httpOnly: c.httpOnly,
                // If we set domain to .80zw.la, hostOnly must be false
                hostOnly: !domain || !domain.startsWith('.') 
            });
            
            // For 80zw, we might need to set it for both root and www to be safe?
            // tough-cookie handles domain matching. If we set domain=.80zw.la, it matches www.80zw.la.
            // We register it against the base URL.
            await jar.setCookie(cookie.toString(), url, { ignoreError: true });
            console.log(`[Engine] Stored: ${key}=${value.substring(0, 10)}... (Domain: ${domain})`);
        } catch (e) {
            console.error('[Engine] Cookie Store Failed:', e);
        }
    }
    
    // Save to disk
    await saveCookiesToDisk();
};

export class LegadoEngine {
    private mockAdapter: ((url: string) => string | null) | null = null;
    private browserBypass: ((url: string) => Promise<string>) | null = null; // Bypass Handler

    constructor(private source: BookSource) {}

    public setMockAdapter(handler: (url: string) => string | null) {
        this.mockAdapter = handler;
    }

    public setBrowserBypass(handler: (url: string) => Promise<string>) {
        this.browserBypass = handler;
    }

    private async fetchPage(url: string, options: AxiosRequestConfig & { charset?: string } = {}): Promise<string> {
        // Cleanup URL
        url = url.trim().replace(/\?&/g, '?');
        url = url.replace(/([^:])\/\//g, '$1/');
        
        console.log(`[Engine] fetchPage: ${url}`);
        
        if (this.mockAdapter) {
            const mock = this.mockAdapter(url);
            if (mock) {
                console.log(`[Engine] Mock HIT.`);
                return mock;
            }
        }

        // Strategy Check: For known strict WAFs, use Electron Native Net
        // 80zw, qiushu, etc.
        const useNative = url.includes('80zw') || url.includes('qiushu');
        if (useNative) {
            return this.fetchPageElectronNet(url, options);
        }

        // Force Axios for consistency with scripts and correct header handling
        return this.fetchPageAxios(url, options);
    }

    private async fetchPageElectronNet(url: string, options: AxiosRequestConfig & { charset?: string }): Promise<string> {
        console.log(`[Engine] Native Net Request: ${options.method || 'GET'} ${url}`);
        
        return new Promise((resolve, reject) => {
            const request = net.request({
                method: options.method || 'GET',
                url: url,
                // session: default session is used implicitly
            });

            // Set Headers
            const headers = {
                'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36',
                ...options.headers
            };
            if (!headers['Referer']) headers['Referer'] = this.source.bookSourceUrl; // Auto Referer

            for (const key in headers) {
                request.setHeader(key, headers[key] as string);
            }

            // Handle Body
            if (options.data) {
                if (typeof options.data === 'string') {
                    request.write(options.data);
                } else if (Buffer.isBuffer(options.data)) {
                    request.write(options.data);
                }
            }

            request.on('response', (response) => {
                const chunks: Buffer[] = [];
                response.on('data', (chunk) => chunks.push(chunk));
                response.on('end', () => {
                    const data = Buffer.concat(chunks);
                    console.log(`[Engine] Native Resp: ${response.statusCode}, Len: ${data.length}`);
                    
                    // Decode logic (reused)
                    let charset = options.charset || 'utf-8';
                    const contentType = response.headers['content-type'];
                    // content-type in net is array or string? usually array.
                    const ctStr = Array.isArray(contentType) ? contentType[0] : contentType;
                    
                    if (!options.charset || options.charset.toLowerCase() === 'utf-8') {
                        if (ctStr && ctStr.includes('charset=')) {
                            charset = ctStr.split('charset=')[1].trim();
                        } else if (url.includes('80zw')) {
                            charset = 'gbk';
                        }
                    }

                    if (/gbk|gb2312/i.test(charset)) {
                        resolve(iconv.decode(data, 'gbk'));
                    } else {
                        resolve(data.toString('utf8'));
                    }
                });
                response.on('error', (e) => reject(e));
            });

            request.on('error', (e) => {
                console.error('[Engine] Native Req Error:', e);
                reject(e);
            });

            request.end();
        });
    }

    private async fetchPageAxios(url: string, options: AxiosRequestConfig & { charset?: string }): Promise<string> {
        // ... (Existing Axios Logic for fallback) ...
        const headers: any = {
            // Mimic Legado Android for maximum compatibility with mobile rules and WAFs
            // Must match the bypass window UA in main.ts exactly!
            'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Mobile Safari/537.36',
            ...options.headers
        };
        
        // Ensure Referer is set for strict WAFs
        if (!headers['Referer']) {
            headers['Referer'] = this.source.bookSourceUrl;
        }

        // DEBUG: Inspect Cookies
        const currentCookies = await jar.getCookies(url);
        console.log(`[Engine] Req: ${url}`);
        console.log(`[Engine] Cookies: ${currentCookies.map(c => c.key + '=' + c.value).join('; ')}`);
        console.log(`[Engine] Headers:`, JSON.stringify(headers));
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

            console.log(`[Engine] Resp: ${response.status} ${response.statusText}, Len: ${response.data.length}`);

            let charset = options.charset || 'utf-8';
            const contentType = response.headers['content-type'];
            if (!options.charset || options.charset.toLowerCase() === 'utf-8') {
                if (contentType && contentType.includes('charset=')) {
                    charset = contentType.split('charset=')[1].trim();
                }
            }
            if (charset.toLowerCase() === 'utf-8') {
                if ((url.includes('80zw') && !url.includes('wap')) || url.includes('qiushu') || url.includes('qbtr')) {
                    charset = 'gbk';
                }
            }
            
            if (/gbk|gb2312/i.test(charset)) {
                return iconv.decode(response.data, 'gbk');
            }
            const html = Buffer.from(response.data).toString('utf8');

            // --- WAF Check & Bypass ---
            // Heuristic to detect 80zw style WAF or Cloudflare or similar
            // 80zw signature: <script src="/6VJ3ME00/3ejXa3ZsEp.js">
            // But let's be broader: if response is short and contains suspicious script
            const isSuspicious = html.includes('3ejXa3ZsEp.js') || 
                                 (html.length < 5000 && html.includes('check') && html.includes('script')) ||
                                 html.includes('challenge-form');

            if (isSuspicious) {
                 console.warn(`[Engine] WAF Detected for ${url}. Triggering bypass.`);
                 if (this.browserBypass) {
                     console.log(`[Engine] Triggering Browser Bypass...`);
                     try {
                         const cookieStr = await this.browserBypass(url);
                         if (cookieStr) {
                             console.log(`[Engine] Bypass Success. New Cookies: ${cookieStr}`);
                             // Update cookie jar
                             const cookies = cookieStr.split('; ');
                             cookies.forEach(c => {
                                 if (c.trim()) jar.setCookieSync(c.trim(), url);
                             });
                             
                             // Retry request with new cookies
                             return this.fetchPageAxios(url, options); // Recursive retry
                         }
                     } catch (bypassErr) {
                         console.error('[Engine] Bypass Failed:', bypassErr);
                     }
                 } else {
                     console.warn('[Engine] No bypass handler available.');
                 }
            }

            return html;
        } catch (e: any) {
            console.error(`[Engine] Axios Error: ${e.message}`);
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
        return this.parseCss(item, cssRule);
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
                java: {
                    ...java,
                    ajax: async (u: string) => this.ajax(u),
                    connect: async (u: string) => this.ajax(u)
                },
                source: {
                    getKey: () => this.source.bookSourceUrl
                },
                cookie: {
                    removeCookie: () => {}
                }
            };
            
            try {
               const result = await this.parseJs(context, jsCode); 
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
               } else if (typeof result === 'object') {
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
        
        // 1b. Check for legacy JSON config "url,{json}"
        const urlConfig = this.parseUrlConfig(url);
        url = urlConfig.url;
        method = urlConfig.method;
        body = urlConfig.body || body;
        headers = { ...headers, ...urlConfig.headers };
        const explicitCharset = urlConfig.charset;
        
        // Final Clean URL & Resolve Path
        if (!url.startsWith('http')) {
            const baseUrl = this.source.bookSourceUrl.replace(/\/$/, '');
            const urlPath = url.startsWith('/') ? url : '/' + url;
            url = baseUrl + urlPath;
        }
        // Remove redundant slashes in double slash patterns but keep https://
        url = url.replace(/([^:])\/\//g, '$1/');
        // Fix ?& to ?
        url = url.replace(/\?&/g, '?');

        let searchCharset = 'utf-8';
        if (explicitCharset) {
            searchCharset = explicitCharset.toLowerCase();
        } else if (this.source.searchUrl?.toLowerCase().includes('charset=gbk') || 
            this.source.searchUrl?.toLowerCase().includes('charset=gb2312') ||
            this.source.bookSourceUrl.includes('80zw') || 
            this.source.bookSourceUrl.includes('qiushu')) {
            searchCharset = 'gbk';
        }
        
        console.log(`[Engine] Search Charset: ${searchCharset}`); // DEBUG

        const encodedKey = /gbk|gb2312/i.test(searchCharset) ? 
            Array.from(iconv.encode(keyword, 'gbk')).map(b => '%' + b.toString(16).toUpperCase().padStart(2, '0')).join('') : 
            encodeURIComponent(keyword);

        url = url.replace('{{key}}', encodedKey); 
        
        if (body) {
             body = body.replace('{{key}}', encodedKey);
        }
        
        console.log(`[Engine] Search Req: ${method} ${url}`); // DEBUG
        console.log(`[Engine] Search Body: ${body}`); // DEBUG
        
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
            finalHeaders['Content-Type'] = `application/x-www-form-urlencoded; charset=${searchCharset}`;
        }

        const html = await this.fetchPage(url, {
            method: method,
            data: body,
            headers: finalHeaders,
            charset: searchCharset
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
                             const json = JSON.parse(trimmed);
                             isJson = true;
                             let rule = listRule;
                             if (rule.startsWith('@json:')) rule = rule.substring(6);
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
    
    public async ajax(url: string) {
        const { url: u, method, body, headers } = this.parseUrlConfig(url);
        return await this.fetchPage(u, { method, data: body, headers });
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
            ajax: async (url: string) => this.ajax(url),
            connect: async (url: string) => {
                const u = url;
                return {
                    body: () => ({
                        text: async () => await this.ajax(u)
                    })
                };
            }
        };
    }

    private parseUrlConfig(urlStr: string) {
         let method = 'GET';
         let headers = {};
         let body = undefined;
         let url = urlStr;
         let charset: string | undefined = undefined;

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
                charset = config.charset;
            } catch (e) { console.error('URL Config Error', e); }
         }
         return { url, method, body, headers, charset };
    }

    async getToc(bookUrl: string): Promise<ChapterItem[]> {
         // 1. Initial Fetch (Book Info Page)
         let { url, method, body, headers, charset: detailCharset } = this.parseUrlConfig(bookUrl);

         // Resolve relative URL
         if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + (url.startsWith('/') ? '' : '/') + url;
         }
         console.log(`[Engine] calling getToc with resolved URL: "${url}"`);
         
         let html = await this.fetchPage(url, { method, data: body, headers, charset: detailCharset });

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
                   html = await this.fetchPage(nextUrl, { method: cfg.method, data: cfg.body, headers: cfg.headers, charset: cfg.charset });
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
         let { url, method, body, headers, charset } = this.parseUrlConfig(chapterUrl);

         if (!url.startsWith('http')) {
             url = this.source.bookSourceUrl + (url.startsWith('/') ? '' : '/') + url;
         }
         console.log(`[Engine] Fetching Content from ${url}`);
         
         
         const html = await this.fetchPage(url, { method, data: body, headers, charset });
         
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
