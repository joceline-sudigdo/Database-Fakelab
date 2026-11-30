'use client'
export default function StatCard({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className="panel p-4"><p className="label-tech">{label}</p><p className={`mt-1 font-heading text-2xl font-bold ${tone}`}>{value}</p></div>
}
