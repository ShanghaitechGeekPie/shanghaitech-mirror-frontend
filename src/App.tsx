import { Fragment } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Router from '@/router'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 0,
      staleTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      networkMode: 'offlineFirst'
    }
  }
})

const navLinks = [
  { name: '首页', link: '/' },
  { name: '帮助', link: '/help' },
  { name: '新闻', link: '/news' },
  { name: '关于', link: '/about' }
]

const isCurrent = (pathname: string, link: string) =>
  link === '/' ? pathname === '/' : pathname === link || pathname.startsWith(`${link}/`)

export default () => {
  const location = useLocation()

  return (
    <QueryClientProvider client={queryClient}>
      <header className="site-header">
        <div className="container">
          <div className="ftp-banner">
            <span>INDEX OF /MIRRORS</span>
            <span>MIRRORS.SHANGHAITECH.EDU.CN</span>
          </div>
          <Link className="site-title" to="/">上海科技大学开源镜像站</Link>
          <p className="site-subtitle">GeekPie Open Source Mirror · ShanghaiTech University</p>
          <nav className="site-nav" aria-label="主导航">
            {navLinks.map((item, index) => (
              <Fragment key={item.link}>
                {index > 0 && <span className="sep" aria-hidden="true">|</span>}
                {isCurrent(location.pathname, item.link) ?
                  <Link to={item.link} aria-current="page">{item.name}</Link> :
                  <Link to={item.link}>{item.name}</Link>}
              </Fragment>
            ))}
          </nav>
        </div>
      </header>
      <main className="container page">
        <Router />
      </main>
      <footer className="site-footer">
        <div className="container">
          <p>© {new Date().getFullYear()} 上海科技大学 GeekPie 开源镜像站。本站由 GeekPie 学生社团维护。</p>
          <p>
            <a href="https://github.com/orgs/ShanghaitechGeekPie" target="_blank" rel="noopener noreferrer">GitHub</a>
            <span className="sep"> | </span>
            <a href="mailto:pie@geekpie.club">pie@geekpie.club</a>
            <span className="sep"> | </span>
            <a href="https://t.me/GeekPie_mirrors" target="_blank" rel="noopener noreferrer">Telegram</a>
            <span className="sep"> | </span>
            <a href="https://beian.miit.gov.cn" target="_blank" rel="noopener noreferrer">沪ICP备13001436号-1</a>
          </p>
        </div>
      </footer>
    </QueryClientProvider>
  )
}
