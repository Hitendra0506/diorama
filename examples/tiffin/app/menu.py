"""Which restaurants are open, and what they cook."""
from .models import Restaurant


def open_now(restaurants: list[Restaurant], clock: str) -> list[Restaurant]:
    return [r for r in restaurants if r.opens_at <= clock < r.closes_at]


def mark_busy(db, restaurant: Restaurant, busy: bool) -> None:
    restaurant.is_busy = busy
    db.save(restaurant)
