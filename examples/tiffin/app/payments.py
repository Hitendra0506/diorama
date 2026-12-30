"""The only code that moves money."""
from .models import Order, Payment


def left_to_pay(order: Order) -> int:
    return max(0, order.total_cents - order.voucher_cents)


def charge(db, cards, order: Order) -> Payment:
    payment = Payment(id=db.next_id(), order_id=order.id, amount_cents=left_to_pay(order), card_reference="")
    payment.status = "STARTED"
    db.save(payment)
    payment.card_reference = cards.charge(payment.amount_cents)
    return payment


def on_card_answer(db, payment: Payment, accepted: bool) -> None:
    if accepted:
        payment.status = "PAID"
    else:
        payment.status = "DECLINED"
    db.save(payment)


def refund(db, cards, payment: Payment) -> None:
    cards.refund(payment.card_reference)
    payment.status = "REFUNDED"
    db.save(payment)
