"""Tells people what is happening to their food."""
from .models import Notice

WORDS = {"paid": "We have your order", "ready": "Your food is ready", "on-the-way": "Your food is on its way", "declined": "Your card was declined"}


def tell(db, texts, order_id: int, phone: str, what: str) -> Notice:
    notice = Notice(order_id=order_id, to=phone, text=WORDS[what])
    db.save(notice)
    texts.send(phone, notice.text)
    return notice
