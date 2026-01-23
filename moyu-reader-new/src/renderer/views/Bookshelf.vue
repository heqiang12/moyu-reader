
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { store, loadShelf, removeFromShelf } from '../store';

onMounted(async () => {
    // Ensure shelf is loaded
    await loadShelf();
});

const books = computed(() => store.bookshelf);

const handleRemove = async (book: any) => {
    if (confirm(`确定要从书架移除《${book.name}》吗？`)) {
        await removeFromShelf(book.url);
    }
};

const openReader = (book: any) => {
    alert(`Coming Soon: Open Reader for ${book.name}`);
    // Future: Navigation to Reader
};

</script>

<template>
    <div class="h-full flex flex-col animate-fade-in">
        <!-- Header -->
        <div class="flex justify-between items-center mb-6">
            <div>
                <h2 class="text-2xl font-bold">我的书架</h2>
                <p class="text-slate-500 text-sm">已收藏 {{ books.length }} 本好书</p>
            </div>
            <!-- Future: Sort/Filter -->
        </div>

        <!-- Books Grid -->
        <div class="flex-1 overflow-auto pr-2 pb-20">
             <div v-if="books.length === 0" class="h-64 flex flex-col items-center justify-center text-slate-400">
                 <div class="text-4xl mb-4">📚</div>
                 <p>书架空空如也</p>
                 <p class="text-sm mt-2">快去“智能搜索”添加一些书籍吧</p>
             </div>

             <div v-else class="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-6">
                 <div v-for="(book, index) in books" :key="index" 
                     class="group relative flex flex-col gap-3 cursor-pointer"
                     @click="openReader(book)"
                 >
                     <div class="relative aspect-[2/3] rounded-xl overflow-hidden shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl ring-1 ring-slate-900/5 dark:ring-white/10 bg-slate-200 dark:bg-slate-700">
                         <img v-if="book.cover" :src="book.cover" class="w-full h-full object-cover" loading="lazy" />
                         <div v-else class="w-full h-full flex items-center justify-center text-4xl">📖</div>
                         
                         <!-- Hover Overlay -->
                         <div class="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors"></div>

                         <!-- Source Tag -->
                         <div class="absolute top-2 left-2 px-2 py-0.5 bg-black/50 backdrop-blur-md text-white text-[10px] rounded-full">
                             {{ book.sourceName }}
                         </div>

                         <!-- Delete Button -->
                         <button @click.stop="handleRemove(book)" 
                             class="absolute top-2 right-2 p-1.5 bg-white/90 text-rose-500 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white shadow-sm"
                             title="移除">
                             <span class="i-carbon-trash-can text-sm">🗑️</span>
                         </button>
                     </div>
                     
                     <div class="space-y-1">
                         <h3 class="font-bold text-slate-800 dark:text-slate-100 truncate text-sm" :title="book.name">{{ book.name }}</h3>
                         <div class="text-xs text-slate-500 truncate">{{ book.author }}</div>
                         <div v-if="book.kind" class="text-[10px] text-slate-400 truncate border border-slate-200 dark:border-slate-700 rounded w-fit px-1">{{ book.kind }}</div>
                     </div>
                 </div>
             </div>
        </div>
    </div>
</template>
