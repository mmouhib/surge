import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import i18n, { initI18n } from './i18n'
import './styles/main.css'

// running inside the Electron shell? (see electron/preload.cjs)
if (window.surgeDesktop) document.documentElement.classList.add('is-desktop', `is-${window.surgeDesktop.platform}`)

// load the saved/detected language before the first render so nothing flashes in English
initI18n().finally(() => createApp(App).use(createPinia()).use(router).use(i18n).mount('#app'))
