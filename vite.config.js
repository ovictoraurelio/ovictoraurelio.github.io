import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import WindiCSS from 'vite-plugin-windicss'
import eslintPlugin from 'vite-plugin-eslint'

import path from 'path'

// https://vitejs.dev/config/
export default defineConfig({
  ssgOptions: { concurrency: 1 },
  build: {
    rollupOptions: { output: { entryFileNames: 'assets/[name].[hash].js' } }
  },
  plugins: [
    eslintPlugin(),
    vue(),
    WindiCSS()
  ],
  define: {
    'process.env': {},
    __VUE_I18N_LEGACY_API__: false
  },
  resolve: {
    alias: {
      'vue-i18n': 'vue-i18n/dist/vue-i18n.runtime.esm-bundler.js',
      '@': path.resolve(__dirname, 'src')
    }
  }
  /* remove the need to specify .vue files https://vitejs.dev/config/#resolve-extensions
  resolve: {
    extensions: [
      '.js',
      '.json',
      '.jsx',
      '.mjs',
      '.ts',
      '.tsx',
      '.vue',
    ]
  },
  */
})
