from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.routes import auth, profile
from app.schemas import FIELD_ERRORS

app = FastAPI(title="Genie")
app.include_router(auth.router)
app.include_router(profile.router)

UNREADABLE = {"code": "bad_request", "message": "That request couldn't be read."}
HTTP_ERRORS = {
    404: {"code": "not_found", "message": "That address doesn't exist."},
    405: {"code": "method_not_allowed", "message": "That address doesn't accept this kind of request."},
}


@app.get("/health")
def health():
    return {"ok": True}


@app.exception_handler(HTTPException)
def http_error(request: Request, exc: HTTPException):
    # Our own errors carry a dict. Any other text comes from the framework, so it is replaced.
    body = exc.detail if isinstance(exc.detail, dict) else HTTP_ERRORS.get(exc.status_code, UNREADABLE)
    return JSONResponse(body, exc.status_code, exc.headers)


@app.exception_handler(RequestValidationError)
def validation_error(request: Request, exc: RequestValidationError):
    """Names the first wrong field in plain words, and never repeats what was sent."""
    where = exc.errors()[0]["loc"]
    field = where[1] if len(where) > 1 else None
    if field not in FIELD_ERRORS:
        return JSONResponse(UNREADABLE, 422)
    code, message = FIELD_ERRORS[field]
    return JSONResponse({"code": code, "message": message}, 422)


@app.exception_handler(Exception)
def server_error(request: Request, exc: Exception):
    return JSONResponse({"code": "server_error", "message": "Something went wrong. Try again in a moment."}, 500)
