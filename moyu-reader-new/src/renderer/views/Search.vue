
<script setup lang="ts">
import { ref, computed } from 'vue';
import { store, addToShelf, setCurrentBook } from '../store';

const searchQuery = ref('');
const isSearching = ref(false);
const searchResults = ref<any[]>([]);
const searchErrors = ref<string[]>([]);

// Only search enabled sources
const enabledSources = computed(() => store.sources.filter(s => s.enabled));

const performSearch = async () => {
    const query = searchQuery.value.trim();
    if (!query) return;

    isSearching.value = true;
    searchResults.value = [];
    searchErrors.value = [];

    const promises = enabledSources.value.map(async (source) => {
        try {
            // @ts-ignore
            const results = await window.electronAPI.searchSource(JSON.parse(JSON.stringify(source)), query);
            
            // Append source info to each result
            const items = results.map((item: any) => ({
                ...item,
                sourceName: source.bookSourceName,
                sourceIcon: source.bookSourceUrl + '/favicon.ico' // Naive icon
            }));
            
            searchResults.value.push(...items);
        } catch (e) {
            console.error(`Search failed for ${source.bookSourceName}`, e);
            searchErrors.value.push(`${source.bookSourceName}: ${(e as Error).message}`);
        }
    });

    await Promise.allSettled(promises);
    isSearching.value = false;
};

const handleKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
        performSearch();
    }
};

const handleAddToShelf = async (book: any) => {
    await addToShelf(book);
};

const isInShelf = (bookUrl: string) => {
    return store.bookshelf.some(b => b.url === bookUrl);
};
</script>

<template>
    <div class="h-full flex flex-col animate-fade-in">
        <!-- Search Header -->
        <div class="mb-8 text-center space-y-6 mt-10">
            <h2 class="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 to-purple-500">
                全网搜索
            </h2>
            
            <div class="max-w-2xl mx-auto relative group">
                <div class="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full blur opacity-20 group-hover:opacity-40 transition duration-500"></div>
                <input type="text" v-model="searchQuery" @keydown="handleKeydown" placeholder="搜索书名或作者..." 
                    class="relative w-full px-6 py-4 bg-white dark:bg-slate-800 rounded-full shadow-xl border-0 ring-1 ring-slate-900/5 focus:ring-2 focus:ring-indigo-500 outline-none text-lg transition-all placeholder:text-slate-400"
                    :disabled="isSearching"
                />
                <button @click="performSearch" :disabled="isSearching"
                    class="absolute right-2 top-2 bottom-2 px-6 rounded-full bg-indigo-500 hover:bg-indigo-600 text-white font-medium transition disabled:opacity-50 disabled:cursor-not-allowed">
                    <span v-if="isSearching" class="animate-spin inline-block">⏳</span>
                    <span v-else>搜索</span>
                </button>
            </div>

            <div v-if="enabledSources.length === 0" class="text-amber-500 text-sm">
                ⚠️ 当前没有启用的书源，请先在“书源管理”中添加或启用。
            </div>
            <div v-else class="text-slate-400 text-sm">
                将从 {{ enabledSources.length }} 个已启用书源中搜索
            </div>
        </div>

        <!-- Results Area -->
        <div class="flex-1 overflow-auto px-4 pb-20">
            <!-- Loading Skeleton -->
            <div v-if="isSearching && searchResults.length === 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div v-for="i in 6" :key="i" class="h-32 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse"></div>
            </div>

            <!-- Empty State -->
            <div v-if="!isSearching && searchResults.length === 0 && searchQuery" class="text-center text-slate-400 py-20">
                未找到相关书籍
                <div v-if="searchErrors.length > 0" class="mt-4 text-xs text-rose-400 text-left max-w-lg mx-auto bg-rose-50 dark:bg-rose-900/20 p-4 rounded-lg">
                    <div class="font-bold mb-2">部分书源搜索失败：</div>
                    <div v-for="(err, i) in searchErrors" :key="i">{{ err }}</div>
                </div>
            </div>

            <!-- Result Grid -->
            <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                <div v-for="(book, index) in searchResults" :key="index"
                    class="group relative bg-white dark:bg-slate-800 rounded-xl p-4 shadow-sm hover:shadow-lg transition-all ring-1 ring-slate-900/5 dark:ring-white/5 cursor-pointer flex gap-4 overflow-hidden"
                    @click="setCurrentBook(book)"
                >
                    <!-- Cover (Uses simple placeholder if no cover) -->
                    <div class="w-16 h-24 flex-shrink-0 bg-slate-200 dark:bg-slate-700 rounded-md overflow-hidden relative group-hover:scale-105 transition-transform duration-300">
                         <img v-if="book.cover" :src="book.cover" class="w-full h-full object-cover" loading="lazy" @error="(e: any) => e.target.style.display='none'" />
                         <div v-else class="w-full h-full flex items-center justify-center text-2xl">📖</div>
                    </div>

                    <!-- Info -->
                    <div class="flex-1 min-w-0 flex flex-col">
                        <h3 class="font-bold text-slate-800 dark:text-slate-100 truncate text-lg group-hover:text-indigo-500 transition-colors" :title="book.name">
                            <span v-html="book.name"></span> <!-- Allow simple highlighting if needed -->
                        </h3>
                        <div class="text-sm text-slate-500 dark:text-slate-400 truncate mt-1">
                            {{ book.author }}
                        </div>
                        <div class="mt-auto flex items-center justify-between">
                            <span class="text-xs px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-medium truncate max-w-[100px]">
                                {{ book.sourceName }}
                            </span>
                            <span v-if="book.kind" class="text-xs text-slate-400 truncate max-w-[80px]">{{ book.kind }}</span>
                        </div>
                        
                        <!-- Add to Shelf Button -->
                        <div class="absolute right-4 bottom-4 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button v-if="!isInShelf(book.url)" 
                                 @click.stop="handleAddToShelf(book)"
                                 class="p-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg shadow-lg shadow-indigo-500/30 transition transform hover:scale-110"
                                 title="加入书架">
                                 <span class="i-carbon-add">➕</span>
                             </button>
                             <div v-else class="px-2 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-xs rounded-lg font-bold">
                                 已在书架
                             </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>
