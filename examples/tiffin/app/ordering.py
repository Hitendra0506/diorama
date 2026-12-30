"""Turns a basket into an order."""
from .models import Order, OrderLine


def price_basket(lines: list[OrderLine]) -> int:
    return sum(line.price_cents * line.how_many for line in lines)


def use_voucher(order: Order, voucher_cents: int) -> None:
    order.voucher_cents = voucher_cents


def place_order(db, charge, customer_id: int, restaurant_id: int, lines: list[OrderLine]) -> Order:
    order = Order(id=db.next_id(), customer_id=customer_id, restaurant_id=restaurant_id, total_cents=price_basket(lines), voucher_cents=0)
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
