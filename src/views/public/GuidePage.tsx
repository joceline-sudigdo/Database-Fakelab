'use client'
import PageHeader from '@/components/common/PageHeader'
import AsyncState from '@/components/common/AsyncState'
import { useAsync } from '@/hooks/useAsync'
import { customizerService } from '@/services/customizer.service'
import { addOn } from '@/utils/labels'

// Ilustrasi penampang: tinggi lapisan tinta (ink) dan seberapa dalam tinta meresap (bleed).
const profile: Record<string, { ink: number; bleed: number; note: string }> = {
  't-plastisol': { ink: 6, bleed: 1, note: 'Lapisan tinta tebal di atas serat. Warna pekat, cocok untuk desain solid.' },
  't-dtf': { ink: 3, bleed: 0, note: 'Film transfer dengan detail halus dan gradasi. Cocok untuk desain full color.' },
  't-discharge': { ink: 0, bleed: 6, note: 'Tinta menghapus warna kain dan menggantinya. Terasa lembut, terbaik di kain gelap katun.' },
  't-hd3d': { ink: 10, bleed: 0, note: 'Tinta bertumpuk membentuk relief timbul. Cocok untuk logo dan teks tebal.' },
  't-bordir': { ink: 5, bleed: 2, note: 'Benang dijahit menembus kain. Kesan premium, cocok untuk polo, kemeja, jaket, dan topi.' },
  't-uv': { ink: 2, bleed: 0, note: 'Tinta UV dikeringkan sinar ultraviolet di permukaan keras seperti tumbler. Full color.' },
  't-laser': { ink: 0, bleed: 3, note: 'Laser mengikis lapisan permukaan logam. Permanen, satu warna, tidak luntur.' },
}

function CrossSection({ ink, bleed }: { ink: number; bleed: number }) {
  return (
    <svg viewBox="0 0 120 44" className="w-full" role="img" aria-label="Penampang lapisan sablon">
      <rect x="0" y="24" width="120" height="20" fill="hsl(var(--muted))" />
      {Array.from({ length: 12 }).map((_, i) => <path key={i} d={`M${i * 10} 34 q5 -6 10 0`} stroke="hsl(var(--muted-foreground))" fill="none" strokeWidth="0.7" />)}
      {ink > 0 && <rect x="20" y={24 - ink} width="80" height={ink} fill="hsl(var(--primary))" />}
      {bleed > 0 && <rect x="20" y="24" width="80" height={bleed} fill="hsl(var(--primary))" opacity="0.7" />}
    </svg>
  )
}

const fabricNotes: Record<string, string> = {
  'f-16s': 'Katun tebal dengan jatuh kaku. Pilihan untuk potongan boxy dan oversize.',
  'f-24s': 'Katun combed halus dan adem. Bahan standar yang nyaman untuk pemakaian harian.',
  'f-fleece': 'Kain tebal 330 gram per meter persegi. Hangat dan stabil untuk hoodie dan jaket.',
}

export default function GuidePage() {
  const { data, loading, error, reload } = useAsync(() => customizerService.options(), [])
  return (
    <>
      <PageHeader judul="Panduan Sablon & Tinta" deskripsi="Pilih teknik dan bahan yang sesuai desain, anggaran, dan karakter produk." />
      <section className="mx-auto max-w-7xl space-y-14 px-5 py-10">
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!data}>
          <div>
            <h2 className="text-2xl font-bold">Teknik sablon</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {data?.techniques.map((t) => (
                <article key={t.id} className="panel p-5">
                  <div className="flex items-baseline justify-between"><h3 className="text-lg font-bold">{t.nama}</h3><span className="label-tech">{addOn(t.tambahan)}{t.tambahan ? '/pcs' : ''}</span></div>
                  <div className="my-4"><CrossSection ink={profile[t.id]?.ink ?? 4} bleed={profile[t.id]?.bleed ?? 0} /></div>
                  <p className="text-sm text-muted-foreground">{profile[t.id]?.note ?? t.deskripsi}</p>
                </article>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">Pilihan bahan</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {data?.fabrics.map((f) => (
                <article key={f.id} className="panel p-5">
                  <h3 className="font-bold">{f.nama}</h3><p className="label-tech mt-1">{addOn(f.tambahan)}{f.tambahan ? '/pcs' : ''}</p>
                  <p className="mt-3 text-sm text-muted-foreground">{fabricNotes[f.id] ?? f.deskripsi}</p>
                </article>
              ))}
            </div>
          </div>
        </AsyncState>
      </section>
    </>
  )
}
