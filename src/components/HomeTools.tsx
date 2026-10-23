import { useState } from 'react'
import Dialog from '@/components/Dialog'
import QuickDownload from '@/components/QuickDownload'
import Configuration from '@/components/Configuration'

const toolsData = [
  { title: '下载系统镜像 / 软件包 / 其他资源', component: <QuickDownload /> },
  { title: '生成配置文件', component: <Configuration /> }
]

export default () => {
  const [activeTool, setActiveTool] = useState<number | null>(null)
  const currentTool = activeTool === null ? null : toolsData[activeTool]

  return (
    <>
      <div className="button-row">
        {toolsData.map((tool, index) => (
          <button key={tool.title} type="button" onClick={() => { setActiveTool(index) }}>
            {tool.title}
          </button>
        ))}
      </div>
      {currentTool && (
        <Dialog title={currentTool.title} variant="glass" onClose={() => { setActiveTool(null) }}>
          {currentTool.component}
        </Dialog>
      )}
    </>
  )
}
