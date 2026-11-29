from __future__ import annotations

import json
from typing import Any

import anthropic

from factory.core.settings_schema import LlmSettings
from factory.llm.provider import LlmRefused, LlmResult, LlmTransientError, LlmUnavailable, sanitize_prompt

FALLBACK_BETA = "server-side-fallback-2026-07-01"


class AnthropicProvider:
    name = "anthropic"

    def __init__(self, api_key: str, settings: LlmSettings) -> None:
        self._client = anthropic.AsyncAnthropic(api_key=api_key, max_retries=3)
        self.model = settings.model
        self._settings = settings

    async def complete(
        self,
        *,
        system: str,
        prompt: str,
        json_schema: dict[str, Any] | None = None,
        max_tokens: int | None = None,
        tools: list[str] | None = None,
    ) -> LlmResult:
        output_config: dict[str, Any] = {"effort": self._settings.effort}
        if json_schema is not None:
            output_config["format"] = {"type": "json_schema", "schema": json_schema}
        kwargs: dict[str, Any] = dict(
            model=self.model,
            max_tokens=max_tokens or self._settings.max_output_tokens,
            system=sanitize_prompt(system),
            messages=[{"role": "user", "content": sanitize_prompt(prompt)}],
            thinking={"type": "adaptive"},
            output_config=output_config,
        )
        if tools and ("WebSearch" in tools or "WebFetch" in tools):
            kwargs["tools"] = [
                {"type": "web_search_20260209", "name": "web_search", "max_uses": 8},
                {"type": "web_fetch_20260209", "name": "web_fetch", "max_uses": 8},
            ]
        if self._settings.server_side_fallbacks:
            kwargs["betas"] = [FALLBACK_BETA]
            kwargs["fallbacks"] = "default"
        try:
            async with self._client.beta.messages.stream(**kwargs) as stream:
                message = await stream.get_final_message()
        except anthropic.AuthenticationError as exc:
            raise LlmUnavailable("Anthropic API key was rejected.") from exc
        except anthropic.PermissionDeniedError as exc:
            raise LlmUnavailable(f"Anthropic permission denied: {exc.message}") from exc
        except anthropic.BadRequestError:
            raise
        except (anthropic.RateLimitError, anthropic.InternalServerError, anthropic.APIConnectionError) as exc:
            raise LlmTransientError(str(exc)) from exc
        except anthropic.APIStatusError as exc:
            if exc.status_code >= 500:
                raise LlmTransientError(str(exc)) from exc
            raise

        if message.stop_reason == "refusal":
            category = getattr(message.stop_details, "category", None) if message.stop_details else None
            raise LlmRefused(f"Model declined the request (category={category}).")
        text = "".join(b.text for b in message.content if b.type == "text")
        data = None
        if json_schema is not None:
            if message.stop_reason == "max_tokens":
                raise LlmTransientError("Structured output truncated by max_tokens.")
            data = json.loads(text)
        usage = message.usage
        return LlmResult(
            text=text,
            data=data,
            model=message.model,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            cache_read_tokens=usage.cache_read_input_tokens or 0,
            stop_reason=message.stop_reason,
            request_id=getattr(message, "_request_id", None),
        )
