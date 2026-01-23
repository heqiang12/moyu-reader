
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
    initialized: boolean;
}

export const store = reactive<StoreState>({
    sources: [],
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
