import { useEffect, useState } from 'react'

interface LoadingProps { isInline?: boolean }

export default ({ isInline = false }: LoadingProps) => {
  const [isLoadingTooLong, setIsLoadingTooLong] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => { setIsLoadingTooLong(true) }, 5000)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className={isInline ? 'status' : 'status-box'} role="status">
      <p>[ 正在加载… ]</p>
      {isLoadingTooLong && <p>请耐心等待，马上就好。</p>}
    </div>
  )
}
