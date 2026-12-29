"""
One small class per courier, all with the same five methods, so the rest of
the app never knows which one it is talking to:

    configured()              is there an account in the settings?
    branches()                [Branch]
    book(parcel, sender)      Booked
    statuses(ids)             {id: "their words"}
    ask_pickup(sender)
    state_of(words)           a ShipmentState, or None for words we don't know
"""

from ..models import Courier
from .base import Booked, Branch, CourierRefused, CourierUnsure
from .ncm import NepalCanMove
from .pickndrop import PickAndDrop

COURIERS = {Courier.PICKNDROP: PickAndDrop(), Courier.NCM: NepalCanMove()}


def courier_for(code):
    return COURIERS[Courier(code)]


__all__ = ["COURIERS", "Booked", "Branch", "CourierRefused", "CourierUnsure", "courier_for"]
