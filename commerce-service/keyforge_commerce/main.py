import uvicorn

from keyforge_commerce.config import get_settings, run_async


async def start_uvicorn():
    settings = get_settings()
    server = uvicorn.Server(
        config=uvicorn.Config(
            app="keyforge_commerce.app:app",
            host=settings.api_host,
            port=settings.api_port,
            loop="none",
        )
    )
    await server.serve()


if __name__ == "__main__":
    run_async(start_uvicorn())
