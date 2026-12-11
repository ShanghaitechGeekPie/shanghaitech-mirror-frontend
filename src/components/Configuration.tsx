import { useState } from 'react'
import _distributionsData from '@/assets/metadata/repository.json'

interface DistributionInfo {
  name: string
  seperated: boolean
  versions: string[]
}

const distributionsData: Record<string, DistributionInfo> = _distributionsData
const templates = import.meta.glob<string>('/src/contents/repository/**/*.template', {
  query: '?raw', import: 'default', eager: true
})
const debSrcInfoDistributions = ['debian', 'kali', 'ubuntu']

export default function Configuration({ query }: { query: string }) {
  const [selection, setSelection] = useState({ distribution: 'archlinux', version: 'rolling' })
  const [enableHTTPS, setEnableHTTPS] = useState(true)
  const distributions = Object.entries(distributionsData).map(([key, info]) => ({
    key,
    name: info.name,
    versions: info.versions.filter(version => (key + ' ' + info.name + ' ' + version).toLowerCase().includes(query))
  })).filter(info => info.versions.length)
  const selected = distributions.find(info => info.key === selection.distribution) ?? distributions[0]
  if (!selected) return <p className="tool-empty">没有匹配的发行版或版本。</p>

  const version = selected.key === selection.distribution && selected.versions.includes(selection.version) ?
    selection.version : selected.versions[0]
  const path = distributionsData[selected.key].seperated ? selected.key + '/' + version : selected.key
  const content = templates['/src/contents/repository/' + path + '.template']
    .replaceAll('{{ PROTOCOL }}', enableHTTPS ? 'https' : 'http')
    .replaceAll('{{ VERSION }}', version)
    .replaceAll('{{ URL }}', import.meta.env.MIRROR_DOMAIN)

  return (
    <ul className="tool-list" aria-label="发行版">
      {distributions.map(info => (
        <li key={info.key}>
          <label className="tool-row tool-distribution">
            <input type="radio" name="tool-distribution" value={info.key} checked={selected.key === info.key}
              onChange={() => setSelection({ distribution: info.key, version: info.versions[0] })} />
            <span>{info.name}</span>
            {selected.key === info.key && <span className="tool-check" aria-hidden="true" />}
          </label>
          {selected.key === info.key && (
            <div className="tool-config-detail">
              <div className="tool-controls">
                <label>版本
                  <select value={version} onChange={event => {
                    setSelection({ distribution: info.key, version: event.target.value })
                  }}>
                    {info.versions.map(name => <option key={name}>{name}</option>)}
                  </select>
                </label>
                <label className="tool-https">
                  <input type="checkbox" checked={enableHTTPS}
                    onChange={event => setEnableHTTPS(event.target.checked)} /> HTTPS
                </label>
              </div>
              <pre className="tool-config" aria-label="配置内容"><code>{content}</code></pre>
              {debSrcInfoDistributions.includes(info.key) && (
                <p className="tool-note">源码库默认被禁用以提高同步速度，您可以取消注释以启用之！</p>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
