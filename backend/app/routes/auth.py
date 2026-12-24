from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.errors import TwiggyError
from app.models import User
from app.schemas import EvalBody, LoginBody, SignedIn, SignupBody
from app.security import Db, create_token, hash_password, verify_password

router = APIRouter()


@router.post("/api/auth/signup", response_model=SignedIn)
def sign_up(body: SignupBody, db: Db) -> dict:
    user = User(
        name=body.name,
        email=body.email,
        password_hash=hash_password(body.password),
        city="Bengaluru",
        diet=None,  # the user has to choose it in the profile form
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise TwiggyError(
            409, "email_taken", "That email already has an account. Log in instead."
        ) from None
    return {"token": create_token(user.id), "user": user}


@router.post("/api/auth/login", response_model=SignedIn)
def log_in(body: LoginBody, db: Db) -> dict:
    user = db.scalar(select(User).where(User.email == body.email))
    if not verify_password(user.password_hash if user else None, body.password):
        raise TwiggyError(401, "bad_login", "That email and password don't match.")
    return {"token": create_token(user.id), "user": user}


@router.post("/api/auth/logout")
def log_out() -> dict:
    """The web app deletes its cookie. The server keeps no sessions to end."""
    return {"ok": True}


@router.post("/api/eval/token")
def create_eval_token(body: EvalBody, db: Db) -> dict:
    user = User(
        name="Eval user",
        city=body.city,
        diet=body.diet,
        allergens=body.allergens,
        default_budget=body.budget,
    )
    db.add(user)
    db.commit()
    return {"token": create_token(user.id)}
