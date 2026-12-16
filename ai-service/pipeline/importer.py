"""C2 — Impor CSV market_products + market_reviews (template: dokumen/02-Dataset.md §5).

Yang dilakukan:
1. Validasi kolom wajib dan kode kategori.
2. Normalisasi angka (harga "Rp85.000", terjual "1,2rb+").
3. Anonimisasi teks ulasan (username, nomor HP, email, URL, nama toko).
4. Hitung text_hash = sha256(teks dinormalisasi).
Baris yang tidak valid tidak dibuang diam-diam: dikumpulkan di `errors`.
"""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd

CATEGORIES = (
    "tshirt", "polo", "kemeja", "hoodie", "outerwear",
    "pants", "headwear", "totebag", "tumbler",
)
SOURCES = ("tokopedia", "shopee", "lazada", "mitra", "prdect_id", "simulasi")

PRODUCT_COLUMNS = (
    "source", "kategori", "sub_jenis", "external_ref", "url", "judul", "deskripsi",
    "harga", "terjual_total", "rating_avg", "jumlah_ulasan", "tanggal_tayang",
    "image_url", "diambil_pada",
)
PRODUCT_REQUIRED = ("source", "kategori", "external_ref", "judul", "harga")
REVIEW_COLUMNS = ("external_ref", "rating", "teks", "tanggal_ulasan", "ada_foto_pembeli")
REVIEW_REQUIRED = ("external_ref", "rating", "teks")

# ---------- anonimisasi ----------
_RE_URL = re.compile(r"https?://\S+|www\.\S+", re.I)
_RE_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_RE_MENTION = re.compile(r"@\w+")
_RE_PHONE = re.compile(r"(\+62|62|0)8[\d\s-]{7,13}\d")


def anonymize(text: str, store_names: list[str] | None = None) -> str:
    out = _RE_URL.sub("[url]", text)
    out = _RE_EMAIL.sub("[email]", out)
    out = _RE_MENTION.sub("[user]", out)
    out = _RE_PHONE.sub("[telp]", out)
    for name in store_names or []:
        if name.strip():
            out = re.sub(re.escape(name.strip()), "[toko]", out, flags=re.I)
    return re.sub(r"\s+", " ", out).strip()


_RE_NON_WORD = re.compile(r"[^\w\s]", re.UNICODE)


def normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", _RE_NON_WORD.sub(" ", text.lower())).strip()


def text_hash(text: str) -> str:
    return hashlib.sha256(normalize_text(text).encode("utf-8")).hexdigest()


# ---------- angka ----------
def parse_int(value) -> int | None:
    """'Rp85.000' -> 85000, '1.200' -> 1200, 85000.0 -> 85000."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, (int, float)):
        return int(value)
    digits = re.sub(r"[^\d]", "", str(value))
    return int(digits) if digits else None


_RE_RB = re.compile(r"^\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?\s*\+?\s*(terjual)?\s*$", re.I)


def parse_sold(value) -> tuple[int | None, bool]:
    """'1rb+' -> (1000, True); '1,2rb' -> (1200, True); '850' -> (850, False)."""
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None, False
    if isinstance(value, (int, float)):
        return int(value), False
    s = str(value).strip()
    m = _RE_RB.match(s)
    if not m:
        return parse_int(s), False
    num, unit = m.group(1), (m.group(2) or "").lower()
    if not unit:
        return parse_int(num), "+" in s
    mult = 1_000 if unit in ("rb", "ribu", "k") else 1_000_000
    return int(round(float(num.replace(",", ".")) * mult)), True


def parse_bool(value) -> bool:
    return str(value).strip().lower() in ("true", "1", "ya", "y", "yes")


# ---------- impor ----------
@dataclass
class ImportResult:
    products: pd.DataFrame
    reviews: pd.DataFrame
    errors: list[str] = field(default_factory=list)


def _check_columns(df: pd.DataFrame, required: tuple[str, ...], name: str) -> None:
    missing = [c for c in required if c not in df.columns]
    if missing:
        raise ValueError(f"{name}: kolom wajib tidak ada: {', '.join(missing)}")


def load_products(df: pd.DataFrame, errors: list[str]) -> pd.DataFrame:
    _check_columns(df, PRODUCT_REQUIRED, "market_products.csv")
    df = df.copy()
    for col in PRODUCT_COLUMNS:
        if col not in df.columns:
            df[col] = None
    df["kategori"] = df["kategori"].astype(str).str.strip().str.lower()
    df["source"] = df["source"].astype(str).str.strip().str.lower()
    df["external_ref"] = df["external_ref"].astype(str).str.strip()
    df["harga"] = df["harga"].map(parse_int)

    sold = df["terjual_total"].map(parse_sold)
    df["terjual_total"] = [s[0] if s[0] is not None else 0 for s in sold]
    given = (
        df["terjual_perkiraan"].map(parse_bool).tolist()
        if "terjual_perkiraan" in df.columns
        else [False] * len(df)
    )
    df["terjual_perkiraan"] = [s[1] or g for s, g in zip(sold, given)]
    # "4,8" (desimal koma dari Sheets berlokal Indonesia) diterima sama seperti "4.8"
    df["rating_avg"] = pd.to_numeric(
        df["rating_avg"].astype(str).str.strip().str.replace(",", ".", regex=False),
        errors="coerce",
    )
    df["jumlah_ulasan"] = df["jumlah_ulasan"].map(parse_int).fillna(0).astype(int)

    keep = []
    for i, row in df.iterrows():
        line = i + 2  # +1 header, +1 karena 1-based
        problems = []
        if row["kategori"] not in CATEGORIES:
            problems.append(f"kategori '{row['kategori']}' tidak dikenal")
        if row["source"] not in SOURCES:
            problems.append(f"source '{row['source']}' tidak dikenal")
        if not row["harga"] or row["harga"] <= 0:
            problems.append("harga kosong/<= 0")
        if not str(row["judul"]).strip() or str(row["judul"]) == "nan":
            problems.append("judul kosong")
        if pd.notna(row["rating_avg"]) and not 0 <= row["rating_avg"] <= 5:
            problems.append("rating_avg di luar 0-5")
        if problems:
            errors.append(f"produk baris {line} ({row['external_ref']}): " + "; ".join(problems))
        else:
            keep.append(i)
    df = df.loc[keep]

    # external_ref dipakai untuk menyambung ulasan, jadi harus unik di seluruh file
    dup = df["external_ref"].duplicated(keep="first")
    for ref in df.loc[dup, "external_ref"]:
        errors.append(f"produk {ref}: external_ref ganda, hanya baris pertama dipakai")
    df = df.loc[~dup]
    return df[list(PRODUCT_COLUMNS) + ["terjual_perkiraan"]].reset_index(drop=True)


def load_reviews(
    df: pd.DataFrame,
    products: pd.DataFrame,
    errors: list[str],
    store_names: list[str] | None = None,
) -> pd.DataFrame:
    _check_columns(df, REVIEW_REQUIRED, "market_reviews.csv")
    df = df.copy()
    for col in REVIEW_COLUMNS:
        if col not in df.columns:
            df[col] = None
    df["external_ref"] = df["external_ref"].astype(str).str.strip()
    df["rating"] = pd.to_numeric(df["rating"], errors="coerce")
    df["teks"] = df["teks"].fillna("").astype(str)
    df["ada_foto_pembeli"] = df["ada_foto_pembeli"].map(parse_bool)

    known = set(products["external_ref"])
    keep = []
    for i, row in df.iterrows():
        line = i + 2
        problems = []
        if row["external_ref"] not in known:
            problems.append("external_ref tidak ada di market_products")
        if pd.isna(row["rating"]) or not 1 <= row["rating"] <= 5:
            problems.append("rating harus 1-5")
        if not row["teks"].strip():
            problems.append("teks kosong")
        if problems:
            errors.append(f"ulasan baris {line} ({row['external_ref']}): " + "; ".join(problems))
        else:
            keep.append(i)
    df = df.loc[keep].copy()
    df["rating"] = df["rating"].astype(int)
    df["teks"] = df["teks"].map(lambda t: anonymize(t, store_names))
    df["text_hash"] = df["teks"].map(text_hash)
    df = df.merge(products[["external_ref", "kategori"]], on="external_ref", how="left")
    return df[list(REVIEW_COLUMNS) + ["kategori", "text_hash"]].reset_index(drop=True)


def import_csv(
    products_path: str | Path,
    reviews_path: str | Path,
    store_names: list[str] | None = None,
) -> ImportResult:
    errors: list[str] = []
    products = load_products(pd.read_csv(products_path, dtype=str), errors)
    reviews = load_reviews(pd.read_csv(reviews_path, dtype=str), products, errors, store_names)
    return ImportResult(products=products, reviews=reviews, errors=errors)
