from fastapi import APIRouter

from app.schemas import ProfileBody, ProfileOut
from app.security import CurrentUser, Db

router = APIRouter()


@router.get("/api/profile", response_model=ProfileOut)
def get_profile(user: CurrentUser):
    return user


@router.put("/api/profile", response_model=ProfileOut)
def save_profile(body: ProfileBody, user: CurrentUser, db: Db):
    for field, value in body.model_dump().items():
        setattr(user, field, value)
    db.commit()
    return user
