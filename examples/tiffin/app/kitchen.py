"""What the cook sees, and when the food is ready."""
from .models import Ticket


def open_ticket(db, order_id: int, station: str) -> Ticket:
    ticket = Ticket(order_id=order_id, station=station, ready_in_minutes=20)
    ticket.status = "WAITING"
    db.save(ticket)
    return ticket


def start_cooking(db, ticket: Ticket) -> None:
    ticket.status = "COOKING"
    db.save(ticket)


def food_ready(db, queue, ticket: Ticket) -> None:
    ticket.status = "READY"
    db.save(ticket)
    queue.send("food-ready", ticket.order_id)


def guess_minutes(waiting: int, is_busy: bool) -> int:
    return 12 + waiting * 3 + (10 if is_busy else 0)
