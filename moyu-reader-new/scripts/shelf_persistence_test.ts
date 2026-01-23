
import { promises as fs } from 'fs';
import path from 'path';
import * as os from 'os';

// Mock app path
const userDataPath = path.join(os.tmpdir(), 'moyu-reader-test-userdata');
const SHELF_FILE = path.join(userDataPath, 'bookshelf.json');

async function ensureDir(dir: string) {
    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
}

async function loadShelf() {
    try {
        console.log(`[TEST] Loading shelf from ${SHELF_FILE}`);
        const data = await fs.readFile(SHELF_FILE, 'utf-8');
        const json = JSON.parse(data);
        console.log(`[TEST] Loaded ${json.length} books.`);
        return json;
    } catch (e) {
        console.log(`[TEST] Load failed (expected for first run):`, (e as Error).message);
        return [];
    }
}

async function saveShelf(books: any[]) {
    try {
        console.log(`[TEST] Saving ${books.length} books to ${SHELF_FILE}`);
        await ensureDir(path.dirname(SHELF_FILE));
        await fs.writeFile(SHELF_FILE, JSON.stringify(books, null, 2), 'utf-8');
        console.log(`[TEST] Saved successfully.`);
    } catch (e) {
        console.error('[TEST] Save failed:', e);
    }
}

async function runTest() {
    await ensureDir(userDataPath);
    
    // 1. Initial Load
    let shelf = await loadShelf();
    if (shelf.length === 0) {
        console.log('[TEST] Initial state empty, creating mock book...');
        shelf.push({
            name: "Test Book",
            url: "http://test.com/book/1",
            author: "Tester",
            sourceName: "Test Source",
            addedAt: Date.now()
        });
        await saveShelf(shelf);
    }

    // 2. Reload to verify
    const reloaded = await loadShelf();
    if (reloaded.length > 0 && reloaded[0].name === "Test Book") {
        console.log('[TEST] SUCCESS: Bookshelf Persistence Verified!');
    } else {
        console.error('[TEST] FAILED: Bookshelf data not persisted.');
    }
}

runTest();
