'use client'
import { useEffect, useState, type ReactNode } from 'react'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import ListEditor from '@/components/dashboard/ListEditor'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { customizerService } from '@/services/customizer.service'
import { inputCls } from '@/utils/labels'
import type { DiscountTier, Fabric, PrintSizeOption, PrintTechnique, StoreSettings } from '@/types'
import PageTitle from '@/components/dashboard/PageTitle'

function Section({ title, children, onSave, hint }: { title: string; children: ReactNode; onSave: () => Promise<unknown>; hint?: string }) {
  const { flash, node } = useFlash()
  const [busy, setBusy] = useState(false)
  return (
    <section className="panel space-y-3 p-5">
      <h2 className="text-lg font-bold">{title}</h2>{hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {children}
      <div className="flex items-center gap-3"><button className="btn btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); try { await onSave(); flash(true, 'Tersimpan.') } catch (e) { flash(false, e instanceof Error ? e.message : 'Gagal.') } finally { setBusy(false) } }}>Simpan</button>{node}</div>
    </section>
  )
}
const rid = (p: string) => p + crypto.randomUUID().slice(0, 6)
const named = <T extends { nama: string }>(l: T[]) => { if (l.some((x) => !x.nama.trim())) throw new Error('Nama tidak boleh kosong.'); return l }

export default function AdminMaster() {
  const { data, loading, error, reload } = useAsync(() => customizerService.options(), [])
  const [fabrics, setFabrics] = useState<Fabric[]>([])
  const [techs, setTechs] = useState<PrintTechnique[]>([])
  const [sizes, setSizes] = useState<PrintSizeOption[]>([])
  const [tiers, setTiers] = useState<DiscountTier[]>([])
  const [st, setSt] = useState<StoreSettings | null>(null)
  useEffect(() => { if (data) { setFabrics(data.fabrics); setTechs(data.techniques); setSizes(data.printSizes); setTiers(data.tiers); setSt(data.settings) } }, [data])

  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Manajemen toko" title="Master Opsi" sub="Kelola pilihan bahan, tambahan harga, dan deskripsi." />
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data || !st}>
        {st && (<div className="space-y-6">
          <Section title="Bahan" onSave={() => customizerService.saveFabrics(named(fabrics))}>
            <ListEditor rows={fabrics} onChange={setFabrics} makeNew={() => ({ id: rid('f-'), nama: '', tambahan: 0, deskripsi: '' })}
              cols={[{ key: 'nama', label: 'Nama', type: 'text' }, { key: 'tambahan', label: 'Tambahan (Rp)', type: 'number' }, { key: 'deskripsi', label: 'Deskripsi', type: 'text' }]} />
          </Section>
          <Section title="Teknik sablon" onSave={() => customizerService.saveTechniques(named(techs))}>
            <ListEditor rows={techs} onChange={setTechs} makeNew={() => ({ id: rid('t-'), nama: '', tambahan: 0, deskripsi: '' })}
              cols={[{ key: 'nama', label: 'Nama', type: 'text' }, { key: 'tambahan', label: 'Tambahan (Rp/pcs)', type: 'number' }, { key: 'deskripsi', label: 'Deskripsi', type: 'text' }]} />
          </Section>
          <Section title="Ukuran cetak" hint="Ukuran tetap (A3, A4, A5, LOGO). Hanya tambahan harga yang dapat diubah." onSave={() => customizerService.savePrintSizes(sizes)}>
            <ListEditor rows={sizes} onChange={setSizes} canRemove={false}
              cols={[{ key: 'label', label: 'Ukuran', type: 'text', readOnly: true }, { key: 'cm', label: 'Dimensi', type: 'text', readOnly: true }, { key: 'tambahan', label: 'Tambahan (Rp/pcs)', type: 'number' }]} />
          </Section>
          <Section title="Tingkat diskon grosir" hint="Kosongkan persen untuk tingkat Vendor Pabrik (negosiasi, tanpa diskon otomatis)."
            onSave={() => { if (tiers.some((t) => t.minQty < 1 || (t.persen !== null && (t.persen < 0 || t.persen > 100)))) throw new Error('Jumlah minimal ≥ 1 dan persen 0–100.'); return customizerService.saveTiers(tiers) }}>
            <ListEditor rows={tiers} onChange={setTiers} makeNew={() => ({ minQty: 1, persen: 0 })}
              cols={[{ key: 'minQty', label: 'Mulai (pcs)', type: 'number' }, { key: 'persen', label: 'Diskon (%)', type: 'number', nullable: true }, { key: 'catatan', label: 'Catatan', type: 'text' }]} />
          </Section>
          <Section title="Pengaturan toko" onSave={() => { if (st.minimalOrder < 1) throw new Error('Minimal order minimal 1.'); return customizerService.saveSettings(st) }}>
            <div className="grid gap-4 sm:grid-cols-3">
              {([['biayaFilm', 'Biaya film & screen (Rp)'], ['gratisFilmMinQty', 'Gratis film mulai (pcs)'], ['minimalOrder', 'Minimal order (pcs)']] as const).map(([k, l]) => (
                <Field key={k} label={l}><input type="number" min={0} className={inputCls} value={st[k]} onChange={(e) => setSt({ ...st, [k]: Math.max(0, Number(e.target.value) || 0) })} /></Field>))}
            </div>
          </Section>
        </div>)}
      </AsyncState>
    </div>
  )
}
