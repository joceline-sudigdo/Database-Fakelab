'use client'
export default function StatCard({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className="panel border-l-4 border-l-primary p-4"><p className="label-tech">{label}</p><p className={`mt-2 font-display text-3xl ${tone}`}>{value}</p></div>
}
