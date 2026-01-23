import * as fs from 'fs';
import * as path from 'path';
import { LegadoEngine } from '../src/main/engine/legado_engine';
import { BookSource } from '../src/main/engine/types';

const SOURCE_FILE = path.join(__dirname, 'test_sources.json');

async function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function run() {
    console.log('--- Mass Source Validation Start ---');
    
    if (!fs.existsSync(SOURCE_FILE)) {
        console.error(`Source file not found: ${SOURCE_FILE}`);
        return;
    }

    const content = fs.readFileSync(SOURCE_FILE, 'utf-8');
    let sources: BookSource[] = [];
    try {
        sources = JSON.parse(content);
    } catch (e) {
        console.error('Failed to parse sources JSON');
        return;
    }

    console.log(`Loaded ${sources.length} sources.`);
    
    // Filter for known active sources from probe
    const targets = ['阅读助手', '全本同人', '八零小说'];
    const testSources = sources.filter(s => targets.some(t => s.bookSourceName.includes(t))); 
    const results: { name: string; url: string; status: string; reason?: string }[] = [];

    for (const source of testSources) {
        console.log(`\nTesting [${source.bookSourceName}] (${source.bookSourceUrl})...`);
        const engine = new LegadoEngine(source);
        const keyword = source.ruleSearch?.checkKeyWord || '我的';

        try {
            // 1. Search
            console.log(`  -> Search keyword: "${keyword}"`);
            const searchStart = Date.now();
            const searchResults = await engine.search(keyword);
            const searchTime = Date.now() - searchStart;

            if (searchResults.length === 0) {
                console.warn(`  [FAIL] Search returned 0 items. Time: ${searchTime}ms`);
                results.push({ name: source.bookSourceName, url: source.bookSourceUrl, status: 'FAIL', reason: 'Search 0 results' });
                continue;
            }
            console.log(`  [OK] Search found ${searchResults.length} books. Time: ${searchTime}ms`);

            // 2. TOC
            const firstBook = searchResults[0];
            console.log(`  -> Get TOC for: ${firstBook.name} (${firstBook.url})`);
            const toc = await engine.getToc(firstBook.url);
            if (toc.length === 0) {
                 console.warn(`  [FAIL] TOC returned 0 chapters.`);
                 results.push({ name: source.bookSourceName, url: source.bookSourceUrl, status: 'FAIL', reason: 'TOC 0 chapters' });
                 continue;
            }
            console.log(`  [OK] TOC found ${toc.length} chapters.`);

            // 3. Content
            const firstChapter = toc[0];
            console.log(`  -> Get Content for: ${firstChapter.name} (${firstChapter.url})`);
            const content = await engine.getContent(firstChapter.url);
            if (!content || content.length < 50) {
                 console.warn(`  [FAIL] Content too short or empty.`);
                 results.push({ name: source.bookSourceName, url: source.bookSourceUrl, status: 'FAIL', reason: 'Content empty/short' });
                 continue;
            }
            console.log(`  [OK] Content preview: ${content.substring(0, 50).replace(/\n/g, ' ')}...`);
            
            results.push({ name: source.bookSourceName, url: source.bookSourceUrl, status: 'PASS' });

        } catch (e: any) {
            console.error(`  [ERROR] Exception: ${e.message}`);
            results.push({ name: source.bookSourceName, url: source.bookSourceUrl, status: 'ERROR', reason: e.message });
        }

        // Polite delay
        await sleep(1000);
    }

    console.log('\n--- Summary ---');
    console.table(results);
    
    const passed = results.filter(r => r.status === 'PASS').length;
    console.log(`Total: ${testSources.length}, Passed: ${passed}, Failed: ${testSources.length - passed}`);
}

run();
