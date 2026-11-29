"""LLM provider backed by the Claude Code CLI (`claude -p`).

This lets the factory run on the owner's normal Claude subscription quota (the CLI's own
login, or a token from `claude setup-token`), with no pay-as-you-go API credit.

Two modes:
* `complete()`: single structured completion with no tools (research uses WebSearch/WebFetch).
* `run_agent()`: a bounded, sandboxed coding session inside one game workspace (file tools
  only, `--restricted` confines them to that directory; no shell, no network fetch).
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import jsonschema

from factory.llm.provider import LlmRefused, LlmResult, LlmTransientError, LlmUnavailable, sanitize_prompt

# Never let an API key in the environment silently switch billing away from the subscription.
_STRIPPED_ENV = ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL")


@dataclass(frozen=True)
class CliRun:
    text: str
    data: Any
    is_error: bool
    cost_usd: float | None
    usage: dict[str, Any]
    session_id: str | None
    num_turns: int | None
    raw: dict[str, Any]


class ClaudeCli:
    def __init__(
        self,
        *,
        cli_path: str = "claude",
        model: str | None = None,
        oauth_token: str | None = None,
        timeout_seconds: float = 900,
    ) -> None:
        resolved = shutil.which(cli_path) or (cli_path if Path(cli_path).is_file() else None)
        if not resolved:
            raise LlmUnavailable(
                f"Claude Code CLI '{cli_path}' not found. Install it on the factory host and "
                "run `claude` once to log in."
            )
        self.cli = resolved
        self.model = model
        self.oauth_token = oauth_token
        self.timeout = timeout_seconds

    def _env(self) -> dict[str, str]:
        env = {k: v for k, v in os.environ.items() if k not in _STRIPPED_ENV}
        if self.oauth_token:
            env["CLAUDE_CODE_OAUTH_TOKEN"] = self.oauth_token
        return env

    async def run(
        self,
        prompt: str,
        *,
        system: str | None = None,
        tools: list[str] | None = None,
        json_schema: dict[str, Any] | None = None,
        cwd: Path | None = None,
        max_turns: int | None = None,
        permission_mode: str | None = None,
        restricted: bool = False,
    ) -> CliRun:
        args = [self.cli, "-p", "--output-format", "json", "--no-session-persistence"]
        args += ["--tools", ",".join(tools) if tools else ""]
        if self.model:
            args += ["--model", self.model]
        if system:
            args += ["--system-prompt", sanitize_prompt(system)]
        if json_schema is not None:
            args += ["--json-schema", json.dumps(json_schema)]
        if max_turns:
            args += ["--max-turns", str(max_turns)]
        if permission_mode:
            args += ["--permission-mode", permission_mode]
        if restricted:
            args += ["--restricted"]
        proc = await asyncio.create_subprocess_exec(
            *args,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=str(cwd) if cwd else None,
            env=self._env(),
        )
        try:
            out, err = await asyncio.wait_for(proc.communicate(sanitize_prompt(prompt).encode()), timeout=self.timeout)
        except TimeoutError as exc:
            proc.kill()
            raise LlmTransientError(f"Claude CLI timed out after {self.timeout:.0f}s") from exc
        stderr = err.decode(errors="replace")[-2000:]
        try:
            body = json.loads(out.decode(errors="replace").strip().splitlines()[-1])
        except (json.JSONDecodeError, IndexError) as exc:
            low = stderr.lower()
            if "login" in low or "auth" in low or "credential" in low:
                raise LlmUnavailable(f"Claude CLI is not logged in: {stderr[:300]}") from exc
            raise LlmTransientError(f"Claude CLI returned no JSON (exit {proc.returncode}): {stderr[:500]}") from exc
        text = body.get("result") or ""
        is_error = bool(body.get("is_error")) or body.get("subtype") not in (None, "success")
        if is_error:
            low = str(text).lower()
            if any(w in low for w in ("usage limit", "rate limit", "overloaded", "try again")):
                raise LlmTransientError(f"Claude quota/rate limit: {str(text)[:300]}")
            if "log in" in low or "authenticat" in low or "invalid api key" in low:
                raise LlmUnavailable(f"Claude CLI authentication failed: {str(text)[:300]}")
            if "declined" in low or "refus" in low:
                raise LlmRefused(str(text)[:300])
        data = body.get("structured_output")
        if json_schema is not None and data is None and text:
            try:
                data = json.loads(_strip_fence(text))
            except json.JSONDecodeError:
                data = None
        return CliRun(
            text=text,
            data=data,
            is_error=is_error,
            cost_usd=body.get("total_cost_usd"),
            usage=body.get("usage") or {},
            session_id=body.get("session_id"),
            num_turns=body.get("num_turns"),
            raw={k: v for k, v in body.items() if k not in ("result", "structured_output")},
        )


def _strip_fence(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else t
        t = t.rsplit("```", 1)[0]
    return t.strip()


class ClaudeCliProvider:
    name = "claude_cli"

    def __init__(self, cli: ClaudeCli, *, research_tools: list[str] | None = None) -> None:
        self.cli = cli
        self.model = cli.model or "default"
        self.research_tools = research_tools

    async def complete(
        self,
        *,
        system: str,
        prompt: str,
        json_schema: dict[str, Any] | None = None,
        max_tokens: int | None = None,
        tools: list[str] | None = None,
    ) -> LlmResult:
        run = await self.cli.run(
            prompt, system=system, tools=tools, json_schema=json_schema, max_turns=12 if tools else 2
        )
        if run.is_error:
            raise LlmTransientError(f"Claude CLI error: {run.text[:300]}")
        if json_schema is not None:
            if run.data is None:
                raise LlmTransientError("Claude CLI did not return JSON matching the schema.")
            try:
                jsonschema.validate(run.data, json_schema)
            except jsonschema.ValidationError as exc:
                raise LlmTransientError(f"Structured output failed validation: {exc.message}") from exc
        usage = run.usage
        return LlmResult(
            text=run.text,
            data=run.data if json_schema is not None else None,
            model=self.model,
            input_tokens=int(usage.get("input_tokens") or 0),
            output_tokens=int(usage.get("output_tokens") or 0),
            cache_read_tokens=int(usage.get("cache_read_input_tokens") or 0),
            stop_reason=run.raw.get("subtype"),
            request_id=run.session_id,
        )
