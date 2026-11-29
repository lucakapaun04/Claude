from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.settings_schema import LlmSettings
from factory.core.settings_service import get_setting
from factory.llm.claude_cli import ClaudeCli, ClaudeCliProvider
from factory.llm.provider import LlmProvider, LlmUnavailable
from factory.security.secrets_store import SecretNotFound, get_secret_value


async def get_provider(session: AsyncSession) -> LlmProvider:
    settings = await get_setting(session, LlmSettings)
    if settings.provider == "none":
        raise LlmUnavailable("LLM provider disabled in settings.")
    if settings.provider == "claude_cli":
        return ClaudeCliProvider(await get_cli(session))
    if not settings.api_key_secret:
        raise LlmUnavailable("No API key secret configured for the LLM provider.")
    try:
        key = await get_secret_value(session, settings.api_key_secret)
    except SecretNotFound as exc:
        raise LlmUnavailable(f"Secret '{settings.api_key_secret}' not stored yet (Settings → AI provider).") from exc
    if settings.provider == "anthropic":
        from factory.llm.anthropic_provider import AnthropicProvider

        return AnthropicProvider(key, settings)
    raise LlmUnavailable(f"Unknown provider {settings.provider}")


async def get_cli(session: AsyncSession) -> ClaudeCli:
    """Claude Code CLI for agentic sessions (and the claude_cli provider)."""
    settings = await get_setting(session, LlmSettings)
    token = None
    if settings.cli_token_secret:
        try:
            token = await get_secret_value(session, settings.cli_token_secret)
        except SecretNotFound:
            token = None  # fall back to the CLI's own login on the host
    return ClaudeCli(cli_path=settings.cli_path, model=settings.model, oauth_token=token)
