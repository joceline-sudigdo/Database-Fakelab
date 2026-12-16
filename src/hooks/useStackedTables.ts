'use client'
import { useEffect, type RefObject } from 'react'

/**
 * Memberi setiap <td> atribut data-label dari judul kolom (<th>) tabelnya, agar CSS `.stack-tables`
 * bisa menampilkan tabel sebagai kartu bertumpuk di layar HP. Ikut memantau tabel yang muncul belakangan
 * (data async, paginasi) lewat MutationObserver.
 */
export function useStackedTables(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const label = () => {
      root.querySelectorAll('table').forEach((table) => {
        const heads = Array.from(table.querySelectorAll('thead tr:last-child th')).map((th) => (th.textContent ?? '').trim())
        if (!heads.length) return
        table.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
          let col = 0
          Array.from(tr.children).forEach((cell) => {
            const span = (cell as HTMLTableCellElement).colSpan || 1
            const text = span === 1 ? heads[col] ?? '' : ''
            if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text)
            col += span
          })
        })
      })
    }
    label()
    let queued = false
    const obs = new MutationObserver(() => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => { queued = false; label() })
    })
    obs.observe(root, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [ref])
}
