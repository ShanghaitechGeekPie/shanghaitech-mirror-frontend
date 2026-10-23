import { Link } from 'react-router-dom'
import { format } from 'timeago.js'
import { useQuery } from '@tanstack/react-query'
import Loading from '@/components/Loading'
import LoadFailed from '@/components/LoadFailed'
import DataTable from '@/components/DataTable'
import Tools from '@/components/HomeTools'
import Links from '@/components/HomeLinks'
import helpConfig from '@/assets/metadata/help.json'
import { apiUrl } from '@/api'

interface MirrorWorkerStatus {
  Result: boolean
  LastFinished: string
  Idle: boolean
}

interface MirrorSummary {
  Running: boolean
  WorkerStatus: Record<string, MirrorWorkerStatus>
}

type HomeMirrorItem = {
  name: React.JSX.Element
  update: string
  status: React.JSX.Element
}

interface HomeMirrorList {
  isLoading: boolean
  isError: boolean
  data: HomeMirrorItem[]
}

const MirrorName = ({ name }: { name: string }) => (
  <span>
    <Link to={`/${name}/`}>{name}</Link>
    {Object.hasOwn(helpConfig, name) && (
      <Link className="inline-help" to={`/help/${name}`} title={`${name} 使用帮助`}>
        [帮助]
      </Link>
    )}
  </span>
)

const Status = ({ idle, success }: { idle: boolean, success: boolean }) => {
  if (!idle) return <span className="status-sync">[同步中]</span>
  return success ?
    <span className="status-ok">[同步成功]</span> :
    <span className="status-fail">[同步失败]</span>
}

export default () => {
  const { isLoading, isError, data } = useQuery({
    queryKey: ['summaryData'],
    queryFn: async () => {
      const response = await fetch(apiUrl(import.meta.env.MIRROR_SUMMARY))
      const summary = await response.json() as MirrorSummary

      return Object.entries(summary.WorkerStatus).map(([key, value]) => ({
        name: <MirrorName name={key} />,
        update: format(value.LastFinished, 'zh_CN'),
        status: <Status idle={value.Idle} success={value.Result} />
      }))
    }
  }) as HomeMirrorList

  return (
    <>
      <div className="page-intro">
        <p className="ftp-path">Index of /</p>
        <h1>抽风、龟速、复古的镜像服务</h1>
        <p className="meta">托管于华东教育网边缘节点张江理工学院</p>
      </div>
      <section>
        <h2>镜像状态</h2>
        {isLoading ? <Loading /> : (
          isError ? <LoadFailed /> : (
            <>
              <p className="meta">共 {data.length} 个镜像。状态由镜像站同步任务提供。</p>
              <DataTable
                label="镜像同步状态"
                data={data}
                columns={[
                  { label: '名称', dataKey: 'name', align: 'left', flexGrow: 3 },
                  { label: '上次同步', dataKey: 'update', align: 'center', flexGrow: 2 },
                  { label: '状态', dataKey: 'status', align: 'right', flexGrow: 2 }
                ]}
              />
            </>
          )
        )}
      </section>
      <section>
        <h2>工具</h2>
        <Tools />
      </section>
      <section>
        <h2>相关链接</h2>
        <Links />
      </section>
    </>
  )
}
