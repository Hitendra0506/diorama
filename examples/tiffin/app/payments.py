"""The only code that moves money."""
from .models import Order, Payment


def charge(db, cards, order: Order) -> Payment:
    payment = Payment(id=db.next_id(), order_id=order.id, amount_cents=order.total_cents, card_reference="")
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
