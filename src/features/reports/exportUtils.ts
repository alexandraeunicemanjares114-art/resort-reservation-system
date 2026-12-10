export function exportToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '')
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportPrintablePdfReport(title: string, summaryRows: { label: string; value: string }[], tableHeaders: string[], tableRows: string[][]) {
  const win = window.open('', '_blank', 'width=960,height=720')
  if (!win) return

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')

  const summaryHtml = summaryRows
    .map(
      (r) =>
        `<div class="stat"><div class="label">${escapeHtml(r.label)}</div><div class="val">${escapeHtml(r.value)}</div></div>`
    )
    .join('')

  const headerHtml = tableHeaders.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const rowsHtml = tableRows
    .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('')

  win.document.write(`<!doctype html>
<html>
<head>
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 32px; }
  h1 { margin: 0 0 4px; font-size: 22px; color: #0a3d62; }
  .meta { color: #475569; font-size: 12px; margin-bottom: 20px; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .stat { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
  .label { font-size: 11px; text-transform: uppercase; color: #64748b; }
  .val { font-size: 18px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
</style>
</head>
<body>
  <h1>Azure Cove Resort &amp; Sanctuary — ${escapeHtml(title)}</h1>
  <div class="meta">Generated on ${new Date().toLocaleString()}</div>
  <div class="stats">${summaryHtml}</div>
  <table><thead><tr>${headerHtml}</tr></thead><tbody>${rowsHtml}</tbody></table>
  <script>window.onload = function(){ window.print(); }</script>
</body>
</html>`)
  win.document.close()
}
