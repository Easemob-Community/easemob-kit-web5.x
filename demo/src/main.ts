// web-demo 入口：引入 @emkit/vue 样式并挂载 Vue 3 应用。
import { createApp } from 'vue'
import '@emkit/vue/style.css'
import App from './App.vue'

createApp(App).mount('#app')
