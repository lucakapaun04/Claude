"""`factory` command line: api | worker | scheduler | migrate | bootstrap-owner | gen-master-key | run-once."""

from __future__ import annotations

import argparse
import asyncio
import getpass
import sys


def _migrate() -> None:
    from pathlib import Path

    from alembic import command
    from alembic.config import Config

    candidates = [Path.cwd() / "alembic.ini", Path(__file__).resolve().parent.parent / "alembic.ini"]
    ini = next((p for p in candidates if p.is_file()), None)
    if ini is None:
        raise SystemExit("alembic.ini not found; run `factory migrate` from the backend directory.")
    command.upgrade(Config(str(ini)), "head")


async def _bootstrap_owner(email: str | None, password: str | None) -> None:
    from sqlalchemy import func, select

    from factory.agents.catalog import seed_permissions
    from factory.config import get_settings
    from factory.db.models import User, UserRole
    from factory.db.session import session_scope
    from factory.security.passwords import hash_password

    s = get_settings()
    email = email or s.bootstrap_owner_email
    password = password or (s.bootstrap_owner_password.get_secret_value() if s.bootstrap_owner_password else None)
    if not email:
        email = input("Owner e-mail: ").strip()
    if not password:
        password = getpass.getpass("Owner password (min 12 chars): ")
    async with session_scope() as session:
        await seed_permissions(session)
        if (await session.execute(select(func.count()).select_from(User))).scalar_one() > 0:
            print("An owner already exists; nothing to do.")
            return
        session.add(User(email=email.lower(), password_hash=hash_password(password), role=UserRole.OWNER))
    print(f"Owner {email} created.")


async def _run_once() -> None:
    from factory.scheduler import enqueue_tick
    from factory.worker import Worker

    await enqueue_tick()
    outcomes = await Worker(concurrency=1).drain()
    print(f"processed {len(outcomes)} task(s): {outcomes}")


def main(argv: list[str] | None = None) -> None:
    from factory.config import get_settings
    from factory.logging_setup import configure_logging

    p = argparse.ArgumentParser(prog="factory")
    sub = p.add_subparsers(dest="cmd", required=True)
    api = sub.add_parser("api")
    api.add_argument("--host", default="127.0.0.1")
    api.add_argument("--port", type=int, default=8000)
    sub.add_parser("worker")
    sub.add_parser("scheduler")
    sub.add_parser("migrate")
    sub.add_parser("run-once", help="enqueue one tick and drain the queue (diagnostics)")
    b = sub.add_parser("bootstrap-owner")
    b.add_argument("--email")
    b.add_argument("--password")
    sub.add_parser("gen-master-key")
    args = p.parse_args(argv)

    configure_logging(json_logs=get_settings().env == "production")
    if args.cmd == "api":
        import uvicorn

        uvicorn.run("factory.api.main:app", host=args.host, port=args.port, proxy_headers=True)
    elif args.cmd == "worker":
        from factory.worker import Worker

        asyncio.run(Worker().run())
    elif args.cmd == "scheduler":
        from factory.scheduler import run_scheduler

        asyncio.run(run_scheduler())
    elif args.cmd == "migrate":
        _migrate()
    elif args.cmd == "bootstrap-owner":
        asyncio.run(_bootstrap_owner(args.email, args.password))
    elif args.cmd == "gen-master-key":
        from factory.security.crypto import generate_master_key

        print(generate_master_key())
    elif args.cmd == "run-once":
        asyncio.run(_run_once())
    else:  # pragma: no cover
        p.print_help()
        sys.exit(2)


if __name__ == "__main__":
    main()
