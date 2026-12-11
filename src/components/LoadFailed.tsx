import { Link, useLocation } from 'react-router-dom'

interface LoadFailedProps {
  isInline?: boolean
  hasButton?: boolean
}

export default ({ isInline = false, hasButton = false }: LoadFailedProps) => {
  const location = useLocation()
  const lastPageLink = location.pathname.slice(0, location.pathname.slice(0, -1).lastIndexOf('/') + 1)

  return (
    <div className={isInline ? 'status' : 'status-box'} role="alert">
      <p className="error">[ 加载失败 ]</p>
      <p>无法获取数据，请检查网络连接后刷新页面。</p>
      {hasButton && <p><Link to={lastPageLink}>← 返回上一级</Link></p>}
    </div>
  )
}
