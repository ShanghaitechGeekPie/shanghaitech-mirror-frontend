const apiBase = import.meta.env.MIRROR_API_BASE ?? ''

export const apiUrl = (path: string) => `${apiBase}/api${path}`

export const mirrorUrl = (path: string) => {
  if (/^https?:\/\//.test(path)) return path
  return `${apiBase}${path.startsWith('/') ? '' : '/'}${path}`
}
