/** Membaca gambar kecil sebagai data URL (batas localStorage). Mock: kelak diganti unggahan ke server. */
export function readSmallImage(f: File, maxKb = 300): Promise<string> {
  return new Promise((res, rej) => {
    if (!f.type.startsWith('image/')) return rej(new Error('File harus berupa gambar.'))
    if (f.size > maxKb * 1024) return rej(new Error(`Ukuran gambar maksimal ${maxKb} KB.`))
    const r = new FileReader()
    r.onload = () => res(r.result as string); r.onerror = () => rej(new Error('Gagal membaca file.'))
    r.readAsDataURL(f)
  })
}
