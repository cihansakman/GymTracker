from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded

from app.api import admin, auth, exercises, measurements, routines, sessions, stats
from app.api.deps import limiter

app = FastAPI(title="GymTracker", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def too_many_requests(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        {"detail": "Too many attempts, try again in a minute"},
        status_code=429,
        headers={"Retry-After": "60"},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    """FastAPI's list form without `input`, which would echo passwords back."""
    detail = [{key: error[key] for key in ("type", "loc", "msg")} for error in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


api = APIRouter(prefix="/api")


@api.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


for module in (auth, admin, exercises, routines, sessions, measurements, stats):
    api.include_router(module.router)
app.include_router(api)
