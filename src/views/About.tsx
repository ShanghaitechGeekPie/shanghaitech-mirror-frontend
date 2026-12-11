import { aboutHtml } from 'virtual:rendered-markdown'
import ShanghaiTechLogo from '@/assets/image/logo/shanghaitech.svg?raw'
import GeekpieLogo from '@/assets/image/logo/geekpie.svg?raw'

export default () => (
  <>
    <div className="page-intro">
      <h1>关于</h1>
      <p className="meta">上海科技大学开源镜像站由 GeekPie 学生社团维护。</p>
    </div>
    <div className="brand-logos">
      <img src={`data:image/svg+xml;utf8,${ShanghaiTechLogo}`} alt="上海科技大学" />
      <img src={`data:image/svg+xml;utf8,${GeekpieLogo}`} alt="GeekPie" />
    </div>
    <p>
      <strong>相关链接：</strong>
      <a href="https://it.shanghaitech.edu.cn" target="_blank" rel="noopener noreferrer">上海科技大学 IT 服务</a>
      <span className="sep"> | </span>
      <a href="mailto:pie@geekpie.club">Email</a>
      <span className="sep"> | </span>
      <a href="https://github.com/orgs/ShanghaitechGeekPie" target="_blank" rel="noopener noreferrer">GitHub</a>
      <span className="sep"> | </span>
      <a href="https://t.me/GeekPie_mirrors" target="_blank" rel="noopener noreferrer">Telegram</a>
    </p>
    <hr />
    <article
      className="markdown-body"
      dangerouslySetInnerHTML={{ __html: aboutHtml }}
    />
  </>
)
