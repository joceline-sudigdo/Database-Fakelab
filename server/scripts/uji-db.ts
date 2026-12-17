/**
 * FAKELAB — Uji database: fungsional, konkurensi (dua sesi sungguhan), isolation level, dan benchmark index.
 *
 *   npm run uji:db                 → menyalakan PostgreSQL sekali-pakai di folder sementara,
 *                                    memuat database/schema.sql + seed_stok.sql, menjalankan semua uji,
 *                                    menulis database/tests/hasil/hasil-uji-db.md, lalu mematikan dan
 *                                    menghapus database itu. Tidak menyentuh Supabase.
 *   npm run uji:db -- --db <url>   → memakai database yang sudah ada (skema sudah dimuat).
 *                                    Data uji berawalan "UJI-K" TIDAK dihapus dan penghitung nomor invoice
 *                                    bertambah, jadi JANGAN arahkan ke database produksi.
 *   --tanpa-benchmark              → lewati benchmark index (lebih cepat).
 *
 * Semua aturan yang diuji di sini dijaga oleh database (fungsi PL/pgSQL, trigger, CHECK, row lock).
 * Skrip ini hanya membuka beberapa koneksi sekaligus untuk membuktikan perilakunya saat diakses bersamaan.
 */
import { Client } from 'pg'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '..', '..')
const DB_DIR = path.join(ROOT, 'database')
const OUT_FILE = path.join(DB_DIR, 'tests', 'hasil', 'hasil-uji-db.md')

const args = process.argv.slice(2)
const argDb = args.includes('--db') ? args[args.indexOf('--db') + 1] : undefined
const tanpaBenchmark = args.includes('--tanpa-benchmark')

// ---------------------------------------------------------------------------------------------
// Pencatatan hasil
// ---------------------------------------------------------------------------------------------
type Hasil = { kelompok: string; uji: string; harapan: string; ok: boolean; detail: string; lewati?: boolean }
const hasil: Hasil[] = []
const label = (h: { ok: boolean; lewati?: boolean }) => (h.lewati ? 'DILEWATI' : h.ok ? 'LULUS' : 'GAGAL')
function catat(kelompok: string, uji: string, harapan: string, ok: boolean, detail: string, lewati = false) {
  hasil.push({ kelompok, uji, harapan, ok, detail, lewati })
  console.log(`  ${label({ ok, lewati }).padEnd(8)} ${uji}\n           ${detail}`)
}

type DbErr = { code?: string; message: string }
type Coba<T> = { ok: true; val: T } | { ok: false; err: DbErr }
async function coba<T>(p: Promise<T>): Promise<Coba<T>> {
  try {
    return { ok: true, val: await p }
  } catch (e) {
    const err = e as { code?: string; message?: string }
    return { ok: false, err: { code: err.code, message: String(err.message ?? e) } }
  }
}
const kodeError = (r: Coba<unknown>) => (r.ok ? 'sukses' : r.err.message.split(':')[0])
const pesan = (r: Coba<unknown>) => (r.ok ? 'sukses' : r.err.message)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------------------------
// PostgreSQL sekali-pakai (binary dari paket embedded-postgres; dijalankan lewat pg_ctl agar juga
// bisa dari terminal Administrator di Windows)
// ---------------------------------------------------------------------------------------------
async function portBebas(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.listen(0, '127.0.0.1', () => {
      const port = (srv.address() as net.AddressInfo).port
      srv.close(() => resolve(port))
    })
    srv.on('error', reject)
  })
}

async function nyalakanPostgres(): Promise<{ url: string; stop: () => void; versi: string }> {
  const platform = { win32: 'windows', darwin: 'darwin', linux: 'linux' }[process.platform as string]
  const arch = { x64: 'x64', arm64: 'arm64' }[process.arch as string]
  const paket = `@embedded-postgres/${platform}-${arch}`
  let bin: { initdb: string; pg_ctl: string }
  try {
    bin = await import(paket)
  } catch {
    throw new Error(`Paket ${paket} tidak ditemukan. Jalankan "npm install" di folder server, atau pakai --db <url>.`)
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fakelab-uji-'))
  const data = path.join(dir, 'data')
  const port = await portBebas()
  execFileSync(bin.initdb, ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { stdio: 'ignore' })
  execFileSync(bin.pg_ctl, ['-D', data, '-o', `-p ${port} -c max_connections=100`, '-l', path.join(dir, 'pg.log'), '-w', 'start'], {
    stdio: 'ignore',
  })
  const stop = () => {
    try {
      execFileSync(bin.pg_ctl, ['-D', data, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  try {
    const admin = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres' })
    await admin.connect()
    const versi = (await admin.query('SHOW server_version')).rows[0].server_version as string
    await admin.query('CREATE DATABASE fakelab_uji')
    await admin.query(`ALTER DATABASE fakelab_uji SET timezone TO 'Asia/Jakarta'`)
    await admin.end()
    const url = `postgres://postgres@127.0.0.1:${port}/fakelab_uji`
    const c = new Client({ connectionString: url })
    await c.connect()
    console.log('Memuat database/schema.sql dan database/seed_stok.sql ...')
    await c.query(fs.readFileSync(path.join(DB_DIR, 'schema.sql'), 'utf8'))
    await c.query(fs.readFileSync(path.join(DB_DIR, 'seed_stok.sql'), 'utf8'))
    await c.end()
    return { url, stop, versi }
  } catch (e) {
    stop()
    throw e
  }
}

// ---------------------------------------------------------------------------------------------
// Sesi dan pengamatan kunci
// ---------------------------------------------------------------------------------------------
let DB_URL = ''
const sesiTerbuka: Client[] = []
async function sesi(nama: string): Promise<Client> {
  const c = new Client({ connectionString: DB_URL, application_name: nama, statement_timeout: 20000 })
  await c.connect()
  sesiTerbuka.push(c)
  return c
}
const pid = (c: Client) => (c as unknown as { processID: number }).processID

/** Menunggu sampai sesi `target` terlihat sedang menunggu kunci (pg_stat_activity.wait_event_type = 'Lock'). */
async function tungguTerkunci(pengamat: Client, target: Client, batasMs = 5000) {
  const mulai = Date.now()
  while (Date.now() - mulai < batasMs) {
    const r = await pengamat.query(
      `SELECT wait_event_type, wait_event FROM pg_stat_activity WHERE pid = $1`,
      [pid(target)],
    )
    if (r.rows[0]?.wait_event_type === 'Lock') return { menunggu: true, jenis: `${r.rows[0].wait_event}` }
    await sleep(20)
  }
  return { menunggu: false, jenis: '-' }
}

// ---------------------------------------------------------------------------------------------
// Data uji (semua berawalan UJI-K)
// ---------------------------------------------------------------------------------------------
type Fixture = { tag: string; customer: number; adminA: number; adminB: number; product: number; technique: number; account: number }
let fx: Fixture
let seq = 0

async function siapkanFixture(c: Client): Promise<Fixture> {
  const tag = Date.now().toString(36).toUpperCase().slice(-6)
  const ins = async (sql: string, p: unknown[]) => (await c.query(sql, p)).rows[0].id as number
  const user = (nama: string, role: string) =>
    ins(`INSERT INTO users(nama, email, password_hash, role) VALUES ($1, $2, 'x', $3) RETURNING id`, [
      `UJI-K ${nama}`,
      `uji-k-${nama.toLowerCase().replace(/\s/g, '-')}-${tag}@fakelab.test`,
      role,
    ])
  const customer = await user('Pelanggan', 'customer')
  const adminA = await user('Admin A', 'admin')
  const adminB = await user('Admin B', 'admin')
  const product = await ins(
    `INSERT INTO products(category_id, nama, harga_dasar) VALUES ((SELECT id FROM product_categories WHERE kode = 'tshirt'), $1, 50000) RETURNING id`,
    [`UJI-K Kaos ${tag}`],
  )
  const technique = await ins(`INSERT INTO print_techniques(nama) VALUES ($1) RETURNING id`, [`UJI-K Teknik ${tag}`])
  const account = (await c.query(`SELECT id FROM payment_accounts WHERE aktif ORDER BY urutan LIMIT 1`)).rows[0].id as number
  return { tag, customer, adminA, adminB, product, technique, account }
}

/** Kain baru + bahan dasar kaos hitam ukuran M dan L dengan stok awal tertentu. */
async function bahanBaru(c: Client, stok: { M?: number; L?: number }) {
  const n = ++seq
  const fabric = (await c.query(`INSERT INTO fabrics(nama) VALUES ($1) RETURNING id`, [`UJI-K Kain ${fx.tag}-${n}`])).rows[0].id as number
  const mat: Record<string, number> = {}
  for (const [size, qty] of Object.entries(stok)) {
    const id = (
      await c.query(
        `INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size)
         VALUES ($1, $2, 'bahan_dasar', 'pcs', $3, $4, '#000000', $5) RETURNING id`,
        [`UJI-K-${fx.tag}-${n}-${size}`, `UJI-K Kaos Hitam ${size} #${n}`, fx.product, fabric, size],
      )
    ).rows[0].id as number
    if (qty && qty > 0) await c.query(`SELECT fn_adjust_stock($1::int, $2::numeric, 'Stok awal uji')`, [id, qty])
    mat[size] = id
  }
  return { fabric, mat }
}

/** Pesanan Langsung Bayar → tagihan terbit otomatis → bukti diunggah (status menunggu_verifikasi). */
async function pesananDenganBukti(c: Client, fabric: number, ukuran: [string, number][]) {
  const n = ++seq
  const total = 600000 + n * 1000
  const qty = ukuran.reduce((s, [, q]) => s + q, 0)
  const order = (
    await c.query(
      `INSERT INTO orders(kode, user_id, mode, status, estimasi_total, harga_final, penerima_nama, penerima_telepon, alamat, kota, kode_pos)
       VALUES ($1, $2, 'langsung_bayar', 'menunggu_pembayaran', $3, $3, 'Uji', '08', 'Jl. Uji', 'Malang', '65141') RETURNING id, kode`,
      [`FKL-${fx.tag}-${String(n).padStart(4, '0')}`, fx.customer, total],
    )
  ).rows[0] as { id: number; kode: string }
  const item = (
    await c.query(
      `INSERT INTO order_items(order_id, product_id, fabric_id, technique_id, print_size_kode, print_area, warna_kain,
                               unit_price, quantity, subtotal, price_snapshot)
       VALUES ($1, $2, $3, $4, 'A4', 'front_chest', '#000000', 25000, $5, $6, '{}') RETURNING id`,
      [order.id, fx.product, fabric, fx.technique, qty, total],
    )
  ).rows[0].id as number
  for (const [size, q] of ukuran) await c.query(`INSERT INTO order_item_sizes VALUES ($1, $2, $3)`, [item, size, q])
  const inv = (await c.query(`SELECT id, nominal_tagihan FROM invoices WHERE order_id = $1 AND status = 'terbuka'`, [order.id]))
    .rows[0] as { id: number; nominal_tagihan: number }
  const payment = (
    await c.query(
      `INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)
       VALUES ($1, $2, 'uji/bukti.png', 'bukti.png', 'image/png') RETURNING id`,
      [inv.id, fx.account],
    )
  ).rows[0].id as number
  return { order: order.id, kode: order.kode, payment, nominal: inv.nominal_tagihan }
}

const stok = async (c: Client, id: number) => {
  const r = (await c.query(`SELECT on_hand::float8 AS on_hand, reserved::float8 AS reserved FROM materials WHERE id = $1`, [id])).rows[0]
  return r as { on_hand: number; reserved: number }
}
const statusPesanan = async (c: Client, id: number) =>
  (await c.query(`SELECT status FROM orders WHERE id = $1`, [id])).rows[0].status as string

/** Verifikasi oleh seorang admin, dalam transaksi sendiri (sama seperti backend: withActor + fn_verify_payment). */
async function verifikasi(s: Client, admin: number, payment: number, nominal: number) {
  await s.query('BEGIN')
  await s.query(`SELECT set_config('app.user_id', $1, true)`, [String(admin)])
  const r = await coba(s.query(`SELECT fn_verify_payment($1::int, $2::int)`, [payment, nominal]))
  await s.query(r.ok ? 'COMMIT' : 'ROLLBACK')
  return r
}

// ---------------------------------------------------------------------------------------------
// K. Konkurensi
// ---------------------------------------------------------------------------------------------
async function ujiKonkurensi(setup: Client) {
  const K = 'Konkurensi'
  const A = await sesi('admin-A')
  const B = await sesi('admin-B')
  const P = await sesi('pengamat')

  // K1 — rebutan bahan terakhir, langkah demi langkah dengan bukti B benar-benar menunggu kunci
  console.log('\n[K1] Dua admin memverifikasi dua pesanan yang berebut stok terakhir')
  {
    const { fabric, mat } = await bahanBaru(setup, { M: 10 })
    const x = await pesananDenganBukti(setup, fabric, [['M', 8]])
    const y = await pesananDenganBukti(setup, fabric, [['M', 6]])
    await A.query('BEGIN')
    await A.query(`SELECT set_config('app.user_id', $1, true)`, [String(fx.adminA)])
    const rA = await coba(A.query(`SELECT fn_verify_payment($1::int, $2::int)`, [x.payment, x.nominal]))
    await B.query('BEGIN')
    await B.query(`SELECT set_config('app.user_id', $1, true)`, [String(fx.adminB)])
    const pB = coba(B.query(`SELECT fn_verify_payment($1::int, $2::int)`, [y.payment, y.nominal]))
    const tunggu = await tungguTerkunci(P, B)
    await A.query(rA.ok ? 'COMMIT' : 'ROLLBACK')
    const rB = await pB
    await B.query(rB.ok ? 'COMMIT' : 'ROLLBACK')
    const m = await stok(setup, mat.M)
    const sx = await statusPesanan(setup, x.order)
    const sy = await statusPesanan(setup, y.order)
    catat(
      K,
      'K1. Stok kaos M tersisa 10; pesanan X butuh 8 dan Y butuh 6 diverifikasi bersamaan',
      'X diproses; Y menunggu kunci lalu ditolak STOK_KURANG; reserved = 8, stok tidak minus',
      rA.ok && kodeError(rB) === 'STOK_KURANG' && tunggu.menunggu && m.on_hand === 10 && m.reserved === 8 &&
        sx === 'diproses' && sy === 'menunggu_verifikasi',
      `B menunggu kunci baris (${tunggu.jenis}): ${tunggu.menunggu ? 'ya' : 'tidak'}. A: ${pesan(rA)}. B: ${pesan(rB)}. ` +
        `Akhir: on_hand ${m.on_hand}, reserved ${m.reserved}, X ${sx}, Y ${sy}.`,
    )
  }

  // K2 — 50 putaran benar-benar paralel; dua bahan sekaligus, urutan ukuran dibalik agar rawan deadlock
  console.log('\n[K2] 50 putaran paralel rebutan dua bahan (M dan L)')
  {
    const PUTARAN = 50
    let lulus = 0
    let deadlock = 0
    let pelanggaran = 0
    const menang = { A: 0, B: 0 }
    const contohGagal: string[] = []
    for (let i = 0; i < PUTARAN; i++) {
      const { fabric, mat } = await bahanBaru(setup, { M: 5, L: 5 })
      const x = await pesananDenganBukti(setup, fabric, [['M', 4], ['L', 4]])
      const y = await pesananDenganBukti(setup, fabric, [['L', 3], ['M', 3]])
      const [rA, rB] = await Promise.all([
        verifikasi(A, fx.adminA, x.payment, x.nominal),
        verifikasi(B, fx.adminB, y.payment, y.nominal),
      ])
      const m = await stok(setup, mat.M)
      const l = await stok(setup, mat.L)
      const kode = [kodeError(rA), kodeError(rB)]
      if (rA.ok) menang.A++
      if (rB.ok) menang.B++
      if ([rA, rB].some((r) => !r.ok && r.err.code === '40P01')) deadlock++
      const aman = [m, l].every((s) => s.on_hand === 5 && s.reserved >= 0 && s.reserved <= s.on_hand)
      if (!aman) pelanggaran++
      const satuSukses = kode.filter((k) => k === 'sukses').length === 1 && kode.includes('STOK_KURANG')
      const reservedBenar = (rA.ok && m.reserved === 4 && l.reserved === 4) || (rB.ok && m.reserved === 3 && l.reserved === 3)
      if (satuSukses && aman && reservedBenar) lulus++
      else if (contohGagal.length < 3) contohGagal.push(`putaran ${i + 1}: ${kode.join(' / ')}, M ${JSON.stringify(m)}, L ${JSON.stringify(l)}`)
    }
    catat(
      K,
      `K2. ${PUTARAN} putaran paralel: X butuh M4+L4, Y butuh L3+M3, stok M5 dan L5`,
      'Setiap putaran tepat satu sukses dan satu STOK_KURANG; 0 deadlock; 0 stok minus',
      lulus === PUTARAN && deadlock === 0 && pelanggaran === 0,
      `${lulus}/${PUTARAN} putaran sesuai. Deadlock: ${deadlock}. Pelanggaran stok: ${pelanggaran}. ` +
        `Pemenang: admin A ${menang.A}×, admin B ${menang.B}×.` + (contohGagal.length ? ` ${contohGagal.join('; ')}` : ''),
    )
  }

  // K3 — verifikasi ganda atas bukti yang sama
  console.log('\n[K3] Dua admin menekan Terima pada bukti yang sama')
  {
    const { fabric } = await bahanBaru(setup, { M: 1000 })
    const z = await pesananDenganBukti(setup, fabric, [['M', 12]])
    await A.query('BEGIN')
    await A.query(`SELECT set_config('app.user_id', $1, true)`, [String(fx.adminA)])
    const rA = await coba(A.query(`SELECT fn_verify_payment($1::int, $2::int)`, [z.payment, z.nominal]))
    await B.query('BEGIN')
    await B.query(`SELECT set_config('app.user_id', $1, true)`, [String(fx.adminB)])
    const pB = coba(B.query(`SELECT fn_verify_payment($1::int, $2::int)`, [z.payment, z.nominal]))
    const tunggu = await tungguTerkunci(P, B)
    await A.query(rA.ok ? 'COMMIT' : 'ROLLBACK')
    const rB = await pB
    await B.query(rB.ok ? 'COMMIT' : 'ROLLBACK')
    const cek = (
      await setup.query(
        `SELECT (SELECT count(*) FROM invoices WHERE order_id = $1 AND status = 'lunas')::int AS lunas,
                (SELECT count(*) FROM order_status_history WHERE order_id = $1 AND status = 'diproses')::int AS diproses,
                (SELECT diproses_oleh FROM payments WHERE id = $2) AS oleh`,
        [z.order, z.payment],
      )
    ).rows[0]
    catat(
      K,
      'K3a. Verifikasi ganda, langkah demi langkah',
      'B menunggu kunci, lalu SUDAH_DIPROSES; tagihan lunas 1 kali; pelaku tercatat admin A',
      rA.ok && kodeError(rB) === 'SUDAH_DIPROSES' && tunggu.menunggu && cek.lunas === 1 && cek.diproses === 1 && cek.oleh === fx.adminA,
      `B menunggu kunci: ${tunggu.menunggu ? 'ya' : 'tidak'}. B: ${pesan(rB)}. Tagihan lunas: ${cek.lunas}, ` +
        `riwayat "diproses": ${cek.diproses}, diproses_oleh = admin A: ${cek.oleh === fx.adminA ? 'ya' : 'tidak'}.`,
    )

    const PUTARAN = 20
    let lulus = 0
    for (let i = 0; i < PUTARAN; i++) {
      const w = await pesananDenganBukti(setup, fabric, [['M', 12]])
      const [ra, rb] = await Promise.all([
        verifikasi(A, fx.adminA, w.payment, w.nominal),
        verifikasi(B, fx.adminB, w.payment, w.nominal),
      ])
      const kode = [kodeError(ra), kodeError(rb)].sort()
      const lunas = (await setup.query(`SELECT count(*)::int n FROM invoices WHERE order_id = $1 AND status = 'lunas'`, [w.order])).rows[0].n
      if (kode[0] === 'SUDAH_DIPROSES' && kode[1] === 'sukses' && lunas === 1) lulus++
    }
    catat(
      K,
      `K3b. Verifikasi ganda ${PUTARAN} putaran paralel`,
      'Setiap putaran: satu sukses, satu SUDAH_DIPROSES, tagihan lunas tepat 1',
      lulus === PUTARAN,
      `${lulus}/${PUTARAN} putaran sesuai.`,
    )
  }

  // K4 — nomor invoice dari 20 transaksi bersamaan, 5 di antaranya dibatalkan (rollback)
  console.log('\n[K4] 20 transaksi meminta nomor invoice bersamaan, 5 di-rollback')
  {
    const N = 20
    const sesiN = await Promise.all(Array.from({ length: N }, (_, i) => sesi(`invoice-${i + 1}`)))
    const sebelum = Number(
      (await setup.query(`SELECT COALESCE((SELECT nomor_terakhir FROM invoice_counters WHERE periode = to_char(now(), 'YYMM')), 0) AS n`)).rows[0].n,
    )
    const t0 = Date.now()
    const hasilNo = await Promise.all(
      sesiN.map(async (s, i) => {
        await s.query('BEGIN')
        const no = (await s.query(`SELECT fn_next_invoice_no() AS no`)).rows[0].no as string
        await s.query('SELECT pg_sleep(0.02)')
        const batal = i % 4 === 0
        await s.query(batal ? 'ROLLBACK' : 'COMMIT')
        return { no, batal }
      }),
    )
    const lama = Date.now() - t0
    const tersimpan = hasilNo.filter((h) => !h.batal).map((h) => Number(h.no.slice(-4))).sort((a, b) => a - b)
    const harapan = Array.from({ length: tersimpan.length }, (_, i) => sebelum + 1 + i)
    const sesudah = Number(
      (await setup.query(`SELECT nomor_terakhir AS n FROM invoice_counters WHERE periode = to_char(now(), 'YYMM')`)).rows[0].n,
    )
    const prefix = hasilNo[0].no.slice(0, 9)
    catat(
      K,
      `K4. ${N} transaksi bersamaan meminta nomor invoice; ${N / 4} di-rollback`,
      `${N - N / 4} nomor tersimpan berurutan tanpa lompatan dan tanpa duplikat`,
      JSON.stringify(tersimpan) === JSON.stringify(harapan) && sesudah === sebelum + tersimpan.length,
      `Nomor tersimpan: ${prefix}${String(tersimpan[0]).padStart(4, '0')} s.d. ${prefix}${String(tersimpan.at(-1)).padStart(4, '0')} ` +
        `(${tersimpan.length} nomor, penghitung ${sebelum} → ${sesudah}). Total waktu ${lama} ms: transaksi antre di baris penghitung.`,
    )
  }
}

// ---------------------------------------------------------------------------------------------
// I. Isolation level dan anomali (tabel demo uji_isolasi / uji_kanal, dihapus di akhir)
// ---------------------------------------------------------------------------------------------
async function ujiIsolasi(setup: Client) {
  const I = 'Isolasi'
  const A = await sesi('isolasi-A')
  const B = await sesi('isolasi-B')
  const P = await sesi('pengamat-isolasi')
  await setup.query(`DROP TABLE IF EXISTS uji_isolasi, uji_kanal`)
  await setup.query(`CREATE TABLE uji_isolasi (id INT PRIMARY KEY, saldo INT NOT NULL)`)
  await setup.query(`CREATE TABLE uji_kanal (id INT PRIMARY KEY, aktif BOOLEAN NOT NULL)`)
  const reset = (n = 100) => setup.query(`INSERT INTO uji_isolasi VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET saldo = $1`, [n])
  const saldo = async (s: Client, kunci = '') => Number((await s.query(`SELECT saldo FROM uji_isolasi WHERE id = 1 ${kunci}`)).rows[0].saldo)
  const tulis = (s: Client, n: number) => s.query(`UPDATE uji_isolasi SET saldo = $1 WHERE id = 1`, [n])

  // I1 — lost update: baca lalu tulis tanpa kunci di READ COMMITTED
  console.log('\n[I1] Lost update tanpa kunci (READ COMMITTED)')
  {
    await reset()
    await A.query('BEGIN'); await B.query('BEGIN')
    const a = await saldo(A); const b = await saldo(B)
    await tulis(A, a + 10); await A.query('COMMIT')
    await tulis(B, b + 10); await B.query('COMMIT')
    const akhir = await saldo(setup)
    catat(I, 'I1. Dua sesi membaca saldo 100 lalu masing-masing menambah 10, tanpa kunci (READ COMMITTED)',
      'Anomali lost update muncul: saldo akhir 110, seharusnya 120',
      akhir === 110, `Saldo akhir ${akhir}. Tambahan dari sesi A tertimpa oleh sesi B. Pola inilah yang dihindari fungsi stok dan pembayaran.`)
  }

  // I2 — SELECT ... FOR UPDATE (pola yang dipakai fn_verify_payment, fn_reserve_order)
  console.log('\n[I2] SELECT ... FOR UPDATE')
  {
    await reset()
    await A.query('BEGIN'); await B.query('BEGIN')
    const a = await saldo(A, 'FOR UPDATE')
    const pB = saldo(B, 'FOR UPDATE')
    const tunggu = await tungguTerkunci(P, B)
    await tulis(A, a + 10); await A.query('COMMIT')
    const b = await pB
    await tulis(B, b + 10); await B.query('COMMIT')
    const akhir = await saldo(setup)
    catat(I, 'I2. Skenario I1 dengan SELECT ... FOR UPDATE',
      'Sesi B menunggu sampai A selesai, lalu membaca 110; saldo akhir 120',
      tunggu.menunggu && b === 110 && akhir === 120, `B menunggu kunci: ${tunggu.menunggu ? 'ya' : 'tidak'}; B membaca ${b}; saldo akhir ${akhir}.`)
  }

  // I3 — REPEATABLE READ tanpa kunci: konflik tulis ditolak 40001, aplikasi mengulang
  console.log('\n[I3] REPEATABLE READ: serialization failure lalu retry')
  {
    await reset()
    await A.query('BEGIN ISOLATION LEVEL REPEATABLE READ'); await B.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    const a = await saldo(A); const b = await saldo(B)
    await tulis(A, a + 10)
    const pB = coba(tulis(B, b + 10))
    const tunggu = await tungguTerkunci(P, B)
    await A.query('COMMIT')
    const rB = await pB
    await B.query('ROLLBACK')
    await B.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    const b2 = await saldo(B); await tulis(B, b2 + 10); await B.query('COMMIT')
    const akhir = await saldo(setup)
    catat(I, 'I3. Skenario I1 di REPEATABLE READ tanpa kunci',
      'Sesi B ditolak SQLSTATE 40001 (could not serialize); setelah diulang saldo akhir 120',
      !rB.ok && rB.err.code === '40001' && akhir === 120,
      `B menunggu kunci: ${tunggu.menunggu ? 'ya' : 'tidak'}; B ditolak: ${rB.ok ? '-' : `${rB.err.code} ${rB.err.message}`}; setelah retry saldo ${akhir}.`)
  }

  // I4 — non-repeatable read di READ COMMITTED vs snapshot di REPEATABLE READ
  console.log('\n[I4] Non-repeatable read')
  {
    await reset()
    await A.query('BEGIN ISOLATION LEVEL READ COMMITTED')
    const rc1 = await saldo(A)
    await tulis(B, 150)
    const rc2 = await saldo(A)
    await A.query('COMMIT')
    await reset()
    await A.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
    const rr1 = await saldo(A)
    await tulis(B, 150)
    const rr2 = await saldo(A)
    await A.query('COMMIT')
    catat(I, 'I4. Sesi A membaca dua kali; di antaranya sesi B mengubah saldo 100 → 150 dan commit',
      'READ COMMITTED: bacaan kedua berubah (100 → 150). REPEATABLE READ: tetap 100 (snapshot)',
      rc1 === 100 && rc2 === 150 && rr1 === 100 && rr2 === 100,
      `READ COMMITTED: ${rc1} → ${rc2}. REPEATABLE READ: ${rr1} → ${rr2}.`)
  }

  // I5 — write skew: aturan "minimal satu kanal pembayaran aktif" dicek di aplikasi
  console.log('\n[I5] Write skew: minimal satu kanal aktif')
  {
    const putaran = async (level: string) => {
      await setup.query(`DELETE FROM uji_kanal`)
      await setup.query(`INSERT INTO uji_kanal VALUES (1, true), (2, true)`)
      await A.query(`BEGIN ISOLATION LEVEL ${level}`); await B.query(`BEGIN ISOLATION LEVEL ${level}`)
      const na = Number((await A.query(`SELECT count(*) n FROM uji_kanal WHERE aktif`)).rows[0].n)
      const nb = Number((await B.query(`SELECT count(*) n FROM uji_kanal WHERE aktif`)).rows[0].n)
      // masing-masing owner menonaktifkan kanal yang berbeda karena "masih ada kanal lain yang aktif"
      const ra = await coba((async () => { if (na > 1) await A.query(`UPDATE uji_kanal SET aktif = false WHERE id = 1`); await A.query('COMMIT') })())
      const rb = await coba((async () => { if (nb > 1) await B.query(`UPDATE uji_kanal SET aktif = false WHERE id = 2`); await B.query('COMMIT') })())
      if (!ra.ok) await A.query('ROLLBACK').catch(() => {})
      if (!rb.ok) await B.query('ROLLBACK').catch(() => {})
      const aktif = Number((await setup.query(`SELECT count(*) n FROM uji_kanal WHERE aktif`)).rows[0].n)
      return { ra, rb, aktif }
    }
    const rr = await putaran('REPEATABLE READ')
    const sz = await putaran('SERIALIZABLE')
    const ditolak = [sz.ra, sz.rb].filter((r) => !r.ok) as { ok: false; err: DbErr }[]
    catat(I, 'I5. Dua owner bersamaan menonaktifkan kanal berbeda; masing-masing mengecek "masih ada ≥ 2 kanal aktif"',
      'REPEATABLE READ: write skew, kanal aktif tinggal 0. SERIALIZABLE: satu transaksi ditolak 40001, kanal aktif tetap 1',
      rr.ra.ok && rr.rb.ok && rr.aktif === 0 && ditolak.length === 1 && ditolak[0].err.code === '40001' && sz.aktif === 1,
      `REPEATABLE READ → kanal aktif ${rr.aktif}. SERIALIZABLE → kanal aktif ${sz.aktif}; ditolak: ${ditolak.map((d) => `${d.err.code} ${d.err.message}`).join('; ') || '-'}.`)
  }

  // I6 — jaring pengaman terakhir: CHECK (reserved <= on_hand) menolak bug aplikasi yang melewati fungsi stok
  console.log('\n[I6] CHECK constraint sebagai jaring pengaman')
  {
    const { mat } = await bahanBaru(setup, { M: 10 })
    await A.query('BEGIN'); await B.query('BEGIN')
    // "aplikasi bug": memeriksa stok sendiri lalu UPDATE langsung, tidak lewat fn_stock_move
    const tersediaA = Number((await A.query(`SELECT on_hand - reserved AS n FROM materials WHERE id = $1`, [mat.M])).rows[0].n)
    const tersediaB = Number((await B.query(`SELECT on_hand - reserved AS n FROM materials WHERE id = $1`, [mat.M])).rows[0].n)
    await A.query(`UPDATE materials SET reserved = reserved + 8 WHERE id = $1`, [mat.M])
    const pB = coba(B.query(`UPDATE materials SET reserved = reserved + 6 WHERE id = $1`, [mat.M]))
    const tunggu = await tungguTerkunci(P, B)
    await A.query('COMMIT')
    const rB = await pB
    await B.query('ROLLBACK')
    const m = await stok(setup, mat.M)
    catat(I, 'I6. Aplikasi bug melewati fungsi stok: dua sesi sama-sama melihat tersedia 10, lalu menambah reserved 8 dan 6',
      'Sesi kedua ditolak CHECK (SQLSTATE 23514); reserved 8 ≤ on_hand 10',
      tersediaA === 10 && tersediaB === 10 && !rB.ok && rB.err.code === '23514' && m.reserved === 8,
      `Keduanya melihat tersedia ${tersediaA}/${tersediaB}. B menunggu kunci: ${tunggu.menunggu ? 'ya' : 'tidak'}; ` +
        `B: ${rB.ok ? 'sukses' : `${rB.err.code} ${rB.err.message}`}. Akhir: on_hand ${m.on_hand}, reserved ${m.reserved}.`)
  }

  await setup.query(`DROP TABLE IF EXISTS uji_isolasi, uji_kanal`)
}

// ---------------------------------------------------------------------------------------------
// Uji fungsional (test_supabase.sql) dan benchmark (benchmark_index.sql)
// ---------------------------------------------------------------------------------------------
async function jalankanFileSql(c: Client, file: string) {
  const r = await c.query(fs.readFileSync(path.join(DB_DIR, file), 'utf8'))
  const last = Array.isArray(r) ? r[r.length - 1] : r
  return last.rows as Record<string, unknown>[]
}

async function ujiFungsional(c: Client) {
  console.log('\n[F] database/test_supabase.sql')
  const rows = await jalankanFileSql(c, 'test_supabase.sql')
  for (const r of rows) {
    const cronLokal = String(r.uji).includes('pg_cron') && String(r.keterangan).includes('cron.job')
    catat('Fungsional', `F${r.no}. ${r.uji}`, 'LULUS', r.hasil === 'LULUS' || cronLokal,
      cronLokal ? 'Ekstensi pg_cron hanya ada di Supabase; jalankan test_supabase.sql di SQL Editor Supabase untuk uji ini.' : String(r.keterangan || '-'),
      cronLokal)
  }
}

// ---------------------------------------------------------------------------------------------
// Laporan markdown
// ---------------------------------------------------------------------------------------------
function tabel(head: string[], rows: string[][]) {
  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  return [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(esc).join(' | ')} |`)].join('\n')
}

function tulisLaporan(info: { versi: string; sumber: string; detik: number }, bench: Record<string, unknown>[] | null) {
  const per = (k: string) => hasil.filter((h) => h.kelompok === k)
  const ringkas = ['Fungsional', 'Konkurensi', 'Isolasi'].map((k) => {
    const h = per(k).filter((x) => !x.lewati)
    const lewat = per(k).length - h.length
    return [k, `${h.filter((x) => x.ok).length}/${h.length}` + (lewat ? ` (+${lewat} dilewati)` : '')]
  })
  const bagian = (judul: string, k: string, intro: string) =>
    `## ${judul}\n\n${intro}\n\n` +
    tabel(['Uji', 'Yang diharapkan', 'Hasil', 'Keterangan'], per(k).map((h) => [h.uji, h.harapan, label(h), h.detail]))

  const md = [
    '# Hasil Uji Database FAKELAB',
    '',
    `Dibuat otomatis oleh \`server/scripts/uji-db.ts\` (\`npm run uji:db\` di folder \`server\`) pada ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB.`,
    `PostgreSQL ${info.versi}, ${info.sumber}. Lama seluruh uji: ${info.detik.toFixed(1)} detik.`,
    '',
    tabel(['Kelompok', 'Lulus'], ringkas),
    '',
    bagian('1. Uji fungsional', 'Fungsional', 'Skenario `database/test_supabase.sql`: satu alur pesanan → tagihan → bukti → verifikasi → stok, semuanya dibatalkan di akhir.'),
    '',
    bagian('2. Uji konkurensi', 'Konkurensi',
      'Setiap uji membuka beberapa koneksi PostgreSQL sungguhan yang berjalan bersamaan. Pada uji langkah demi langkah, ' +
      '"menunggu kunci" dibuktikan dari `pg_stat_activity.wait_event_type = \'Lock\'` milik sesi kedua.'),
    '',
    bagian('3. Isolation level dan anomali', 'Isolasi',
      'I1, I4 (READ COMMITTED), dan I5 (REPEATABLE READ) sengaja memperlihatkan anomali. Uji dinyatakan LULUS jika perilaku PostgreSQL ' +
      'sesuai teori. I2, I3, I5 (SERIALIZABLE), dan I6 memperlihatkan cara mencegahnya. Itulah alasan fungsi uang dan stok ' +
      'FAKELAB memakai `SELECT ... FOR UPDATE` berurutan, ditambah CHECK sebagai jaring pengaman.'),
    '',
  ]
  if (bench) {
    md.push(
      '## 4. Benchmark index (`database/tests/benchmark_index.sql`)',
      '',
      `Data sintetis ${Number(bench[0]?.jumlah_pesanan ?? 0).toLocaleString('id-ID')} pesanan di schema terpisah. Waktu = Execution Time tercepat dari 3 kali EXPLAIN ANALYZE.`,
      '',
      tabel(
        ['No', 'Query aplikasi', 'Index', 'Tanpa index (ms)', 'Dengan index (ms)', 'Lebih cepat', 'Rencana tanpa index', 'Rencana dengan index'],
        bench.map((b) => [String(b.no), String(b.fitur), String(b.index_diuji), String(b.ms_tanpa_index), String(b.ms_dengan_index),
          `${b.lebih_cepat_x}×`, String(b.rencana_tanpa), String(b.rencana_dengan)]),
      ),
      '',
    )
  }
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
  fs.writeFileSync(OUT_FILE, md.join('\n'), 'utf8')
}

// ---------------------------------------------------------------------------------------------
async function main() {
  const t0 = Date.now()
  let stop: (() => void) | undefined
  let versi = ''
  let sumber = ''
  if (argDb) {
    const host = new URL(argDb).hostname
    if (!['localhost', '127.0.0.1', '::1'].includes(host) && !args.includes('--saya-paham')) {
      console.error(
        `Menolak menjalankan uji ke ${host}. Uji ini menulis data berawalan UJI-K dan menaikkan penghitung nomor invoice.\n` +
          'Pakai database uji terpisah, atau tambahkan --saya-paham jika yakin itu bukan database produksi.',
      )
      process.exit(2)
    }
    DB_URL = argDb
    sumber = `database ${host} (--db)`
  } else {
    console.log('Menyalakan PostgreSQL sekali-pakai ...')
    const pg = await nyalakanPostgres()
    DB_URL = pg.url
    stop = pg.stop
    versi = pg.versi
    sumber = 'database sekali-pakai lokal (schema.sql + seed_stok.sql)'
  }
  const setup = new Client({ connectionString: DB_URL, application_name: 'setup' })
  await setup.connect()
  sesiTerbuka.push(setup)
  try {
    versi ||= (await setup.query('SHOW server_version')).rows[0].server_version
    await ujiFungsional(setup)
    fx = await siapkanFixture(setup)
    await ujiKonkurensi(setup)
    await ujiIsolasi(setup)
    let bench: Record<string, unknown>[] | null = null
    if (!tanpaBenchmark) {
      console.log('\n[B] database/tests/benchmark_index.sql (±10–40 detik) ...')
      bench = await jalankanFileSql(setup, path.join('tests', 'benchmark_index.sql'))
      for (const b of bench) console.log(`  ${String(b.no).padStart(2)}. ${b.fitur}: ${b.ms_tanpa_index} ms → ${b.ms_dengan_index} ms (${b.lebih_cepat_x}×)`)
    }
    tulisLaporan({ versi, sumber, detik: (Date.now() - t0) / 1000 }, bench)
  } finally {
    await Promise.all(sesiTerbuka.map((c) => c.end().catch(() => {})))
    stop?.()
  }
  const dinilai = hasil.filter((h) => !h.lewati)
  const gagal = dinilai.filter((h) => !h.ok)
  const lewat = hasil.length - dinilai.length
  console.log(`\n${dinilai.length - gagal.length}/${dinilai.length} uji LULUS${lewat ? `, ${lewat} dilewati` : ''}. Laporan: ${path.relative(ROOT, OUT_FILE)}`)
  process.exit(gagal.length ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
