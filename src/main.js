import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/main.css'

// running inside the Electron shell? (see electron/preload.cjs)
if (window.surgeDesktop) document.documentElement.classList.add('is-desktop', `is-${window.surgeDesktop.platform}`)

createApp(App).use(createPinia()).use(router).mount('#app')
