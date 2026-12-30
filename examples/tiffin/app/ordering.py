"""Turns a basket into an order."""
from .models import Order, OrderLine


def price_basket(lines: list[OrderLine]) -> int:
    return sum(line.price_cents * line.how_many for line in lines)


def use_voucher(order: Order, voucher_cents: int) -> None:
    if voucher_cents < 0:
        raise ValueError("A voucher cannot add to the price")
    order.voucher_cents = min(voucher_cents, order.total_cents)


def place_order(db, charge, customer_id: int, restaurant_id: int, lines: list[OrderLine], voucher_cents: int = 0) -> Order:
    order = Order(id=db.next_id(), customer_id=customer_id, restaurant_id=restaurant_id, total_cents=price_basket(lines), voucher_cents=0)
    use_voucher(order, voucher_cents)
    order.status = "PLACED"
    db.save(order)
    charge(order)
    return order


def on_payment(db, queue, order: Order, paid: bool) -> None:
    if paid:
        order.status = "PAID"
        queue.send("cook-order", order.id)
    else:
        order.status = "CANCELLED"
    db.save(order)


def on_progress(db, order: Order, what: str) -> None:
    if what == "ready":
        order.status = "READY"
    elif what == "picked-up":
        order.status = "ON_THE_WAY"
    elif what == "handed-over":
        order.status = "DELIVERED"
    db.save(order)
