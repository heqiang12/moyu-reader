import { defineConfig } from "electron-vite"
import react from "@vitejs/plugin-react"
import { resolve } from "path"

export default defineConfig({
  main: {
    entry: "src/main/main.ts"
  },
  preload: {
    entry: "src/preload/preload.ts"
  },
  renderer: {
    resolve: {
      alias: {
        "@renderer": resolve("src/renderer/src")
      }
    },
    plugins: [react()],
    server: {
       host: true,
       port: 5173,
       proxy: {
         "/reader3": {
           target: "http://localhost:43967",
           changeOrigin: true
         },
         "/health": {
           target: "http://localhost:43967",
           changeOrigin: true
         }
       }
     }
   }
 })
