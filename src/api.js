async function req (method, url, body, { raw, headers } = {}) {
  const init = { method, headers: { ...(headers || {}) } }
  if (body !== undefined) {
    if (raw) { init.body = body; init.headers['content-type'] = 'application/octet-stream' } else {
      init.body = JSON.stringify(body)
      init.headers['content-type'] = 'application/json'
    }
  }
  let res
  try { res = await fetch(url, init) } catch { throw Object.assign(new Error('Cannot reach the Surge engine. Is it running?'), { code: 'noReach' }) }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const first = data.errors?.[0]
    const err = new Error(data.error || first?.error || `Request failed (${res.status})`)
    err.status = res.status
    err.code = data.code || first?.code || (data.error || first ? undefined : 'requestFailed')
    err.params = data.params || first?.params || { status: res.status }
    err.data = data
    throw err
  }
  return data
}

const qs = o => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, v)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export const api = {
  saveSettings: patch => req('PUT', '/api/settings', patch),
  restartEngine: () => req('POST', '/api/engine/restart'),
  preview: source => req('POST', '/api/torrents/preview', { source }),
  previewFile: async file => req('POST', '/api/torrents/preview-file', await file.arrayBuffer(), { raw: true }),
  add: payload => req('POST', '/api/torrents', payload),
  upload: async (file, o) => req('POST', `/api/torrents/upload${qs({
    path: o.path, category: o.category, paused: o.paused === undefined ? undefined : o.paused ? 1 : 0,
    sequential: o.sequential === undefined ? undefined : o.sequential ? 1 : 0, prio: o.filePrio?.join(',')
  })}`, await file.arrayBuffer(), { raw: true }),
  create: payload => req('POST', '/api/torrents/create', payload),
  action: (id, action) => req('POST', `/api/torrents/${id}/action`, { action }),
  bulk: (ids, action, extra = {}) => req('POST', '/api/torrents/bulk', { ids, action, ...extra }),
  update: (id, patch) => req('PATCH', `/api/torrents/${id}`, patch),
  setFiles: (id, priorities) => req('PUT', `/api/torrents/${id}/files`, { priorities }),
  remove: (id, deleteFiles) => req('DELETE', `/api/torrents/${id}${qs({ deleteFiles: deleteFiles ? 1 : undefined })}`),
  fs: (path, files) => req('GET', `/api/fs${qs({ path, files: files ? 1 : undefined })}`),
  mkdir: path => req('POST', '/api/fs/mkdir', { path }),
  streamUrl: (id, idx, download) => `/api/torrents/${id}/files/${idx}/stream${download ? '?download=1' : ''}`,
  torrentFileUrl: id => `/api/torrents/${id}/file`
}
