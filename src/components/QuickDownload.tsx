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

interface QuickDownloadQueryResult {
  isLoading: boolean
  isError: boolean
  data: Record<string, QuickDownloadItem>
}

export default () => {
  const [selection, setSelection] = useState<string>()

  const { isLoading, isError, data } = useQuery({
    queryKey: ['quickDownloadData'],
    queryFn: async () => {
      const url = apiUrl(import.meta.env.MIRROR_QUICKDOWNLOAD)
      return fetch(url).then((res) => res.json())
    }
  }) as QuickDownloadQueryResult

  if (isLoading) return <Loading isInline />
  if (isError) return <LoadFailed isInline />

  const items = Object.keys(data)
  if (!items.length) return <p>暂无可下载的项目。</p>

  const selectedKey = selection ?? items[0]
  const selectedItem = data[selectedKey]

  return (
    <div>
      <div className="field-row">
        <label htmlFor="quick-download-select">选择下载项目：</label>
        <select
          id="quick-download-select"
          value={selectedKey}
          onChange={(event) => { setSelection(event.target.value) }}
        >
          {items.map((key) => (
            <option key={key} value={key}>{data[key].display}</option>
          ))}
        </select>
      </div>
      <div className="table-scroll">
        <table className="plain-table">
          <thead>
            <tr>
              <th scope="col">资源</th>
              <th scope="col">下载</th>
            </tr>
          </thead>
          <tbody>
            {selectedItem.links.map((item) => (
              <tr key={item.link}>
                <td>
                  {item.name}
                  {item.external && <div className="meta">{item.external}</div>}
                </td>
                <td>
                  <a
                    className="win95-button"
                    href={mirrorUrl(item.link)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    下载
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
