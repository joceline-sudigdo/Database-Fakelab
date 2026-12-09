"""CLI pipeline.

Contoh:
    python -m pipeline import --products data/raw/market_products.csv \
        --reviews data/raw/market_reviews.csv --out data/clean

Hasil di --out:
    market_products.csv, market_reviews.csv  (sudah anonim + bersih)
    kelengkapan.csv                          (status data per kategori)
    batas_harga.json, errors.txt
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from pipeline.cleaning import assign_price_class, clean_reviews, completeness_report
from pipeline.importer import import_csv


def cmd_import(args: argparse.Namespace) -> int:
    stores = [s for s in (args.store_names or "").split(",") if s.strip()]
    result = import_csv(args.products, args.reviews, store_names=stores)
    products, bounds = assign_price_class(result.products)
    reviews, stats = clean_reviews(result.reviews)
    report = completeness_report(products, reviews)

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    products.to_csv(out / "market_products.csv", index=False)
    reviews.to_csv(out / "market_reviews.csv", index=False)
    report.to_csv(out / "kelengkapan.csv", index=False)
    (out / "batas_harga.json").write_text(json.dumps(bounds, indent=2), encoding="utf-8")
    (out / "errors.txt").write_text("\n".join(result.errors), encoding="utf-8")

    print(f"Produk valid : {len(products)}")
    for k, v in stats.items():
        print(f"{k:32}: {v}")
    print(f"Baris ditolak: {len(result.errors)} (lihat {out / 'errors.txt'})")
    print()
    print(report.to_string(index=False))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m pipeline")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("import", help="Impor + bersihkan CSV produk dan ulasan")
    p.add_argument("--products", required=True)
    p.add_argument("--reviews", required=True)
    p.add_argument("--out", default="data/clean")
    p.add_argument("--store-names", help="Nama toko yang disamarkan, pisahkan dengan koma")
    p.set_defaults(func=cmd_import)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
