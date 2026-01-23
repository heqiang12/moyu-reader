
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import SourceManager from './views/SourceManager.vue';
import Search from './views/Search.vue';
import Bookshelf from './views/Bookshelf.vue';
import BookDetail from './views/BookDetail.vue';
import { store, setCurrentBook, loadSources } from './store';

const activeTab = ref('bookshelf');

onMounted(async () => {
    if (!store.initialized) {
        await loadSources();
    }
});
</script>

<template>
  <div class="flex h-screen w-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-sans selection:bg-indigo-500/30">
    <!-- Glass Sidebar -->
    <aside class="w-64 flex flex-col pt-10 pb-4 px-4 bg-white/70 dark:bg-slate-800/80 backdrop-blur-xl border-r border-slate-200/50 dark:border-slate-700/50 z-20 drag-region">
        <!-- Logo Area -->
        <div class="mb-8 px-4 flex items-center gap-3 no-drag">
            <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 shadow-lg shadow-indigo-500/30"></div>
            <h1 class="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-purple-600 dark:from-indigo-400 dark:to-purple-400">
                摸鱼阅读
            </h1>
        </div>

        <!-- Navigation -->
        <nav class="flex-1 space-y-1 no-drag">
            <!-- Back Button (only when in detail view) -->
            <button v-if="store.currentBook" @click="setCurrentBook(undefined)"
                class="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/50 transition-all duration-200">
                <span>⬅️</span>
                <span>返回列表</span>
            </button>

            <template v-else>
                <button @click="activeTab = 'bookshelf'" 
                    :class="[
                        'w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group',
                        activeTab === 'bookshelf' 
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium' 
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/50'
                    ]">
                    <span :class="activeTab === 'bookshelf' ? 'i-carbon-notebook' : 'i-carbon-notebook'">📚</span>
                    <span>书架</span>
                </button>
                <button @click="activeTab = 'search'" 
                    :class="[
                        'w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group',
                        activeTab === 'search' 
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium' 
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/50'
                    ]">
                    <span>🔍</span>
                    <span>智能搜索</span>
                </button>
                <button @click="activeTab = 'sources'"
                    :class="[
                        'w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group',
                        activeTab === 'sources' 
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-medium' 
                            : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/50'
                    ]">
                    <span>🌐</span>
                    <span>书源管理</span>
                </button>
            </template>
        </nav>

        <!-- User/Settings -->
        <div class="mt-auto pt-4 border-t border-slate-200/50 dark:border-slate-700/50 no-drag">
            <button class="flex items-center gap-3 px-4 py-2 w-full rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                <div class="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700"></div>
                <div class="text-xs text-left">
                    <div class="font-medium">User Pro</div>
                    <div class="text-slate-400">设置</div>
                </div>
            </button>
        </div>
    </aside>

    <!-- Main Content -->
    <main class="flex-1 flex flex-col relative overflow-hidden bg-slate-50/50 dark:bg-slate-900/50">
        <!-- Custom TitleBar Drag Area -->
        <div class="h-8 w-full drag-region absolute top-0 left-0 z-50"></div>

        <!-- Content Slot -->
        <div class="flex-1 overflow-auto p-8 pt-12">
             <div v-if="store.currentBook" class="h-full">
                 <BookDetail />
             </div>

             <div v-else-if="activeTab === 'bookshelf'" class="h-full">
                 <Bookshelf />
             </div>

             <div v-else-if="activeTab === 'search'" class="h-full">
                 <Search />
             </div>

             <div v-else class="h-full">
                 <SourceManager />
             </div>
        </div>
    </main>
  </div>
</template>

<style>
.drag-region {
    -webkit-app-region: drag;
}
.no-drag {
    -webkit-app-region: no-drag;
}
.animate-fade-in {
    animation: fadeIn 0.4s ease-out;
}
@keyframes fadeIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
}
</style>
