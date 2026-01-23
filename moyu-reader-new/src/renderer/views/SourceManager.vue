
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue';

interface BookSource {
  bookSourceName: string;
  bookSourceUrl: string;
  bookSourceGroup?: string;
  enabled: boolean;
  status?: 'valid' | 'invalid' | 'slow' | 'checking';
  latency?: number;
  message?: string; // New field for detailed status
  [key: string]: any;
}

const sources = ref<BookSource[]>([]);

// Initialize Persistence
onMounted(async () => {
    try {
        // @ts-ignore
        const saved = await window.electronAPI.loadSources();
        if (saved && saved.length > 0) {
            sources.value = saved;
        } else {
             // Init with default if empty
             sources.value = [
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
        console.error('Failed to load sources', e);
    }
});

const saveSources = async () => {
    try {
        // @ts-ignore
        await window.electronAPI.saveSources(JSON.parse(JSON.stringify(sources.value)));
    } catch(e) {
        console.error('Failed to save sources', e);
    }
};

// Selection State
const selectedIndices = ref<Set<number>>(new Set());

// Modal State
const showImportModal = ref(false);
const showEditModal = ref(false);
const editContent = ref('');
const editingIndex = ref(-1);

const importUrl = ref('');

// --- Actions ---

const toggleSelection = (index: number) => {
    if (selectedIndices.value.has(index)) {
        selectedIndices.value.delete(index);
    } else {
        selectedIndices.value.add(index);
    }
};

const toggleSelectAll = () => {
    if (selectedIndices.value.size === sources.value.length) {
        selectedIndices.value.clear();
    } else {
        sources.value.forEach((_, i) => selectedIndices.value.add(i));
    }
};

const deleteSelected = async () => {
    if (!confirm(`确定要删除选中的 ${selectedIndices.value.size} 个书源吗？`)) return;
    
    // Convert to array and sort descending to delete safely
    const indices = Array.from(selectedIndices.value).sort((a, b) => b - a);
    indices.forEach(i => {
        sources.value.splice(i, 1);
    });
    selectedIndices.value.clear();
    await saveSources();
};

const batchEnable = async (enable: boolean) => {
    selectedIndices.value.forEach(i => {
        sources.value[i].enabled = enable;
    });
    await saveSources();
};

const openEditModal = (index: number) => {
    editingIndex.value = index;
    // Format JSON for editing
    editContent.value = JSON.stringify(sources.value[index], null, 2);
    showEditModal.value = true;
};

const saveEdit = async () => {
    try {
        const json = JSON.parse(editContent.value);
        if (editingIndex.value !== -1) {
            // Update existing
            sources.value[editingIndex.value] = {
                ...json,
                status: undefined, // Reset status on edit
                latency: undefined
            };
            await saveSources();
        }
        showEditModal.value = false;
        editingIndex.value = -1;
    } catch (e) {
        alert('保存失败: JSON 格式错误');
    }
};

const checkSource = async (index: number) => {
    sources.value[index].status = 'checking';
    sources.value[index].latency = undefined;
    sources.value[index].message = '正在全链路校验...';
    
    try {
        // @ts-ignore
        const result = await window.electronAPI.checkSource(JSON.parse(JSON.stringify(sources.value[index])));
        console.log('Check Result:', result);
        
        sources.value[index].status = result.status;
        sources.value[index].latency = result.latency;
        sources.value[index].message = result.message; // Show backend message
    } catch (e) {
        console.error('Source verification failed:', e);
        sources.value[index].status = 'invalid';
        sources.value[index].message = (e as Error).message;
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
        
        if (addedCount > 0) {
            await saveSources();
        }

        // Auto-check the first added source if it was a single import
        if (addedCount === 1) {
            checkSource(0);
        }
        
    } catch (e) {
        alert('导入失败: ' + (e as Error).message);
        console.error('Import failed', e);
    }
};

const toggleEnabled = async (source: BookSource) => {
    source.enabled = !source.enabled;
    await saveSources();
};

</script>

<template>
  <div class="h-full flex flex-col animate-fade-in relative">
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
    <div class="flex-1 overflow-auto space-y-4 pr-2 pb-20"> <!-- Added pb-20 for toolbar -->
        <!-- Header Row for Select All -->
        <div class="flex items-center px-4 mb-2">
            <input type="checkbox" 
                :checked="selectedIndices.size === sources.length && sources.length > 0"
                @change="toggleSelectAll"
                class="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            >
            <span class="ml-3 text-sm text-slate-500">全选 ({{ sources.length }})</span>
        </div>

        <div v-for="(source, index) in sources" :key="index"
            class="group p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all flex items-center gap-4"
            :class="{'ring-2 ring-indigo-500/50': selectedIndices.has(index)}"
        >
            <!-- Checkbox -->
            <div class="flex-shrink-0">
                <input type="checkbox" 
                    :checked="selectedIndices.has(index)"
                    @change="toggleSelection(index)"
                    class="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                >
            </div>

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
                 ]" :title="source.message || source.status"></div>
            </div>

            <!-- Info -->
            <div class="flex-1 min-w-0" @click="toggleSelection(index)"> <!-- Clicking body also toggles selection -->
                <div class="flex items-center gap-2">
                    <h3 class="font-medium text-slate-800 dark:text-slate-200 truncate">{{ source.bookSourceName }}</h3>
                    <span v-if="source.bookSourceGroup" class="px-2 py-0.5 text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 rounded-full uppercase tracking-wider font-bold">
                        {{ source.bookSourceGroup }}
                    </span>
                    <span v-if="!source.enabled" class="px-2 py-0.5 text-[10px] bg-slate-200 text-slate-500 rounded-full">已禁用</span>
                </div>
                <div class="flex items-center gap-2 text-xs text-slate-500 mt-1">
                    <span class="truncate max-w-[200px] hover:text-indigo-500 transition cursor-pointer">{{ source.bookSourceUrl }}</span>
                    <span v-if="source.latency" class="text-slate-400">• {{ source.latency }}ms</span>
                    <span v-if="source.message" :class="{
                        'text-emerald-500': source.status === 'valid',
                        'text-rose-500': source.status === 'invalid'
                    }">• {{ source.message }}</span>
                </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button @click.stop="checkSource(index)" title="全链路校验" class="p-2 text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition">
                    🔄
                </button>
                <button @click.stop="openEditModal(index)" title="编辑书源" class="p-2 text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition">
                    ✏️
                </button>
            </div>

            <!-- Toggle Switch (Improved) -->
            <button class="relative inline-flex items-center cursor-pointer focus:outline-none" 
                @click.stop="source.enabled = !source.enabled"
                :title="source.enabled ? '点击禁用' : '点击启用'">
                 <div class="w-11 h-6 rounded-full transition-colors duration-200 ease-in-out border-2 border-transparent"
                      :class="source.enabled ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'">
                 </div>
                 <div class="absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform duration-200 shadow-sm"
                      :class="source.enabled ? 'translate-x-5' : 'translate-x-0'">
                 </div>
            </button>
        </div>
    </div>

    <!-- Batch Toolbar -->
    <div v-if="selectedIndices.size > 0" 
         class="absolute bottom-6 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-full px-6 py-3 flex items-center gap-4 animate-scale-in z-40">
        <span class="text-sm font-medium text-slate-600">已选 {{ selectedIndices.size }} 项</span>
        <div class="h-4 w-px bg-slate-200 dark:bg-slate-700"></div>
        <button @click="batchEnable(true)" class="text-sm font-medium text-slate-600 hover:text-indigo-600 transition">启用</button>
        <button @click="batchEnable(false)" class="text-sm font-medium text-slate-600 hover:text-amber-600 transition">禁用</button>
        <div class="h-4 w-px bg-slate-200 dark:bg-slate-700"></div>
        <button @click="deleteSelected" class="text-sm font-medium text-rose-500 hover:text-rose-600 transition">删除</button>
    </div>

    <!-- Import Modal -->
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

    <!-- Edit Modal -->
    <div v-if="showEditModal" class="fixed inset-0 z-50 flex items-center justify-center bg-black/20 backdrop-blur-sm" @click.self="showEditModal = false">
        <div class="bg-white dark:bg-slate-800 w-[600px] h-[500px] flex flex-col rounded-2xl shadow-2xl p-6 animate-scale-in">
             <h3 class="text-xl font-bold mb-4">编辑书源</h3>
             <textarea v-model="editContent" 
                 class="flex-1 w-full p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono focus:ring-2 focus:ring-indigo-500 outline-none resize-none mb-4"></textarea>
             
             <div class="flex justify-end gap-3">
                 <button @click="showEditModal = false" class="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg font-medium transition">取消</button>
                 <button @click="saveEdit" class="px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg font-medium shadow-lg shadow-indigo-500/30 transition">保存修改</button>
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
