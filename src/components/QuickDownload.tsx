import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Loading from '@/components/Loading'
import LoadFailed from '@/components/LoadFailed'
import { apiUrl, mirrorUrl } from '@/api'

interface QuickDownloadItem {
  display: string
  type: string
  links: QuickDownloadLink[]
}

interface QuickDownloadLink {
  name: string
  external: string
  link: string
}

export default function QuickDownload({ query }: { query: string }) {
  const [selection, setSelection] = useState<string>()
  const { isLoading, isError, data } = useQuery<Record<string, QuickDownloadItem>>({
    queryKey: ['quickDownloadData'],
    queryFn: async () => {
      const url = apiUrl(import.meta.env.MIRROR_QUICKDOWNLOAD)
      return fetch(url).then((res) => res.json())
    }
  })

  if (isLoading) return <Loading isInline />
  if (isError || !data) return <LoadFailed isInline />

  const projects = Object.entries(data).map(([key, project]) => {
    const matchesProject = (key + ' ' + project.display).toLowerCase().includes(query)
    const links = matchesProject ? project.links : project.links.filter(item =>
      (item.name + ' ' + (item.external || '') + ' ' + item.link).toLowerCase().includes(query))
    return { key, title: project.display, links, matchesProject }
  }).filter(project => project.matchesProject || project.links.length > 0)
  const selected = projects.find(project => project.key === selection) ?? projects[0]

  if (!selected) return <p className="tool-empty">{query ? '没有匹配的下载项目或资源。' : '暂无可下载的项目。'}</p>

  return (
    <>
      <div className="tool-controls">
        <label>下载项目
          <select value={selected.key} onChange={event => setSelection(event.target.value)}>
            {projects.map(project => <option key={project.key} value={project.key}>{project.title}</option>)}
          </select>
        </label>
      </div>
      <ul className="tool-list" aria-label="下载资源">
        {selected.links.map(item => (
          <li key={item.link}>
            <a className="tool-row" href={mirrorUrl(item.link)} target="_blank" rel="noopener noreferrer">
              <span className="tool-row-text">{item.name}{item.external && <small>{item.external}</small>}</span>
              <span className="tool-row-action">下载</span>
            </a>
          </li>
        ))}
      </ul>
      {!selected.links.length && <p className="tool-empty">此项目暂无下载资源。</p>}
    </>
  )
}
