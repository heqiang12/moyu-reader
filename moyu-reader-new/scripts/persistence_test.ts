
import { promises as fs } from 'fs';
import path from 'path';
import * as os from 'os';

// Mock app path
const userDataPath = path.join(os.tmpdir(), 'moyu-reader-test-userdata');
const SOURCES_FILE = path.join(userDataPath, 'sources.json');

async function ensureDir(dir: string) {
    try {
        await fs.access(dir);
    } catch {
        await fs.mkdir(dir, { recursive: true });
    }
}

async function loadSources() {
    try {
        console.log(`[TEST] Loading sources from ${SOURCES_FILE}`);
        const data = await fs.readFile(SOURCES_FILE, 'utf-8');
        const json = JSON.parse(data);
        console.log(`[TEST] Loaded ${json.length} sources.`);
        return json;
    } catch (e) {
        console.log(`[TEST] Load failed (expected for first run):`, (e as Error).message);
        return [];
    }
}

async function saveSources(sources: any[]) {
    try {
        console.log(`[TEST] Saving ${sources.length} sources to ${SOURCES_FILE}`);
        await ensureDir(path.dirname(SOURCES_FILE));
        await fs.writeFile(SOURCES_FILE, JSON.stringify(sources, null, 2), 'utf-8');
        console.log(`[TEST] Saved successfully.`);
    } catch (e) {
        console.error('[TEST] Save failed:', e);
    }
}

async function runTest() {
    await ensureDir(userDataPath);
    
    // 1. Initial Load
    let sources = await loadSources();
    if (sources.length === 0) {
        console.log('[TEST] Initial state empty, creating mock source...');
        sources.push({
            bookSourceName: "Persistence Test Source",
            bookSourceUrl: "http://test.com",
            enabled: true
        });
        await saveSources(sources);
    }

    // 2. Reload to verify
    const reloaded = await loadSources();
    if (reloaded.length > 0 && reloaded[0].bookSourceName === "Persistence Test Source") {
        console.log('[TEST] SUCCESS: Persistence Verified!');
    } else {
        console.error('[TEST] FAILED: Data not persisted.');
    }
}

runTest();
