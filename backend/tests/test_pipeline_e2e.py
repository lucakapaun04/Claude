"""End-to-end autonomous pipeline with a fake Claude CLI and a fake Roblox Studio MCP server.

Everything else is real: PostgreSQL, the durable queue, the worker, the Luau project generation,
Gate A on the real template, the place-file build, Gate D style conformance, the ledger.
"""

from __future__ import annotations

import json
import shutil
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from sqlalchemy import select, update

from factory.core.settings_service import update_setting
from factory.db.models import (
    Approval,
    ApprovalStatus,
    BudgetPeriod,
    BudgetPeriodStatus,
    Campaign,
    DesignDocument,
    ExperienceSlot,
    Game,
    GameStatus,
    MetricPoint,
    ReferenceProject,
    Release,
    RobloxIntegration,
    Task,
    TaskStatus,
    TestRun,
)
from factory.queue import engine
from factory.roblox import gateway
from factory.style.guard import import_reference
from factory.worker import Worker

HERE = Path(__file__).parent
GROUP = 4242


def _fake_cli(tmp: Path) -> str:
    wrapper = tmp / "claude"
    wrapper.write_text(
        f"#!{sys.executable}\nimport runpy\nrunpy.run_path({str(HERE / 'fake_claude.py')!r}, run_name='__main__')\n"
    )
    wrapper.chmod(0o755)
    return str(wrapper)


async def _drain(sm, rounds: int = 3):
    for _ in range(rounds):
        out = await Worker(concurrency=1).drain(200)
        if not out:
            return
        async with sm() as s:  # let precondition waits retry immediately in tests
            await s.execute(update(Task).where(Task.status == TaskStatus.WAITING).values(run_after=datetime.now(UTC)))
            await s.commit()


async def test_full_autonomous_pipeline(sm, reference_dir, tmp_path):
    state_file = tmp_path / "studio.json"
    gateway.studio_command_override = [sys.executable, str(HERE / "fake_studio_mcp.py"), str(state_file)]
    try:
        shutil.copy(HERE / "fixtures" / "sample_reference.rbxlx", reference_dir / "ref.rbxlx")
        async with sm() as s:
            await update_setting(s, "llm", {"provider": "claude_cli", "cli_path": _fake_cli(tmp_path)}, actor="t")
            s.add(RobloxIntegration(group_id=GROUP, status="verified"))
            ref = ReferenceProject(name="Loot to Enchant", source_type="rbxlx", location="ref.rbxlx", is_active=True)
            s.add(ref)
            await s.flush()
            await import_reference(s, ref)
            start = datetime.now(UTC) - timedelta(hours=1)
            s.add(
                BudgetPeriod(
                    name="Weekly budget",
                    total_limit_minor=10_000,
                    max_daily_minor=2_000,
                    starts_at=start,
                    ends_at=start + timedelta(days=7),
                    status=BudgetPeriodStatus.ACTIVE,
                    created_by="owner",
                )
            )
            await engine.enqueue(s, kind="research.generate_concepts", agent="market_research", title="research")
            await s.commit()

        # research → design → build → gates A/D pass → Studio gates wait until the build is open in Studio
        await _drain(sm)
        async with sm() as s:
            game = (await s.execute(select(Game))).scalar_one()
            assert game.name == "Rune Smith Tycoon" and game.status == GameStatus.TESTING
            assert (await s.execute(select(DesignDocument))).scalar_one().version == 1
            gates = {t.gate: t.status for t in (await s.execute(select(TestRun))).scalars()}
            assert gates == {"A": "passed", "D": "passed"}
            gate_task = (await s.execute(select(Task).where(Task.kind == "qa.run_gates"))).scalar_one()
            assert gate_task.status == TaskStatus.WAITING and "Studio" in gate_task.waiting_reason
            assert (Path(game.repo_path) / "src/server/Custom.luau").exists()  # agentic customization kept

        # The owner's Studio now has the build open; harness results come back passing.
        state_file.write_text(
            json.dumps(
                {
                    "build_id": gate_task.payload["build_id"],
                    "harness_b": {"passed": True, "metrics": {"first_rebirth_s": 900}},
                    "harness_c": {"passed": True, "steps": []},
                    "identity": {"gameId": 0, "placeId": 0, "creatorType": "User", "creatorId": 1},
                }
            )
        )
        await _drain(sm)
        async with sm() as s:
            release = (await s.execute(select(Release))).scalar_one()
            assert release.status.value == "candidate"
            first = (await s.execute(select(Approval).where(Approval.kind == "first_publish"))).scalar_one()
            assert "Publish to Roblox As" in first.summary

        # Owner publishes once in Studio but to the WRONG owner: the factory refuses.
        async with sm() as s:
            a = await s.get(Approval, first.id)
            a.status = ApprovalStatus.APPROVED
            await engine.resume_after_approval(s, a.task_id)
            await s.commit()
        await _drain(sm, 1)
        async with sm() as s:
            pub = (await s.execute(select(Task).where(Task.kind == "publish.release"))).scalar_one()
            assert pub.status == TaskStatus.FAILED and "not the community" in pub.error
            assert (await s.execute(select(ExperienceSlot))).first() is None

        # Correct: published to the community. Retry → verified, slot registered, game live.
        state = json.loads(state_file.read_text())
        state["identity"] = {"gameId": 777, "placeId": 888, "creatorType": "Group", "creatorId": GROUP}
        days = [(date.today() - timedelta(days=d)).isoformat() + "T00:00:00Z" for d in range(1, 8)]
        state["analytics"] = {
            "DailyActiveUsers": {
                "done": True,
                "response": {"values": [{"dataPoints": [{"time": t, "value": 120} for t in days]}]},
            },
            "ForwardD1Retention": {
                "done": True,
                "response": {"values": [{"dataPoints": [{"time": t, "value": 0.05} for t in days]}]},
            },
        }
        state_file.write_text(json.dumps(state))
        async with sm() as s:
            await engine.retry(s, pub.id)
            await s.commit()
        await _drain(sm, 1)
        async with sm() as s:
            game = (await s.execute(select(Game))).scalar_one()
            slot = (await s.execute(select(ExperienceSlot))).scalar_one()
            assert game.status == GameStatus.LIVE and slot.universe_id == 777 and slot.ownership_ok

            # Live operations: analytics → low D1 detected (DAU ≥ 30) → design revision → rebuild
            await engine.enqueue(
                s, kind="analytics.collect", agent="analytics", title="a", payload={"game_id": str(game.id)}
            )
            await engine.enqueue(s, kind="ads.plan", agent="advertiser", title="ads", payload={"game_id": str(game.id)})
            await s.commit()
        await _drain(sm, 1)
        async with sm() as s:
            assert (await s.execute(select(MetricPoint))).scalars().all()
            revise = (await s.execute(select(Task).where(Task.kind == "design.revise"))).scalar_one()
            assert revise.status == TaskStatus.SUCCEEDED and revise.payload["issue"]["issue"] == "low_d1_retention"
            assert (
                await s.execute(select(DesignDocument).order_by(DesignDocument.version.desc()))
            ).scalars().first().version == 2
            builds = (await s.execute(select(Task).where(Task.kind == "dev.build_game"))).scalars().all()
            assert len(builds) == 2
            campaign = (await s.execute(select(Campaign))).scalar_one()
            assert campaign.mode == "simulation" and campaign.daily_budget_minor == 1_000
    finally:
        gateway.studio_command_override = None
