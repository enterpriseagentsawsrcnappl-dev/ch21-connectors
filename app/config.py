"""Runtime settings, read from environment variables (12-factor)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CONNECTORS_", extra="ignore")

    database_url: str | None = None           # None: in-memory store (tests, local demo)
    # Hostnames approved by security reviewers. Deny by default: an empty list allows nothing.
    approved_destinations: str = ""
    # Demo compose only: lets the API call its own container network. Off in every other setting.
    allow_private_egress: bool = False
    secrets_provider: str = "env"             # "env" (local) or "aws" (Secrets Manager)
    aws_region: str = "us-east-1"
    request_timeout_seconds: float = 5.0
    max_retries: int = 2                      # retries for network errors and HTTP 5xx only
    retry_backoff_seconds: float = 0.2
    page_limit: int = 50
    max_pages_per_run: int = 100

    @property
    def approved_hosts(self) -> frozenset[str]:
        return frozenset(h.strip().lower() for h in self.approved_destinations.split(",") if h.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
