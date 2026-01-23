
<script setup lang="ts">
import { ref } from 'vue';
import SourceManager from './views/SourceManager.vue';

const activeTab = ref('bookshelf');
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
             <div v-if="activeTab === 'bookshelf'" class="animate-fade-in">
                 <h2 class="text-2xl font-bold mb-6">我的书架</h2>
                 <div class="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-6">
                     <!-- Mock Book Card -->
                     <div v-for="i in 10" :key="i" class="group relative flex flex-col gap-3 cursor-pointer">
                         <div class="relative aspect-[2/3] rounded-xl overflow-hidden shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-xl ring-1 ring-slate-900/5 dark:ring-white/10">
                             <div class="absolute inset-0 bg-slate-200 dark:bg-slate-700 animate-pulse"></div>
                             <!-- Glass Overlay on Hover -->
                             <div class="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors"></div>
                         </div>
                         <div class="space-y-1">
                             <div class="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded"></div>
                             <div class="h-3 w-1/2 bg-slate-100 dark:bg-slate-800 rounded"></div>
                         </div>
                     </div>
                 </div>
             </div>

             <div v-else-if="activeTab === 'search'" class="animate-fade-in">
                 <div class="max-w-2xl mx-auto mt-20 text-center space-y-8">
                     <h2 class="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-500 to-purple-500">
                         全网搜索
                     </h2>
                     <div class="relative group">
                         <div class="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full blur opacity-20 group-hover:opacity-40 transition duration-500"></div>
                         <input type="text" placeholder="搜索书名或作者..." 
                             class="relative w-full px-6 py-4 bg-white dark:bg-slate-800 rounded-full shadow-xl border-0 ring-1 ring-slate-900/5 focus:ring-2 focus:ring-indigo-500 outline-none text-lg transition-all placeholder:text-slate-400"
                         />
                     </div>
                 </div>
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
