from pathlib import Path

from fastapi import FastAPI
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class SPAStaticFiles(StaticFiles):
    """Serves the built React app. Unknown paths return index.html so client-side routes such as /orders still load after a refresh."""

    async def get_response(self, path: str, scope: Scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code != 404:
                raise
            return await super().get_response("index.html", scope)


def mount_web(app: FastAPI, directory: Path) -> bool:
    """Mount the React build at / if it exists. Call this after the API routers are included, so API routes take precedence."""
    if not (directory / "index.html").is_file():
        return False
    app.mount("/", SPAStaticFiles(directory=directory, html=True), name="web")
    return True