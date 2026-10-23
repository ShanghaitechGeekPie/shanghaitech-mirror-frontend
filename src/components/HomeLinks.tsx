const linksData = [
  { title: '上海科技大学', href: 'https://www.shanghaitech.edu.cn' },
  { title: 'GeekPie 社团主页', href: 'https://geekpie.club' }
]

export default () => (
  <ul className="link-list">
    {linksData.map((item) => (
      <li key={item.href}>
        <a href={item.href} target="_blank" rel="noopener noreferrer">{item.title}</a>
      </li>
    ))}
  </ul>
)
