import { newsHtml } from 'virtual:rendered-markdown'
import newsList from '@/assets/metadata/news.json'

const News = ({ id }: { id: string }) => {
  const newsData = newsList.find((news) => news.id === id)
  const html = newsHtml[id]
  if (!newsData || !html) return null

  return (
    <article className="news-item">
      <div
        className="markdown-body"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <p className="meta">发布于 {newsData.date.split('T')[0]}</p>
    </article>
  )
}

export default () => (
  <>
    <div className="page-intro">
      <h1>新闻</h1>
      <p className="meta">镜像站公告与维护记录。</p>
    </div>
    <div className="news-list">
      {newsList.map((news) => (
        <News key={news.id} id={news.id} />
      ))}
    </div>
  </>
)
