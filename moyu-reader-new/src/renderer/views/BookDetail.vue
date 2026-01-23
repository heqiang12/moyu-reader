
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { store, fetchChapters } from '../store';

const loading = ref(false);

const book = computed(() => store.currentBook);
const chapters = computed(() => store.chapters);

onMounted(async () => {
    if (book.value && chapters.value.length === 0) {
        loading.value = true;
        await fetchChapters(book.value.url);
        loading.value = false;
    }
});

const formatDate = (ts: number) => {
    return new Date(ts).toLocaleDateString();
};
</script>

<template>
  <div class="h-full flex flex-col gap-6" v-if="book">
      <!-- Header Info -->
      <div class="flex gap-6 p-6 bg-white dark:bg-slate-800 rounded-xl shadow-lg shadow-slate-200/50 dark:shadow-slate-900/50">
          <div class="w-32 h-44 bg-slate-200 dark:bg-slate-700 rounded-lg overflow-hidden shrink-0 shadow-md">
              <img v-if="book.cover || book.coverUrl" :src="book.cover || book.coverUrl" class="w-full h-full object-cover" />
              <div v-else class="w-full h-full flex items-center justify-center text-4xl">📖</div>
          </div>
          
          <div class="flex-1 flex flex-col gap-2">
              <h1 class="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-purple-600">{{ book.name }}</h1>
              <div class="text-lg text-slate-500">{{ book.author }}</div>
              <div class="text-xs px-2 py-1 rounded bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400 w-fit">
                  {{ book.sourceName }}
              </div>
              <div class="mt-auto text-sm text-slate-400">
                  Updated: {{ book.latestChapterTime || 'Unknown' }}
              </div>
          </div>
      </div>

      <!-- Chapter List -->
      <div class="flex-1 bg-white dark:bg-slate-800 rounded-xl shadow-lg shadow-slate-200/50 dark:shadow-slate-900/50 overflow-hidden flex flex-col">
          <div class="p-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
              <h2 class="font-bold text-lg">目录 ({{ chapters.length }})</h2>
              <button @click="fetchChapters(book.url)" class="text-sm text-indigo-500 hover:text-indigo-600">
                  Refresh
              </button>
          </div>
          
          <div class="flex-1 overflow-y-auto p-4 custom-scrollbar">
              <div v-if="loading" class="flex justify-center py-10">
                  <div class="animate-spin text-2xl">⏳</div>
              </div>
              
              <div v-else-if="chapters.length === 0" class="text-center py-10 text-slate-400">
                  暂无章节或加载失败
              </div>
              
              <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  <div v-for="(chapter, idx) in chapters" :key="idx" 
                      class="p-2 rounded hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer text-sm truncate text-slate-700 dark:text-slate-300 transition-colors">
                      {{ chapter.name }}
                  </div>
              </div>
          </div>
      </div>
  </div>
</template>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
    width: 6px;
}
.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 3px;
}
.dark .custom-scrollbar::-webkit-scrollbar-thumb {
    background: #475569;
}
</style>
