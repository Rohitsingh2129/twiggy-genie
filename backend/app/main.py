from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.config import MCP_ALLOWED_HOSTS
from app.errors import TwiggyError
from app.genie.graph import build_graph
from app.genie.memory import open_saver
from app.mcp_server import build_transport_security, mcp
from app.routes import auth, cart, chat, checkout, orders, profile, restaurants
from app.schemas import FIELD_ERRORS

mcp_app = mcp.streamable_http_app(
    streamable_http_path="/mcp",
    stateless_http=True,
    transport_security=build_transport_security(MCP_ALLOWED_HOSTS),
)


@asynccontextmanager
async def run_services(app: FastAPI) -> AsyncIterator[None]:
    with open_saver() as saver:
        app.state.genie = build_graph(saver)
        async with mcp.session_manager.run():
            yield


app = FastAPI(title="Twiggy Commerce API", lifespan=run_services)
app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(restaurants.router)
app.include_router(cart.router)
app.include_router(checkout.router)
app.include_router(orders.router)
app.include_router(chat.router)
app.add_route("/mcp", mcp_app)

UNREADABLE = {"code": "bad_request", "message": "That request couldn't be read."}
HTTP_ERRORS = {
    404: {"code": "not_found", "message": "That address doesn't exist."},
    405: {
        "code": "method_not_allowed",
        "message": "That address doesn't accept this kind of request.",
    },
}


@app.get("/health")
def check_health() -> dict:
    return {"ok": True}


@app.exception_handler(TwiggyError)
def handle_refusal(request: Request, exc: TwiggyError) -> JSONResponse:
    return JSONResponse({"code": exc.code, "message": exc.message}, exc.status)


@app.exception_handler(HTTPException)
def handle_http_error(request: Request, exc: HTTPException) -> JSONResponse:
    """Replaces the framework's own text."""
    return JSONResponse(HTTP_ERRORS.get(exc.status_code, UNREADABLE), exc.status_code, exc.headers)


@app.exception_handler(RequestValidationError)
def handle_invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Names the first wrong field in plain words, and never repeats what was sent."""
    where = exc.errors()[0]["loc"]
    field = where[1] if len(where) > 1 else None
    if field not in FIELD_ERRORS:
        return JSONResponse(UNREADABLE, 422)
    code, message = FIELD_ERRORS[field]
    return JSONResponse({"code": code, "message": message}, 422)


@app.exception_handler(Exception)
def handle_crash(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        {"code": "server_error", "message": "Something went wrong. Try again in a moment."}, 500
    )
