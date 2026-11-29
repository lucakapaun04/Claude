from __future__ import annotations

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.settings_schema import RobloxSettings
from factory.core.settings_service import get_setting
from factory.db.models import RobloxIntegration, Secret
from factory.roblox.opencloud import OpenCloudClient
from factory.security import crypto
from factory.security.redaction import register_secret_value

# Tests inject a mock transport here; production uses real HTTPS.
transport_override: httpx.AsyncBaseTransport | None = None


class RobloxNotConfigured(RuntimeError):
    pass


async def get_integration(session: AsyncSession) -> RobloxIntegration:
    integ = (await session.execute(select(RobloxIntegration).limit(1))).scalar_one_or_none()
    if integ is None:
        raise RobloxNotConfigured("Roblox community is not configured (Settings → Roblox).")
    return integ


async def get_client(session: AsyncSession) -> tuple[OpenCloudClient, RobloxIntegration]:
    integ = await get_integration(session)
    if integ.api_key_secret_id is None:
        raise RobloxNotConfigured("No Open Cloud API key stored (Settings → Roblox).")
    secret = await session.get(Secret, integ.api_key_secret_id)
    if secret is None:
        raise RobloxNotConfigured("Stored API key reference is dangling.")
    key = crypto.decrypt(secret.ciphertext)
    register_secret_value(key)
    settings = await get_setting(session, RobloxSettings)
    return OpenCloudClient(key, base_url=settings.open_cloud_base_url, transport=transport_override), integ
