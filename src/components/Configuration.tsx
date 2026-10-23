import { useEffect, useState } from 'react'
import _distributionsData from '@/assets/metadata/repository.json'

interface DistributionInfo {
  name: string
  seperated: boolean
  versions: string[]
}

const debSrcInfoDistributions = ['debian', 'kali', 'ubuntu']
const distributionsData: Record<string, DistributionInfo> = _distributionsData

const metaGlob = Object.entries(import.meta.glob(
  '@/contents/repository/*.template',
  { query: '?raw', import: 'default', eager: true }
))

const seperatedMetaGlob = Object.entries(import.meta.glob(
  '@/contents/repository/*/*.template',
  { query: '?raw', import: 'default', eager: true }
))

export default () => {
  const [selectedDistribution, setSelectedDistribution] = useState('archlinux')
  const [allVersions, setAllVersions] = useState(['rolling'])
  const [selectedVersion, setSelectedVersion] = useState('rolling')
  const [enableHTTPS, setEnableHTTPS] = useState(true)
  const [templateText, setTemplateText] = useState('')
  const shouldShowDebSrcInfo = debSrcInfoDistributions.includes(selectedDistribution)

  const handleDistribution = (distribution: string) => {
    setSelectedDistribution(distribution)
    setAllVersions(distributionsData[distribution].versions)
    setSelectedVersion(distributionsData[distribution].versions[0])
  }

  useEffect(() => {
    const constructTemplate = () => {
      const { seperated } = distributionsData[selectedDistribution]
      const templatePath = seperated ?
        `${selectedDistribution}/${selectedVersion}.template` :
        `${selectedDistribution}.template`

      const template = (seperated ? seperatedMetaGlob : metaGlob)
        .find(([key]) => key.endsWith(templatePath))![1] as string

      return template
        .replace(/{{ PROTOCOL }}/g, enableHTTPS ? 'https' : 'http')
        .replace(/{{ VERSION }}/g, selectedVersion)
        .replace(/{{ URL }}/g, import.meta.env.MIRROR_DOMAIN)
    }
    setTemplateText(constructTemplate())
  }, [selectedDistribution, selectedVersion, enableHTTPS])

  return (
    <div>
      <div className="field-row">
        <label htmlFor="configuration-distribution">发行版：</label>
        <select
          id="configuration-distribution"
          value={selectedDistribution}
          onChange={(event) => { handleDistribution(event.target.value) }}
        >
          {Object.keys(distributionsData).map((distribution) => (
            <option key={distribution} value={distribution}>
              {distributionsData[distribution].name}
            </option>
          ))}
        </select>
        <label htmlFor="configuration-version">版本：</label>
        <select
          id="configuration-version"
          value={selectedVersion}
          onChange={(event) => { setSelectedVersion(event.target.value) }}
        >
          {allVersions.map((version) => (
            <option key={version} value={version}>{version}</option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={enableHTTPS}
            onChange={(event) => { setEnableHTTPS(event.target.checked) }}
          />
          HTTPS
        </label>
      </div>
      {shouldShowDebSrcInfo && (
        <p className="note">
          <span className="error">[注意]</span> 源码库默认被禁用以提高同步速度，您可以取消注释以启用之！
        </p>
      )}
      <p><strong>配置内容：</strong></p>
      <pre className="code-block"><code>{templateText}</code></pre>
    </div>
  )
}
