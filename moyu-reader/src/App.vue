<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useSettingsStore } from './stores/settings'
import MessageBox from './components/MessageBox.vue'

const settingsStore = useSettingsStore()
const messageBoxRef = ref()

onMounted(() => {
  // 应用主题
  if (settingsStore.theme === 'dark') {
    document.documentElement.classList.add('dark')
  } else {
    document.documentElement.classList.remove('dark')
  }
})
</script>

<template>
  <router-view />
  <MessageBox ref="messageBoxRef" />
</template>

<style>
:root {
  --bg-color: #f5f5f5;
  --text-color: #333;
  --header-bg: #fff;
  --border-color: #ddd;
}

.dark {
  --bg-color: #1a1a1a;
  --text-color: #eee;
  --header-bg: #2a2a2a;
  --border-color: #444;
}

#app {
  width: 100%;
  height: 100vh;
  margin: 0;
  padding: 0;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
    'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
    sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
</style>
