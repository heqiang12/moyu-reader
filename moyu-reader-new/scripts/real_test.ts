
import { LegadoEngine } from './legado_engine';
import { BookSource } from './types';

const jsonSource: BookSource = {
    bookSourceUrl: 'https://jsonplaceholder.typicode.com',
    bookSourceName: 'JSON PlaceHolder Test',
    searchUrl: '/posts',
    ruleSearch: {
        bookList: '@json:$',
        name: '$.title',
        author: '@js:"User " + result.userId',
        bookUrl: '@js:"https://jsonplaceholder.typicode.com/posts/" + result.id',
        lastChapter: '$.body'
    }
};

async function main() {
    console.log('=== Starting Real-World Test using JSONPlaceholder ===');
    
    const engine = new LegadoEngine(jsonSource);
    
    // Disable Mock Adapter (ensure we go to network)
    engine.setMockAdapter(null);
    
    console.log('[Test] Searching for "dummy"... (Note: API returns all posts regardless of query usually)');
    const books = await engine.search('dummy');
    
    console.log(`[Test] Result Count: ${books.length}`);
    if (books.length > 0) {
        console.log('[Test] First 3 Results:');
        books.slice(0, 3).forEach((b, i) => {
            console.log(`--- Book ${i+1} ---`);
            console.log(`Title: ${b.name}`);
            console.log(`Author: ${b.author}`);
            console.log(`URL: ${b.url}`);
            console.log(`Preview: ${b.latestChapter?.substring(0, 50)}...`);
        });
    } else {
        console.error('[Test] Failed to find any items.');
    }
}

main().catch(console.error);
