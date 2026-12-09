from datetime import date, timedelta

import pytest

from app import gemini
from app.config import settings
from app.gemini import DailyQuotaExceeded, RateLimiter


class FakeClock:
    def __init__(self):
        self.now = 0.0
        self.slept: list[float] = []
        self.day = date(2026, 12, 9)

    def clock(self):
        return self.now

    def sleep(self, s):
        self.slept.append(round(s, 2))
        self.now += s

    def today(self):
        return self.day


def make(rpm=15, rpd=500):
    fc = FakeClock()
    lim = RateLimiter(lambda m: rpm, lambda m: rpd, clock=fc.clock, sleep=fc.sleep, today=fc.today)
    return lim, fc


def test_interval_follows_rpm_with_margin():
    lim, _ = make(rpm=15)
    assert lim.interval("x") == pytest.approx(4.4)  # 60/15 * 1.1


def test_waits_between_calls_of_same_model():
    lim, fc = make(rpm=15)
    lim.acquire("lite")          # panggilan pertama: tidak menunggu
    fc.now += 1.0                # 1 detik kemudian
    lim.acquire("lite")          # harus menunggu sisa 3.4 detik
    assert fc.slept == [3.4]


def test_no_wait_when_enough_time_passed():
    lim, fc = make(rpm=15)
    lim.acquire("lite")
    fc.now += 10
    lim.acquire("lite")
    assert fc.slept == []


def test_models_are_limited_independently():
    lim, fc = make(rpm=5)
    lim.acquire("flash")
    lim.acquire("lite")          # model lain: tidak ikut menunggu
    assert fc.slept == []


def test_daily_quota_stops_and_resets_next_day():
    lim, fc = make(rpm=60, rpd=2)
    lim.acquire("flash")
    fc.now += 5
    lim.acquire("flash")
    fc.now += 5
    with pytest.raises(DailyQuotaExceeded):
        lim.acquire("flash")
    fc.day += timedelta(days=1)
    lim.acquire("flash")         # hari baru: boleh lagi
    assert lim.used_today("flash") == 1


def test_purpose_picks_model():
    assert gemini.model_for("pipeline") == settings.gemini_model_lite
    assert gemini.model_for("narasi") == settings.gemini_model


def test_rpm_for_matches_model():
    s = settings.__class__(gemini_model="flash", gemini_rpm=5, gemini_model_lite="lite", gemini_lite_rpm=15)
    assert s.rpm_for("lite") == 15
    assert s.rpm_for("flash") == 5


class _Err(Exception):
    def __init__(self, code):
        super().__init__(f"error {code}")
        self.code = code


@pytest.mark.parametrize("code, retry", [(429, True), (503, True), (500, True), (404, False), (400, False)])
def test_retryable_codes(code, retry):
    assert gemini._is_retryable(_Err(code)) is retry
