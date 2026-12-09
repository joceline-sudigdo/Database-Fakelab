from pathlib import Path

import pytest

from pipeline.importer import anonymize, import_csv, parse_int, parse_sold, text_hash

SAMPLE = Path(__file__).resolve().parent.parent / "data" / "sample"


@pytest.mark.parametrize(
    "raw, expected",
    [("Rp85.000", 85000), ("85000", 85000), ("1.200", 1200), (None, None), ("", None)],
)
def test_parse_int(raw, expected):
    assert parse_int(raw) == expected


@pytest.mark.parametrize(
    "raw, expected",
    [
        ("1rb+", (1000, True)),
        ("1,2rb", (1200, True)),
        ("10rb+ terjual", (10000, True)),
        ("850", (850, False)),
        ("100+", (100, True)),
        ("2jt", (2_000_000, True)),
    ],
)
def test_parse_sold(raw, expected):
    assert parse_sold(raw) == expected


def test_anonymize_removes_personal_data():
    text = "hub @budi99 di 0812-3456-7890 atau a.b@mail.com, toko Kaos Juara https://x.id/a"
    out = anonymize(text, store_names=["Kaos Juara"])
    for leaked in ("budi99", "0812", "a.b@mail.com", "Kaos Juara", "https://"):
        assert leaked not in out
    assert "[user]" in out and "[telp]" in out and "[email]" in out and "[toko]" in out


def test_text_hash_ignores_case_and_punctuation():
    assert text_hash("Bahannya ADEM!!") == text_hash("bahannya adem")
    assert text_hash("bahannya adem") != text_hash("bahannya panas")


def test_import_sample_files():
    result = import_csv(SAMPLE / "market_products.csv", SAMPLE / "market_reviews.csv")
    refs = set(result.products["external_ref"])
    assert "sim-hw-0001" not in refs  # kategori 'topi' tidak valid (harus 'headwear')
    assert len(result.products) == 5

    ts1 = result.products.set_index("external_ref").loc["sim-ts-0001"]
    assert ts1["terjual_total"] == 1000 and bool(ts1["terjual_perkiraan"]) is True
    assert result.products.set_index("external_ref").loc["sim-ts-0002", "harga"] == 45000

    assert not result.reviews["teks"].str.contains("081234567890").any()
    assert not result.reviews["teks"].str.contains("budi99").any()
    assert (result.reviews["rating"].between(1, 5)).all()
    assert any("kategori 'topi'" in e for e in result.errors)
    assert any("rating harus 1-5" in e for e in result.errors)


def test_missing_required_column(tmp_path):
    bad = tmp_path / "p.csv"
    bad.write_text("source,kategori,judul\nsimulasi,tshirt,x\n", encoding="utf-8")
    with pytest.raises(ValueError, match="external_ref"):
        import_csv(bad, SAMPLE / "market_reviews.csv")
