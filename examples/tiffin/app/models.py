"""What Tiffin keeps track of."""
from dataclasses import dataclass


@dataclass
class Order:
    id: int
    customer_id: int
    restaurant_id: int
    total_cents: int
    voucher_cents: int
    status: str = "PLACED"


@dataclass
class OrderLine:
    order_id: int
    dish: str
    how_many: int
    price_cents: int


@dataclass
class Payment:
    id: int
    order_id: int
    amount_cents: int
    card_reference: str
    status: str = "STARTED"


@dataclass
class Ticket:
    order_id: int
    station: str
    ready_in_minutes: int
    status: str = "WAITING"


@dataclass
class Trip:
    order_id: int
    courier_id: int
    minutes_away: int
    status: str = "OFFERED"


@dataclass
class Restaurant:
    id: int
    name: str
    opens_at: str
    closes_at: str
    is_busy: bool


@dataclass
class Notice:
    order_id: int
    to: str
    text: str
