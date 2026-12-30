"""Finds a courier, and follows them to the door."""
from .models import Trip


def rank_couriers(couriers, maps, restaurant) -> list:
    return sorted(couriers, key=lambda c: maps.minutes(c.place, restaurant.place))


def offer_trip(db, push, order_id: int, courier) -> Trip:
    trip = Trip(order_id=order_id, courier_id=courier.id, minutes_away=courier.minutes)
    trip.status = "OFFERED"
    db.save(trip)
    push.send(courier.phone, "A new trip")
    return trip


def answer_trip(db, trip: Trip, yes: bool) -> None:
    if yes:
        trip.status = "ACCEPTED"
    else:
        trip.status = "DROPPED"
    db.save(trip)


def picked_up(db, trip: Trip) -> None:
    trip.status = "PICKED_UP"
    db.save(trip)


def handed_over(db, trip: Trip) -> None:
    trip.status = "DONE"
    db.save(trip)


def drop_silent_offers(db, trips: list[Trip]) -> None:
    for trip in trips:
        if trip.status == "OFFERED":
            trip.status = "DROPPED"
            db.save(trip)
