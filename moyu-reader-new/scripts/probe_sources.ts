import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { BookSource } from '../src/main/engine/types';

const SOURCE_FILE = path.join(__dirname, 'test_sources.json');

async function run() {
    console.log('--- Probing Sources ---');
    if (!fs.existsSync(SOURCE_FILE)) return;
    const sources: BookSource[] = JSON.parse(fs.readFileSync(SOURCE_FILE, 'utf-8'));
    
    console.log(`Scanning ${sources.length} sources...`);
    
    let activeCount = 0;
    const candidates = [];

    // Chunking to avoid 116 simultaneous requests
    const CHUNK_SIZE = 10;
    for (let i = 0; i < sources.length; i += CHUNK_SIZE) {
        const chunk = sources.slice(i, i + CHUNK_SIZE);
        const promises = chunk.map(async (source) => {
            if (!source.bookSourceUrl) return;
            try {
                // Short timeout, just checking connectivity
                const res = await axios.get(source.bookSourceUrl, { 
                    timeout: 5000, 
                    validateStatus: () => true 
                });
                if (res.status === 200) {
                    console.log(`[ALIVE] ${source.bookSourceName} (${source.bookSourceUrl})`);
                    activeCount++;
                    candidates.push(source.bookSourceName);
                }
            } catch (e) {
                // Ignore dead
            }
        });
        await Promise.all(promises);
        if (activeCount >= 5) break; 
    }
    
    console.log(`Found ${activeCount} active sources.`);
}

run();
