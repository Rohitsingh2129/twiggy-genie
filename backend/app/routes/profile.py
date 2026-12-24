from fastapi import APIRouter

from app import cart
from app.models import User
from app.schemas import ProfileBody, ProfileOut
from app.security import CurrentUser, Db

router = APIRouter()


@router.get("/api/profile", response_model=ProfileOut)
def read_profile(user: CurrentUser) -> User:
    return user


@router.put("/api/profile", response_model=ProfileOut)
def save_profile(body: ProfileBody, user: CurrentUser, db: Db) -> User:
    cart.save_profile(db, user, body.model_dump())
    return user
