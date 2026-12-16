'use client'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { paymentService } from '@/services/payment.service'
import { formatRupiah } from '@/utils/format'

/**
 * QRIS dinamis: teks QR dibuat database (fn_invoice_qris) dengan nominal tagihan terkunci,
 * lalu digambar di browser. Pelanggan cukup scan, nominal terisi otomatis.
 */
export default function DynamicQris({ kode, accountId, nominal, invoiceNo }: { kode: string; accountId: string; nominal: number; invoiceNo: string }) {
  const [img, setImg] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setImg(null); setErr(null)
    paymentService.qris(kode, accountId)
      .then((q) => {
        if (!q.payload) throw new Error('QRIS dinamis belum diatur untuk kanal ini.')
        return QRCode.toDataURL(q.payload, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
      })
      .then((url) => { if (alive) setImg(url) })
      .catch((e) => { if (alive) setErr(e instanceof Error ? e.message : 'QRIS gagal dimuat.') })
    return () => { alive = false }
    // nominal & invoiceNo ikut agar QR dibuat ulang saat termin/tagihan berubah
  }, [kode, accountId, nominal, invoiceNo])

  if (err) return <p className="mt-3 pl-6 text-xs text-destructive">{err}</p>
  if (!img) return <p className="mt-3 pl-6 text-xs text-muted-foreground">Menyiapkan QRIS…</p>
  return (
    <span className="mt-3 block text-center">
      <img src={img} alt={`QRIS ${formatRupiah(nominal)}`} className="mx-auto max-h-64 border border-border bg-white p-2" />
      <span className="mt-1 block font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
        Scan · nominal {formatRupiah(nominal)} terisi otomatis
      </span>
    </span>
  )
}
