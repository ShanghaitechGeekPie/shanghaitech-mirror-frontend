import { useParams, Link } from 'react-router-dom'
import { helpHtml } from 'virtual:rendered-markdown'
import helpConfig from '@/assets/metadata/help.json'

export default () => {
  const { name } = useParams<{ name: string }>()
  const targetName = name ?? 'default'
  const html = helpHtml[targetName]

  return (
    <>
      <div className="page-intro">
        <h1>帮助</h1>
        <p className="meta">选择发行版或工具，查看镜像配置说明。</p>
      </div>
      <div className="help-index">
        <p><strong>帮助主题：</strong></p>
        <ul>
          {Object.entries(helpConfig).map(([slug, title]) => (
            <li key={slug}>
              <Link
                to={`/help/${slug}`}
                aria-current={targetName === slug ? 'page' : undefined}
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <hr />
      {html ?
        (
          <article
            className="markdown-body"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) :
        <p className="error">未找到该帮助页面。</p>
      }
    </>
  )
}
