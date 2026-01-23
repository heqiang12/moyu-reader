import * as fs from 'fs';
import * as path from 'path';
import { LegadoEngine } from './legado_engine';
import { BookSource } from './types';

async function main() {
    // 1. Load Source
    const sourcePath = path.join(__dirname, 'test-source.json');
    if (!fs.existsSync(sourcePath)) {
        console.error('Test source not found!');
        return;
    }
    const source: BookSource = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
    console.log(`[Demo] Loaded Source: ${source.bookSourceName}`);

    const engine = new LegadoEngine(source);

    // 2. Search
    const keyword = '凡人修仙';
    console.log(`\n--- Step 1: Searching for "${keyword}" ---`);
    const books = await engine.search(keyword);
    
    if (books.length === 0) {
        console.error('No books found. Check search rules or network.');
        return;
    }
    
    console.log(`Found ${books.length} books.`);
    books.slice(0, 3).forEach((b, i) => console.log(`${i}. [${b.name}] by ${b.author} (@ ${b.latestChapter})`));

    // 3. Get TOC
    const targetBook = books[0];
    console.log(`\n--- Step 2: Fetching TOC for "${targetBook.name}" ---`);
    console.log(`Url: ${targetBook.url}`);
    
    const chapters = await engine.getToc(targetBook.url);
    
    if (chapters.length === 0) {
        console.error('No chapters found. Check TOC rules.');
        return;
    }
    
    console.log(`Found ${chapters.length} chapters.`);
    console.log('First 5 chapters:');
    chapters.slice(0, 5).forEach((c, i) => console.log(`${i}. ${c.name}`));

    // 4. Get Content
    // Pick a chapter from the middle to avoid "intro" chapters sometimes
    const targetChapter = chapters[Math.min(10, chapters.length - 1)]; 
    console.log(`\n--- Step 3: Fetching Content for "${targetChapter.name}" ---`);
    console.log(`Url: ${targetChapter.url}`);
    
    const content = await engine.getContent(targetChapter.url);
    
    if (!content) {
         console.error('No content found.');
    } else {
         console.log('Content Preview (First 200 chars):');
         console.log(content.substring(0, 200) + '...');
    }
}

main().catch(err => console.error(err));
