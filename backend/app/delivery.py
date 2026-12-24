from math import asin, ceil, cos, radians, sin, sqrt
from typing import Any

CITY_CENTRES = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}
SPEED_KMH = 25
EARTH_RADIUS_KM = 6371


def get_user_location(user: Any) -> tuple[float, float]:
    """The city centre for now. Every ETA in the user's own city starts here,
    so a better location only has to change this."""
    return CITY_CENTRES[user.city]


def calculate_distance_km(start: tuple[float, float], end: tuple[float, float]) -> float:
    """Straight-line (haversine) distance."""
    lat1, lng1, lat2, lng2 = map(radians, (*start, *end))
    a = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lng2 - lng1) / 2) ** 2
    return 2 * EARTH_RADIUS_KM * asin(sqrt(a))


def calculate_eta(user: Any, restaurant: Any, prep_minutes: int) -> int:
    """`restaurant` is anything with city, lat and lng.

    In another city, where the user can only browse, the trip starts at that city's centre.
    """
    start = (
        get_user_location(user) if restaurant.city == user.city else CITY_CENTRES[restaurant.city]
    )
    distance = calculate_distance_km(start, (restaurant.lat, restaurant.lng))
    return prep_minutes + ceil(distance / SPEED_KMH * 60)
