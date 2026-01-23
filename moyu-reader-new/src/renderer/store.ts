
import { reactive } from 'vue';

export interface BookSource {
  bookSourceName: string;
  bookSourceUrl: string;
  bookSourceGroup?: string;
  enabled: boolean;
  status?: 'valid' | 'invalid' | 'slow' | 'checking';
  latency?: number;
  message?: string;
  ruleSearch?: {
      checkKeyWord?: string;
      [key: string]: any;
  };
  [key: string]: any;
}

interface StoreState {
    sources: BookSource[];
    bookshelf: any[];
    currentBook?: any;
    chapters: any[];
    initialized: boolean;
}

export const store = reactive<StoreState>({
    sources: [],
    bookshelf: [],
    currentBook: undefined,
    chapters: [],
    initialized: false
});

// --- Actions ---

export const loadSources = async () => {
    try {
        // @ts-ignore
        const saved = await window.electronAPI.loadSources();
        if (saved && saved.length > 0) {
            store.sources = saved;
        } else {
             // Init with default if empty
             store.sources = [
                  {
                      bookSourceName: 'JSONPlaceholder API',
                      bookSourceUrl: 'https://jsonplaceholder.typicode.com',
                      bookSourceGroup: 'Dev',
                      enabled: true,
                      status: 'valid',
                      latency: 45
                  }
             ];
        }
    } catch(e) {
        console.error('Store: Failed to load sources', e);
    } finally {
        store.initialized = true;
    }
};

export const saveSources = async () => {
    try {
        // @ts-ignore
        await window.electronAPI.saveSources(JSON.parse(JSON.stringify(store.sources)));
    } catch(e) {
        console.error('Store: Failed to save sources', e);
    }
};

export const addSource = async (source: BookSource) => {
    store.sources.unshift(source);
    await saveSources();
};

export const removeSources = async (indices: number[]) => {
    // Sort descending to safe delete
    indices.sort((a, b) => b - a);
    indices.forEach(i => store.sources.splice(i, 1));
    await saveSources();
};

export const updateSource = async (index: number, source: BookSource) => {
    store.sources[index] = source;
    await saveSources();
};

// --- Bookshelf Actions ---

export const loadShelf = async () => {
    try {
        // @ts-ignore
        const saved = await window.electronAPI.loadShelf();
        if (saved) {
             store.bookshelf = saved;
        }
    } catch(e) {
        console.error('Store: Failed to load shelf', e);
    }
}

export const saveShelf = async () => {
    try {
        // @ts-ignore
        await window.electronAPI.saveShelf(JSON.parse(JSON.stringify(store.bookshelf)));
    } catch(e) {
        console.error('Store: Failed to save shelf', e);
    }
}

export const addToShelf = async (book: any) => {
    // Check duplication (by URL)
    if (store.bookshelf.some(b => b.url === book.url)) {
        return; // Already exists
    }
    const newBook = { 
        ...book, 
        addedAt: Date.now() 
    };
    store.bookshelf.unshift(newBook);
    await saveShelf();
};

export const removeFromShelf = async (bookUrl: string) => {
    const index = store.bookshelf.findIndex(b => b.url === bookUrl);
    if (index !== -1) {
        store.bookshelf.splice(index, 1);
        await saveShelf();
    }
};

// --- Book Detail Actions ---

export const setCurrentBook = (book: any) => {
    store.currentBook = book;
    store.chapters = []; // Reset chapters on book switch
};

export const fetchChapters = async (bookUrl: string) => {
    if (!store.currentBook) return;
    
    // Helper to normalize strings (remove all whitespace and lower case)
    const normalize = (str: string) => str.replace(/\s+/g, '').toLowerCase();

    // Find the source for this book
    const rawTargetName = store.currentBook.sourceName;
    const targetName = normalize(rawTargetName);
    
    // Log available sources for debugging
    const validSources = store.sources.map(s => s.bookSourceName);
    // console.log('[Store] Available sources:', validSources);

    const source = store.sources.find(s => normalize(s.bookSourceName) === targetName);
    
    console.log(`[Store] fetchChapters: target='${rawTargetName}' -> norm='${targetName}'`);

    if (!source) {
        console.error('[Store] Source match failed!');
        console.error(`[Store] Target: [${rawTargetName}] (len: ${rawTargetName.length})`);
        console.error(`[Store] Available Candidates:`, store.sources.map(s => `[${s.bookSourceName}]`));
        return;
    }

    try {
        console.log(`[Store] Fetching chapters from ${source.bookSourceName}...`);
        // @ts-ignore
        const chapters = await window.electronAPI.getBookToc(JSON.parse(JSON.stringify(source)), bookUrl);
        
        console.log(`[Store] getBookToc result:`, chapters ? `${chapters.length} items` : 'null');

        if (chapters && Array.isArray(chapters)) {
            store.chapters = chapters;
            console.log(`[Store] Loaded ${chapters.length} chapters.`);
        } else {
            console.warn('[Store] No chapters returned or invalid format');
            store.chapters = [];
        }
    } catch (e: any) {
        console.error('[Store] Failed to fetch chapters:', e.message);
        store.chapters = [];
    }
};
