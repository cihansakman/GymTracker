import pytest

from app.core.config import Settings


@pytest.mark.parametrize("scheme", ["postgres", "postgresql", "postgresql+psycopg"])
def test_any_postgres_address_uses_psycopg(scheme):
    settings = Settings(database_url=f"{scheme}://u:p@host/db?sslmode=require", jwt_secret="x")
    assert settings.database_url == "postgresql+psycopg://u:p@host/db?sslmode=require"
