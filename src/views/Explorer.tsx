import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import ExplorerSearch from '@/components/ExplorerSearch'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { format as formatTimeAgo } from 'timeago.js'
import DataTable from '@/components/DataTable'
import Loading from '@/components/Loading'
import LoadFailed from '@/components/LoadFailed'
import { apiUrl, mirrorUrl } from '@/api'

interface ExplorerDataItem {
  name: string
  type: string
  mtime: string
  size?: number
}

type ExplorerPageItem = {
  name: React.JSX.Element
  update: string
  size: string
}

const formatFileSize = (size: number): string => {
  const sizes = [' Bytes', ' KiB', ' MiB', ' GiB']
  for (let index = 0; index < sizes.length; index++) {
    if (size < 1024)
      return (Math.round(size * 100) / 100) + sizes[index]
    size /= 1024
  }
  return (Math.round(size * 100) / 100) + sizes[sizes.length - 1]
}

const NameLink = ({ basePath, name, type }: { basePath: string, name: string, type: string }) => {
  if (type === 'directory') return <Link to={basePath + name + '/'}>{name + '/'}</Link>

  return (
    <a href={mirrorUrl(basePath + name)} target="_blank" rel="noopener noreferrer">
      {name}
    </a>
  )
}

export default function Explorer() {
  const { pathname } = useLocation()
  return <DirectoryListing key={pathname} pathname={pathname} />
}

const DirectoryListing = ({ pathname }: { pathname: string }) => {
  const pathnameSplit = pathname.split('/').filter(Boolean)
  const results = useRef<HTMLDivElement>(null)

  const [searchText, setSearchText] = useState('')
  const [debouncedSearchText, setDebouncedSearchText] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(true)
  const [regExpMode, setRegExpMode] = useState(false)

  const { isLoading, isError, data } = useQuery<ExplorerDataItem[]>({
    queryKey: ['explorerData', pathname],
    queryFn: async () => {
      const url = apiUrl(`${import.meta.env.MIRROR_EXPLORER_PREFIX}${pathname}`)
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Explorer request failed: ${response.status}`)
      return response.json()
    }
  })

  useEffect(() => {
    const timer = setTimeout(() => { setDebouncedSearchText(searchText) }, 150)
    return () => clearTimeout(timer)
  }, [searchText])

  const filtered = useMemo<{ items: ExplorerDataItem[], invalid: boolean }>(() => {
    if (!data) return { items: [], invalid: false }
    if (!debouncedSearchText) return { items: data, invalid: false }

    if (regExpMode) {
      try {
        const pattern = new RegExp(debouncedSearchText, caseSensitive ? 'g' : 'gi')
        return { items: data.filter((item) => item.name.match(pattern)), invalid: false }
      } catch {
        return { items: data, invalid: true }
      }
    }

    return {
      items: data.filter((item) => caseSensitive ?
        item.name.includes(debouncedSearchText) :
        item.name.toLowerCase().includes(debouncedSearchText.toLowerCase())),
      invalid: false
    }
  }, [data, debouncedSearchText, caseSensitive, regExpMode])

  const rows = useMemo<ExplorerPageItem[]>(() => filtered.items.map((value) => ({
    name: <NameLink basePath={pathname} name={value.name} type={value.type} />,
    update: formatTimeAgo(new Date(value.mtime).getTime(), 'zh_CN'),
    size: value.type === 'directory' ? '-' : formatFileSize(value.size ?? 0)
  })), [filtered.items, pathname])

  const fileLinks = () =>
    Array.from(results.current?.querySelectorAll<HTMLAnchorElement>('tbody td:first-child a') ?? [])

  const focusResult = (last: boolean) => {
    if (searchText !== debouncedSearchText) flushSync(() => setDebouncedSearchText(searchText))
    if (document.getElementById('explorer-search')?.getAttribute('aria-invalid') === 'true') return
    fileLinks().at(last ? -1 : 0)?.focus()
  }

  const moveResult = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const links = fileLinks()
    const index = links.indexOf(event.target as HTMLAnchorElement)
    if (index === -1) return
    event.preventDefault()
    if (index === 0 && event.key === 'ArrowUp') {
      const field = document.getElementById('explorer-search')
      if (field?.dataset.phase === 'CAPSULE') field.focus()
      else document.querySelector<HTMLButtonElement>('.directory-find-trigger')?.focus()
    } else links[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }

  return (
    <>
      <div className="page-intro">
        <h1>Explorer</h1>
        <p className="meta">浏览镜像站的文件目录。</p>
      </div>
      <section>
        <div className="search-row">
          <ExplorerSearch
            value={searchText}
            disabled={isLoading || isError}
            invalid={filtered.invalid}
            onChange={setSearchText}
            focusResult={focusResult}
          />
          <label>
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(event) => { setCaseSensitive(event.target.checked) }}
            />
            区分大小写
          </label>
          <label>
            <input
              type="checkbox"
              checked={regExpMode}
              onChange={(event) => { setRegExpMode(event.target.checked) }}
            />
            正则表达式
          </label>
        </div>
        <p className="breadcrumb">
          <span>位置：</span>
          <Link to="/">根目录</Link>
          {pathnameSplit.map((value, index) => {
            const path = `/${pathnameSplit.slice(0, index + 1).join('/')}/`
            return (
              <span key={path}>
                <span className="sep"> / </span>
                {index === pathnameSplit.length - 1 ? value : <Link to={path}>{value}</Link>}
              </span>
            )
          })}
        </p>
        {filtered.invalid && (
          <p className="error" id="explorer-search-error">无效的正则表达式，已显示全部结果。</p>
        )}
        {isLoading ? <Loading /> : (
          isError ? <LoadFailed hasButton /> : (
            <div id="explorer-results" ref={results} onKeyDown={moveResult}>
              <p className="meta" role="status">共 {rows.length} 项。</p>
              {rows.length ?
                (
                  <DataTable
                    label="文件列表"
                    data={rows}
                    columns={[
                      { label: '文件名', dataKey: 'name', align: 'left', flexGrow: 4 },
                      { label: '上次修改', dataKey: 'update', align: 'center', flexGrow: 2 },
                      { label: '大小', dataKey: 'size', align: 'right', flexGrow: 2 }
                    ]}
                  />
                ) :
                <p>[ 没有匹配的文件 ]</p>
              }
            </div>
          )
        )}
      </section>
    </>
  )
}
