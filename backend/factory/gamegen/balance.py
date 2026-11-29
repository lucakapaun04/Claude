"""Python mirror of the template's Economy rules, used to pre-check game balance without
Studio (the authoritative check is the Luau harness in Gates B/C). Keep in sync with
templates/loot_upgrade/src/shared/Economy.luau."""

from __future__ import annotations

import random
from typing import Any


class Sim:
    def __init__(self, config: dict[str, Any], seed: int = 1337) -> None:
        self.c = config
        self.rng = random.Random(seed)
        self.items: list[dict[str, Any]] = []
        self.coins = float(config["StartingCoins"])
        self.rem = 0.0
        self.rebirths = 0
        self.zone = 1
        self.pity = 0
        self.upgrades: dict[str, int] = {}
        self.uid = 1
        self.rindex = {r["Id"]: i + 1 for i, r in enumerate(config["Rarities"])}
        self.rar = {r["Id"]: r for r in config["Rarities"]}
        self.idefs = {i["Id"]: i for i in config["Items"]}
        self.udefs = {u["Id"]: u for u in config["Upgrades"]}

    def effect(self, uid: str) -> float:
        d = self.udefs.get(uid)
        return self.upgrades.get(uid, 0) * d["EffectPerLevel"] if d else 0.0

    def power(self, it: dict[str, Any]) -> float:
        d = self.idefs[it["id"]]
        return d["Power"] * self.rar[d["Rarity"]]["Multiplier"] * (1 + it["level"] * self.c["Enchant"]["PowerPerLevel"])

    def income(self) -> float:
        total = self.c["BaseIncome"] + sum(self.power(i) for i in self.items if i["eq"])
        return total * (1 + self.effect("power")) * (1 + self.rebirths * self.c["Rebirth"]["MultiplierPerRebirth"])

    def equip(self) -> None:
        for n, it in enumerate(sorted(self.items, key=self.power, reverse=True)):
            it["eq"] = n < self.c["Inventory"]["EquipSlots"]

    def chest_cost(self, ch: dict[str, Any]) -> int:
        return int(ch["Cost"] * (1 - min(self.effect("discount"), 0.5)))

    def open(self, ch: dict[str, Any]) -> bool:
        cost = self.chest_cost(ch)
        if ch["Zone"] > self.zone or self.coins < cost or len(self.items) >= self.c["Inventory"]["MaxItems"]:
            return False
        self.coins -= cost
        luck = self.effect("luck")
        pity = self.c["Pity"]
        min_i = pity["MinRarityIndex"] if self.pity >= pity["Threshold"] else 1
        weights = [r["Weight"] * (1 + luck * i) if i + 1 >= min_i else 0 for i, r in enumerate(self.c["Rarities"])]
        roll = self.rng.random() * sum(weights)
        idx = len(weights)
        for i, w in enumerate(weights):
            roll -= w
            if roll <= 0:
                idx = i + 1
                break
        cands: list[str] = []
        while not cands and idx >= 1:
            cands = [i for i in ch["Pool"] if self.rindex[self.idefs[i]["Rarity"]] == idx]
            idx -= 1
        if not cands:
            self.coins += cost
            return False
        item_id = self.rng.choice(cands)
        self.items.append({"uid": self.uid, "id": item_id, "level": 0, "eq": False})
        self.uid += 1
        self.pity = 0 if self.rindex[self.idefs[item_id]["Rarity"]] >= pity["MinRarityIndex"] else self.pity + 1
        self.equip()
        return True

    def upgrade_cost(self, uid: str) -> int | None:
        d = self.udefs[uid]
        lvl = self.upgrades.get(uid, 0)
        return None if lvl >= d["MaxLevel"] else int(d["BaseCost"] * d["CostGrowth"] ** lvl)

    def enchant_cost(self, it: dict[str, Any]) -> int | None:
        e = self.c["Enchant"]
        if it["level"] >= e["MaxLevel"]:
            return None
        return int(e["BaseCost"] * e["CostGrowth"] ** it["level"] * self.rindex[self.idefs[it["id"]]["Rarity"]])

    def rebirth_cost(self) -> int:
        r = self.c["Rebirth"]
        return int(r["BaseCost"] * r["CostGrowth"] ** self.rebirths)


def simulate(config: dict[str, Any], max_seconds: int = 4 * 3600) -> dict[str, Any]:
    """Same greedy player as FactoryHarness.simulate()."""
    s = Sim(config)
    t = 0
    first_chest = first_upgrade = zone2 = rebirth = None
    while t < max_seconds and rebirth is None:
        gained = s.income() * 5 + s.rem
        s.coins += int(gained)
        s.rem = gained - int(gained)
        t += 5
        for ch in reversed(config["Chests"]):
            if ch["Zone"] <= s.zone and s.coins >= s.chest_cost(ch):
                if len(s.items) >= config["Inventory"]["MaxItems"]:
                    spare = [i for i in s.items if not i["eq"]]
                    if spare:
                        worst = min(spare, key=s.power)
                        s.items.remove(worst)
                        s.coins += max(1, int(s.power(worst) * config["SellMultiplier"]))
                if s.open(ch):
                    first_chest = first_chest or t
                break
        for u in config["Upgrades"]:
            cost = s.upgrade_cost(u["Id"])
            if cost is not None and s.coins >= cost:
                s.coins -= cost
                s.upgrades[u["Id"]] = s.upgrades.get(u["Id"], 0) + 1
                first_upgrade = first_upgrade or t
        eq = [i for i in s.items if i["eq"]]
        if eq:
            best = max(eq, key=s.power)
            cost = s.enchant_cost(best)
            if cost is not None and s.coins >= cost:
                s.coins -= cost
                best["level"] += 1
                s.equip()
        if s.zone < len(config["Zones"]) and s.coins >= config["Zones"][s.zone]["UnlockCost"]:
            s.coins -= config["Zones"][s.zone]["UnlockCost"]
            s.zone += 1
            zone2 = zone2 or t
        if s.coins >= s.rebirth_cost() and s.zone >= len(config["Zones"]):
            s.rebirths += 1
            rebirth = t
    checks = {
        "first_chest_within_60s": first_chest is not None and first_chest <= 60,
        "first_upgrade_within_10min": first_upgrade is not None and first_upgrade <= 600,
        "second_zone_reachable": zone2 is not None or len(config["Zones"]) == 1,
        "rebirth_within_4h": rebirth is not None,
        "rebirth_not_trivial": rebirth is None or rebirth >= 600,
    }
    return {
        "passed": all(checks.values()),
        "checks": checks,
        "metrics": {
            "first_chest_s": first_chest,
            "first_upgrade_s": first_upgrade,
            "second_zone_s": zone2,
            "first_rebirth_s": rebirth,
            "items": len(s.items),
        },
    }
