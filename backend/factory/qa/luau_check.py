"""Gate A: static checks for Luau sources.

Built-in (always available): a Luau lexer (comments, long brackets, interpolated strings) with
block/bracket matching that catches the structural syntax errors generated code typically has,
plus project rules (backdoors, deprecated APIs, client-side economy writes, modules without
return). If `luau-analyze` and/or `selene` are on PATH they run too and their errors count.
"""

from __future__ import annotations

import re
import shutil
import subprocess  # noqa: S404 - runs fixed, owner-installed analysis tools on generated files
from dataclasses import dataclass, field
from pathlib import Path

KEYWORD_OPEN = {"function", "if", "do", "repeat"}
_IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_NUMBER = re.compile(r"0[xX][0-9a-fA-F_]+|0[bB][01_]+|[0-9][0-9_]*\.?[0-9_]*(?:[eE][+-]?[0-9]+)?|\.[0-9]+")


@dataclass
class Finding:
    file: str
    line: int
    severity: str  # error | warning
    rule: str
    message: str


@dataclass
class Token:
    kind: str  # name | num | str | sym
    value: str
    line: int


def _long_bracket(src: str, i: int) -> int | None:
    """If src[i] starts a long bracket `[==[`, return its level, else None."""
    if src[i] != "[":
        return None
    j = i + 1
    while j < len(src) and src[j] == "=":
        j += 1
    return j - i - 1 if j < len(src) and src[j] == "[" else None


def tokenize(src: str) -> list[Token]:
    toks: list[Token] = []
    i, line, n = 0, 1, len(src)
    while i < n:
        c = src[i]
        if c == "\n":
            line += 1
            i += 1
        elif c in " \t\r":
            i += 1
        elif src.startswith("--", i):
            level = _long_bracket(src, i + 2) if i + 2 < n else None
            if level is not None:
                close = "]" + "=" * level + "]"
                end = src.find(close, i)
                if end < 0:
                    raise SyntaxError(f"line {line}: unterminated block comment")
                line += src.count("\n", i, end)
                i = end + len(close)
            else:
                while i < n and src[i] != "\n":
                    i += 1
        elif (level := _long_bracket(src, i)) is not None:
            close = "]" + "=" * level + "]"
            end = src.find(close, i)
            if end < 0:
                raise SyntaxError(f"line {line}: unterminated long string")
            toks.append(Token("str", "", line))
            line += src.count("\n", i, end)
            i = end + len(close)
        elif c in "\"'":
            start_line = line
            i += 1
            while i < n and src[i] != c:
                if src[i] == "\\":
                    i += 1
                    if i < n and src[i] == "z":
                        pass
                elif src[i] == "\n":
                    raise SyntaxError(f"line {start_line}: unterminated string")
                i += 1
            if i >= n:
                raise SyntaxError(f"line {start_line}: unterminated string")
            i += 1
            toks.append(Token("str", "", start_line))
        elif c == "`":
            start_line = line
            i += 1
            depth = 0
            while i < n and not (src[i] == "`" and depth == 0):
                if src[i] == "\\":
                    i += 1
                elif src[i] == "{":
                    depth += 1
                elif src[i] == "}":
                    depth -= 1
                elif src[i] == "\n":
                    line += 1
                i += 1
            if i >= n:
                raise SyntaxError(f"line {start_line}: unterminated interpolated string")
            i += 1
            toks.append(Token("str", "", start_line))
        elif c.isalpha() or c == "_":
            m = _IDENT.match(src, i)
            assert m
            toks.append(Token("name", m.group(0), line))
            i = m.end()
        elif c.isdigit() or (c == "." and i + 1 < n and src[i + 1].isdigit()):
            m = _NUMBER.match(src, i)
            assert m
            toks.append(Token("num", m.group(0), line))
            i = m.end()
        else:
            for sym in (
                "...",
                "..=",
                "//=",
                "==",
                "~=",
                "<=",
                ">=",
                "..",
                "::",
                "->",
                "+=",
                "-=",
                "*=",
                "/=",
                "%=",
                "^=",
                "//",
            ):
                if src.startswith(sym, i):
                    toks.append(Token("sym", sym, line))
                    i += len(sym)
                    break
            else:
                toks.append(Token("sym", c, line))
                i += 1
    return toks


_EXPR_NAMES = {"return", "and", "or", "not", "in", "until"}


def _is_expression_context(prev: Token | None) -> bool:
    if prev is None:
        return False
    if prev.kind == "sym":
        return prev.value not in (")", "]", "}", ";", "?", ">")  # `?`/`>` end type annotations
    return prev.kind == "name" and prev.value in _EXPR_NAMES


def check_structure(src: str, file: str) -> list[Finding]:
    try:
        toks = tokenize(src)
    except SyntaxError as exc:
        return [Finding(file, int(re.findall(r"\d+", str(exc))[0]), "error", "syntax", str(exc))]
    out: list[Finding] = []
    stack: list[Token] = []
    brackets: list[Token] = []
    pairs = {")": "(", "]": "[", "}": "{"}
    prev: Token | None = None
    for t in toks:
        if t.kind == "name" and not (prev and prev.kind == "sym" and prev.value in (".", ":")):
            if t.value == "if" and _is_expression_context(prev):
                pass  # Luau if-expression: `local x = if a then b else c` has no `end`
            elif t.value in KEYWORD_OPEN:
                # `do` that belongs to while/for is part of that statement, still one block.
                stack.append(t)
            elif t.value == "end":
                if not stack or stack[-1].value == "repeat":
                    out.append(Finding(file, t.line, "error", "syntax", "'end' without matching block"))
                else:
                    stack.pop()
            elif t.value == "until":
                if not stack or stack[-1].value != "repeat":
                    out.append(Finding(file, t.line, "error", "syntax", "'until' without matching 'repeat'"))
                else:
                    stack.pop()
        elif t.kind == "sym":
            if t.value in "([{":
                brackets.append(t)
            elif t.value in pairs:
                if not brackets or brackets[-1].value != pairs[t.value]:
                    out.append(Finding(file, t.line, "error", "syntax", f"unbalanced '{t.value}'"))
                else:
                    brackets.pop()
        prev = t
    for t in stack:
        out.append(Finding(file, t.line, "error", "syntax", f"'{t.value}' block is never closed"))
    for t in brackets:
        out.append(Finding(file, t.line, "error", "syntax", f"'{t.value}' is never closed"))
    return out[:20]


RULES: list[tuple[str, str, re.Pattern[str], str]] = [
    ("error", "backdoor", re.compile(r"\b(loadstring|getfenv|setfenv)\s*\("), "dynamic code execution is forbidden"),
    ("error", "backdoor", re.compile(r"\brequire\s*\(\s*\d+\s*\)"), "require() of an asset id (common backdoor)"),
    ("warning", "deprecated", re.compile(r"(?<![\w.:])(wait|spawn|delay)\s*\("), "use task.wait/task.spawn/task.delay"),
    ("error", "secrets", re.compile(r"(sk-ant-|_\|WARNING:-DO-NOT-SHARE)"), "credential material in source"),
]


def check_rules(src: str, file: str, *, is_client: bool, is_module: bool) -> list[Finding]:
    out = []
    for lineno, text in enumerate(src.splitlines(), 1):
        code = text.split("--", 1)[0]
        for sev, rule, pat, msg in RULES:
            if pat.search(code):
                out.append(Finding(file, lineno, sev, rule, msg))
        if is_client and re.search(r"leaderstats.*\.Value\s*=[^=]|\.Coins\s*=[^=]", code):
            out.append(Finding(file, lineno, "error", "client-authority", "client must not write economy values"))
    if is_module:
        toks = [t for t in tokenize(src) if t.kind == "name"] if src.strip() else []
        if not any(t.value == "return" for t in toks):
            out.append(Finding(file, 1, "error", "module-return", "ModuleScript never returns a value"))
    if "OnServerEvent" in src or "OnServerInvoke" in src:
        if not re.search(r"\b(typeof|type)\s*\(", src):
            out.append(Finding(file, 1, "error", "remote-validation", "remote handler without argument type checks"))
    return out


@dataclass
class GateAReport:
    passed: bool
    files: int
    findings: list[Finding] = field(default_factory=list)
    tools: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "passed": self.passed,
            "files": self.files,
            "errors": sum(1 for f in self.findings if f.severity == "error"),
            "warnings": sum(1 for f in self.findings if f.severity == "warning"),
            "tools": self.tools,
            "findings": [f.__dict__ for f in self.findings[:100]],
        }


def _external(tool: str, args: list[str], cwd: Path) -> tuple[str, list[Finding]]:
    exe = shutil.which(tool)
    if not exe:
        return "not installed", []
    proc = subprocess.run([exe, *args], cwd=cwd, capture_output=True, text=True, timeout=300)  # noqa: S603
    findings = []
    for line in (proc.stdout + proc.stderr).splitlines():
        m = re.match(r"(.+?)\((\d+),\d+\): (\w+): (.*)", line) or re.match(r"(.+?):(\d+):\d+: (\w+)\W+(.*)", line)
        if m:
            sev = "error" if "error" in m.group(3).lower() else "warning"
            findings.append(Finding(m.group(1), int(m.group(2)), sev, tool, m.group(4)[:300]))
    return ("ok" if proc.returncode == 0 else f"exit {proc.returncode}"), findings


def run_gate_a(src_root: Path) -> GateAReport:
    files = sorted(src_root.rglob("*.luau")) + sorted(src_root.rglob("*.lua"))
    findings: list[Finding] = []
    for f in files:
        rel = str(f.relative_to(src_root))
        src = f.read_text(encoding="utf-8")
        findings += check_structure(src, rel)
        is_module = not (f.name.endswith(".server.luau") or f.name.endswith(".client.luau"))
        findings += check_rules(
            src, rel, is_client="client" in f.parts or f.name.endswith(".client.luau"), is_module=is_module
        )
    tools = {}
    tools["luau-analyze"], ext = _external("luau-analyze", ["--formatter=gnu", "."], src_root)
    findings += ext
    tools["selene"], ext = _external("selene", ["--display-style=quiet", "."], src_root)
    findings += [f for f in ext if f.severity == "error"]
    passed = bool(files) and not any(f.severity == "error" for f in findings)
    return GateAReport(passed, len(files), findings, tools)
