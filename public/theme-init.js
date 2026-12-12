// apply saved theme before first paint to avoid a flash
try {
  const ui = JSON.parse(localStorage.getItem('surge.ui') || '{}')
  const t = ui.theme || 'dark'
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.dataset.accent = ui.accent || 'violet'
} catch (e) {}
