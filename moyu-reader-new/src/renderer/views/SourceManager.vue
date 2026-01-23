
<script setup lang="ts">
import { ref } from 'vue';

interface BookSource {
  bookSourceName: string;
  bookSourceUrl: string;
  bookSourceGroup?: string;
  enabled: boolean;
  status?: 'valid' | 'invalid' | 'slow' | 'checking';
  latency?: number;
}

const sources = ref<BookSource[]>([
  {
      bookSourceName: 'JSONPlaceholder API',
      bookSourceUrl: 'https://jsonplaceholder.typicode.com',
      bookSourceGroup: 'Dev',
      enabled: true,
      status: 'valid',
      latency: 45
  },
  {
      bookSourceName: 'XBiquge (WAF)',
      bookSourceUrl: 'https://www.xbiquge.la/',
      enabled: false,
      status: 'invalid'
  },
  {
      bookSourceName: '80zw (Timeout)',
      bookSourceUrl: 'https://www.80zw.la/',
      enabled: true,
      status: 'checking'
  }
]);

const showImportModal = ref(false);
const importUrl = ref('');

const checkSource = async (index: number) => {
    sources.value[index].status = 'checking';
    sources.value[index].latency = undefined; // Reset latency
    
    try {
        // @ts-ignore
        const result = await window.electronAPI.checkSource(JSON.parse(JSON.stringify(sources.value[index])));
        console.log('Check Result:', result);
        
        sources.value[index].status = result.status;
        sources.value[index].latency = result.latency;
    } catch (e) {
        console.error('Source verification failed:', e);
        sources.value[index].status = 'invalid';
    }
};

const importSource = async () => {
    const input = importUrl.value.trim();
    if (!input) return;
    
    try {
        let json: any;

        // Check if input is a URL
        if (input.startsWith('http://') || input.startsWith('https://')) {
            // @ts-ignore
            json = await window.electronAPI.importFromUrl(input);
        } else {
            json = JSON.parse(input);
        }

        // Handle Array or Single Object
        const sourcesToAdd = Array.isArray(json) ? json : [json];
        
        let addedCount = 0;
        for (const item of sourcesToAdd) {
             // Basic validation
             if (!item.bookSourceName || (!item.bookSourceUrl && !item.searchUrl)) {
                 continue; // Skip invalid
             }

             const newSource: BookSource = {
                bookSourceName: item.bookSourceName || 'Unknown',
                bookSourceUrl: item.bookSourceUrl || '',
                bookSourceGroup: item.bookSourceGroup,
                enabled: true,
                status: 'valid', 
                ...item
            };
            sources.value.unshift(newSource);
            addedCount++;
        }
        
        showImportModal.value = false;
        importUrl.value = '';
        
        // Auto-check the first added source if it was a single import
        if (addedCount === 1) {
            checkSource(0);
        }
        
    } catch (e) {
        alert('导入失败: ' + (e as Error).message);
        console.error('Import failed', e);
    }
};

</script>

<template>
  <div class="h-full flex flex-col animate-fade-in">
    <!-- Header -->
    <div class="flex justify-between items-center mb-6">
        <div>
            <h2 class="text-2xl font-bold">书源管理</h2>
            <p class="text-slate-500 text-sm">管理您的书源和订阅。</p>
        </div>
        <div class="flex gap-3">
             <button class="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition">
                 校验全部
             </button>
             <button @click="showImportModal = true" class="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 rounded-lg text-sm font-medium transition flex items-center gap-2">
                 <span>+</span> 导入
             </button>
        </div>
    </div>

    <!-- Source List -->
    <div class="flex-1 overflow-auto space-y-4 pr-2">
        <div v-for="(source, index) in sources" :key="index"
            class="group p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all flex items-center gap-4"
        >
            <!-- Status Pulse -->
            <div class="relative w-3 h-3 flex-shrink-0">
                 <div v-if="source.status === 'valid'" 
                      class="absolute inset-0 bg-emerald-500 rounded-full animate-ping opacity-20"></div>
                 <div :class="[
                     'w-3 h-3 rounded-full shadow-sm',
                     source.status === 'valid' ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' :
                     source.status === 'invalid' ? 'bg-rose-500' :
                     source.status === 'slow' ? 'bg-amber-500' :
                     'bg-slate-300 animate-pulse'
                 ]"></div>
            </div>

            <!-- Info -->
            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2">
                    <h3 class="font-medium text-slate-800 dark:text-slate-200 truncate">{{ source.bookSourceName }}</h3>
                    <span v-if="source.bookSourceGroup" class="px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 rounded-full uppercase tracking-wider font-bold">
                        {{ source.bookSourceGroup }}
                    </span>
                </div>
                <div class="flex items-center gap-2 text-xs text-slate-500 mt-1">
                    <span class="truncate max-w-[200px] hover:text-indigo-500 transition cursor-pointer">{{ source.bookSourceUrl }}</span>
                    <span v-if="source.latency" class="text-slate-400">• {{ source.latency }}ms</span>
                </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button @click="checkSource(index)" title="重新校验" class="p-2 text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition">
                    🔄
                </button>
                <button title="编辑" class="p-2 text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition">
                    ✏️
                </button>
            </div>

            <!-- Toggle -->
            <div class="relative inline-flex items-center cursor-pointer" @click="source.enabled = !source.enabled">
                 <div class="w-11 h-6 bg-slate-200 dark:bg-slate-700 rounded-full peer-checked:bg-indigo-600 transition-colors duration-200"
                      :class="source.enabled ? 'bg-indigo-500' : 'bg-slate-200 dark:bg-slate-700'">
                 </div>
                 <div class="absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform duration-200 shadow-sm"
                      :class="source.enabled ? 'translate-x-5' : 'translate-x-0'">
                 </div>
            </div>
        </div>
    </div>

    <!-- Import Modal (Concept) -->
    <div v-if="showImportModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm" @click.self="showImportModal = false">
        <div class="bg-white dark:bg-slate-800 w-[500px] rounded-2xl shadow-2xl p-6 animate-scale-in">
             <h3 class="text-xl font-bold mb-4">导入书源</h3>
             <textarea v-model="importUrl" placeholder="在此粘贴 JSON 或 URL..." 
                 class="w-full h-32 p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none mb-4"></textarea>
             
             <div class="flex justify-end gap-3">
                 <button @click="showImportModal = false" class="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg font-medium transition">取消</button>
                 <button @click="importSource" class="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg font-medium shadow-lg shadow-indigo-500/30 transition">确认导入</button>
             </div>
        </div>
    </div>
  </div>
</template>

<style scoped>
.animate-scale-in {
    animation: scaleIn 0.2s ease-out;
}
@keyframes scaleIn {
    from { opacity: 0; transform: scale(0.95); }
    to { opacity: 1; transform: scale(1); }
}
</style>
