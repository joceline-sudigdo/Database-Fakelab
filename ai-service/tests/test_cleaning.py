from pathlib import Path

import pandas as pd

from pipeline.cleaning import (
    assign_price_class,
    clean_reviews,
    completeness_report,
    is_operational_only,
)
from pipeline.importer import import_csv, text_hash

SAMPLE = Path(__file__).resolve().parent.parent / "data" / "sample"


def test_operational_only():
    assert is_operational_only("mantap, pengiriman cepat, seller ramah")
    assert is_operational_only("Sesuai pesanan, terima kasih kak")
    assert not is_operational_only("bahannya adem, sablonnya ga retak")
    assert not is_operational_only("ukurannya lebih kecil dari size chart")


def _reviews(rows):
    df = pd.DataFrame(rows, columns=["external_ref", "teks"])
    df["text_hash"] = df["teks"].map(text_hash)
    df["rating"] = 5
    return df


def test_duplicates_same_product_and_cross_product():
    df = _reviews([
        ("p1", "kualitas oke banget bahannya tebal"),
        ("p1", "Kualitas oke banget, bahannya tebal!"),  # duplikat produk yang sama
        ("p2", "kualitas oke banget bahannya tebal"),
        ("p3", "kualitas oke banget bahannya tebal"),
        ("p3", "jahitannya lepas di bagian ketiak"),
    ])
    cleaned, stats = clean_reviews(df)
    assert stats["duplikat_dalam_produk_dibuang"] == 1
    assert len(cleaned) == 4
    suspect = cleaned.set_index("teks")["is_duplicate_suspect"]
    assert suspect["kualitas oke banget bahannya tebal"].all()  # muncul di 3 produk
    assert not suspect["jahitannya lepas di bagian ketiak"]


def test_meaningful_flag_is_false_or_none():
    cleaned, _ = clean_reviews(_reviews([("p1", "mantap seller ok"), ("p1", "sablonnya pecah setelah dicuci")]))
    flags = cleaned.set_index("teks")["is_meaningful"]
    assert flags["mantap seller ok"] is False
    assert flags["sablonnya pecah setelah dicuci"] is None  # diputuskan oleh ABSA


def test_price_class_per_category():
    products = pd.DataFrame({
        "external_ref": [f"t{i}" for i in range(6)] + [f"b{i}" for i in range(3)],
        "kategori": ["tshirt"] * 6 + ["tumbler"] * 3,
        "harga": [40000, 50000, 60000, 90000, 120000, 150000, 50000, 90000, 200000],
    })
    out, bounds = assign_price_class(products)
    cls = out.set_index("external_ref")["kelas_harga"]
    assert cls["t0"] == "ekonomis" and cls["t5"] == "premium"
    assert cls["b0"] == "ekonomis" and cls["b2"] == "premium"
    assert set(bounds) == {"tshirt", "tumbler"}
    assert bounds["tshirt"]["p33"] < bounds["tshirt"]["p66"]


def test_completeness_report_sample():
    result = import_csv(SAMPLE / "market_products.csv", SAMPLE / "market_reviews.csv")
    products, _ = assign_price_class(result.products)
    reviews, _ = clean_reviews(result.reviews)
    report = completeness_report(products, reviews).set_index("kategori")
    assert len(report) == 9
    assert report.loc["tshirt", "produk"] == 3
    assert report.loc["tshirt", "status"] == "kurang"
    assert report.loc["polo", "status"] == "belum ada data"
