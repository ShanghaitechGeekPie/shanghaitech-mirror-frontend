import type { ReactNode } from 'react'

interface TableColumnMeta {
  label: string
  dataKey: string
  align: 'left' | 'center' | 'right'
  flexGrow?: number
}

interface DataTableProps {
  label: string
  columns: TableColumnMeta[]
  data: Record<string, ReactNode>[]
}

export default ({ label, columns, data }: DataTableProps) => {
  const totalGrow = columns.reduce((sum, column) => sum + (column.flexGrow ?? 1), 0)

  return (
    <div className="table-scroll">
      <table className="data-table" aria-label={label}>
        <colgroup>
          {columns.map((column) => (
            <col
              key={column.dataKey}
              style={{ width: `${((column.flexGrow ?? 1) / totalGrow) * 100}%` }}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.dataKey} scope="col" className={`cell-${column.align}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, index) => (
            <tr key={index}>
              {columns.map((column) => (
                <td key={column.dataKey} className={`cell-${column.align}`}>
                  {row[column.dataKey]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
