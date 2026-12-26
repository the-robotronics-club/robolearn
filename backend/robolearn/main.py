from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from . import chores
from .api import auth, community, google, groups, learn, lessons, manage, suggestions, visits
from .catalog import CatalogError
from .config import settings
from .pages import with_preview


@asynccontextmanager
async def lifespan(_app: FastAPI):
    stop = chores.start() if settings.chores else None
    yield
    if stop:
        stop.set()


app = FastAPI(
    title=settings.site_name, docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json", lifespan=lifespan,
)

MAX_BODY = 1_000_000  # bytes; the longest path is about 30,000, and browsers make pictures smaller than this

api = APIRouter(prefix="/api")
for module in (auth, community, google, groups, learn, lessons, manage, suggestions, visits):
    api.include_router(module.router)


@api.get("/{path:path}", include_in_schema=False)
def unknown_endpoint(path: str):
    raise HTTPException(404, "No such endpoint")


app.include_router(api)
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.exception_handler(CatalogError)
def broken_content(request, exc: CatalogError):
    """A path file was edited into something unreadable: say which file and why."""
    return JSONResponse({"detail": f"A content file has a mistake in it. {exc}"}, status_code=500)


@app.middleware("http")
async def guard(request, call_next):
    """Refuses oversized requests, and adds the security headers."""
    size = request.headers.get("content-length", "0")
    if "transfer-encoding" in request.headers or not size.isdecimal() or int(size) > MAX_BODY:
        return JSONResponse({"detail": "That is too much to send at once"}, status_code=413)
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    # YouTube refuses to play embedded videos unless it is told which site they are on.
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str, request: Request):
    """Serve the built frontend; unknown paths get index.html so client-side routes work."""
    root = settings.frontend_dist.resolve()
    target = (root / path).resolve()
    if path and target.is_file() and target.is_relative_to(root):
        return FileResponse(target)
    index = root / "index.html"
    if not index.exists():
        raise HTTPException(404, "The frontend has not been built; run 'make build'")
    site = f"{request.url.scheme}://{request.url.netloc}"
    page = with_preview(index.read_text(encoding="utf-8"), path, site)
    return HTMLResponse(page, headers={"Cache-Control": "no-cache"})
