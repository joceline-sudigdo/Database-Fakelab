"""C3 — Pembersihan data (Panduan §7.2).

- Duplikat dalam produk yang sama -> disimpan sekali.
- Teks yang sama muncul di >= 3 produk berbeda -> is_duplicate_suspect.
- Ulasan yang isinya hanya soal toko/kurir (< 3 kata tersisa) -> is_meaningful = False.
  Sisanya None: ditentukan nanti oleh ABSA (tanpa aspek fisik -> False).
- Kelas harga per kategori dari persentil P33/P66.
- Laporan kelengkapan data per kategori (target 25 produk x 20 ulasan).
"""
from __future__ import annotations

import re

import pandas as pd

from pipeline.importer import CATEGORIES, normalize_text

TARGET_PRODUCTS = 25
TARGET_REVIEWS_PER_PRODUCT = 20
MIN_REVIEWS_FALLBACK = 15  # aturan darurat bila data telat (Tugas §5)
CROSS_PRODUCT_DUP_MIN = 3
MIN_MEANINGFUL_WORDS = 3

# Frasa operasional: tentang toko/pengiriman, bukan tentang produk fisik.
OPERATIONAL_PHRASES = (
    "sesuai pesanan", "sesuai deskripsi", "cepat sampai", "sampai dengan selamat",
    "barang sampai", "pengiriman cepat", "terima kasih", "terimakasih", "makasih",
    "kurir", "pengiriman", "packing", "packingnya", "seller", "penjual", "toko",
    "respon", "fast respon", "ekspedisi", "mantap", "mantul", "ok", "oke", "sip",
    "recommended", "rekomen", "thanks", "thx", "good", "joss", "top",
)
_OP_PATTERN = re.compile(
    r"\b(" + "|".join(re.escape(p) for p in sorted(OPERATIONAL_PHRASES, key=len, reverse=True)) + r")\b"
)


def is_operational_only(text: str) -> bool:
    remaining = _OP_PATTERN.sub(" ", normalize_text(text)).split()
    return len(remaining) < MIN_MEANINGFUL_WORDS


def clean_reviews(reviews: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    before = len(reviews)
    df = reviews.drop_duplicates(subset=["external_ref", "text_hash"], keep="first").copy()
    dropped_same_product = before - len(df)

    products_per_hash = df.groupby("text_hash")["external_ref"].nunique()
    suspect_hashes = set(products_per_hash[products_per_hash >= CROSS_PRODUCT_DUP_MIN].index)
    df["is_duplicate_suspect"] = df["text_hash"].isin(suspect_hashes)

    df["is_meaningful"] = [False if is_operational_only(t) else None for t in df["teks"]]
    df["is_meaningful"] = df["is_meaningful"].astype("object")

    stats = {
        "ulasan_masuk": before,
        "duplikat_dalam_produk_dibuang": dropped_same_product,
        "duplikat_lintas_produk": int(df["is_duplicate_suspect"].sum()),
        "tanpa_makna": int((df["is_meaningful"] == False).sum()),  # noqa: E712
        "ulasan_bersih": len(df),
    }
    return df.reset_index(drop=True), stats


def assign_price_class(products: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Isi kelas_harga per kategori. Kembalikan juga batas P33/P66 (disimpan ke ai_settings)."""
    df = products.copy()
    df["kelas_harga"] = None
    bounds: dict[str, dict[str, float]] = {}
    for cat, group in df.groupby("kategori"):
        p33, p66 = group["harga"].quantile([0.33, 0.66]).tolist()
        bounds[cat] = {"p33": float(p33), "p66": float(p66)}
        df.loc[group.index, "kelas_harga"] = [
            "ekonomis" if h <= p33 else "menengah" if h <= p66 else "premium"
            for h in group["harga"]
        ]
    return df, bounds


def completeness_report(products: pd.DataFrame, reviews: pd.DataFrame) -> pd.DataFrame:
    """Satu baris per kategori: jumlah produk, ulasan, dan status kecukupan."""
    usable = reviews[reviews["is_meaningful"] != False]  # noqa: E712
    per_product = usable.groupby("external_ref").size()
    rows = []
    for cat in CATEGORIES:
        refs = products.loc[products["kategori"] == cat, "external_ref"]
        counts = per_product.reindex(refs, fill_value=0)
        n_prod = len(refs)
        full = int((counts >= TARGET_REVIEWS_PER_PRODUCT).sum())
        min_ok = int((counts >= MIN_REVIEWS_FALLBACK).sum())
        if n_prod == 0:
            status = "belum ada data"
        elif n_prod >= TARGET_PRODUCTS and full >= TARGET_PRODUCTS:
            status = "lengkap"
        elif n_prod >= TARGET_PRODUCTS and min_ok >= TARGET_PRODUCTS:
            status = "cukup (aturan 15 ulasan)"
        else:
            status = "kurang"
        rows.append({
            "kategori": cat,
            "produk": n_prod,
            "ulasan_dipakai": int(counts.sum()),
            "rata2_ulasan_per_produk": round(float(counts.mean()), 1) if n_prod else 0.0,
            f"produk_>={TARGET_REVIEWS_PER_PRODUCT}_ulasan": full,
            "status": status,
        })
    return pd.DataFrame(rows)
