--!strict
-- FACTORY_HARNESS: deterministic self-test used by the factory's quality gates.
--   Harness.simulate()  Gate B: config integrity + a simulated play session on pure rules
--   Harness.live()      Gate C: drives the real server pipeline as the play-test player
-- Both return plain tables (JSON-encoded by the caller).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local Players = game:GetService("Players")

local Harness = {}

local function shared(name: string): any
	return require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild(name) :: ModuleScript)
end

function Harness.simulate(): any
	local Config = shared("Config")
	local Economy = shared("Economy")
	local checks = {}
	local function check(name: string, ok: boolean, detail: any?)
		table.insert(checks, { name = name, ok = ok, detail = detail })
	end
	local errors = Economy.validateConfig(Config)
	check("config_integrity", #errors == 0, errors)

	local rng = Random.new(1337)
	local data = Economy.newData(Config)
	local seconds = 0
	local firstChestAt, firstUpgradeAt, zone2At, rebirthAt = nil, nil, nil, nil
	-- Greedy "reasonable player": open the best affordable chest, sell weak items when full,
	-- buy upgrades, enchant the best item, unlock zones, rebirth when affordable.
	while seconds < 4 * 3600 and not rebirthAt do
		Economy.tick(Config, data, 5, 1, 1)
		seconds += 5
		for i = #Config.Chests, 1, -1 do
			local chest = Config.Chests[i]
			if chest.Zone <= data.zone and data.coins >= Economy.chestCost(Config, data, chest) then
				if #data.items >= Config.Inventory.MaxItems then
					local worst, worstPower = nil, math.huge
					for _, item in data.items do
						local p = Economy.itemPower(Config, item)
						if not item.equipped and p < worstPower then
							worst, worstPower = item, p
						end
					end
					if worst then
						Economy.sellItem(Config, data, worst.uid)
					end
				end
				if Economy.openChest(Config, data, chest.Id, rng) then
					firstChestAt = firstChestAt or seconds
				end
				break
			end
		end
		for _, u in Config.Upgrades do
			if Economy.buyUpgrade(Config, data, u.Id) then
				firstUpgradeAt = firstUpgradeAt or seconds
			end
		end
		local best = nil
		for _, item in data.items do
			if item.equipped and (not best or Economy.itemPower(Config, item) > Economy.itemPower(Config, best)) then
				best = item
			end
		end
		if best then
			Economy.enchantItem(Config, data, best.uid)
		end
		if Economy.unlockNextZone(Config, data) then
			zone2At = zone2At or seconds
		end
		if data.coins >= Economy.rebirthCost(Config, data) and data.zone >= #Config.Zones then
			Economy.rebirth(Config, data)
			rebirthAt = seconds
		end
	end
	check("first_chest_within_60s", firstChestAt ~= nil and firstChestAt <= 60, firstChestAt)
	check("first_upgrade_within_10min", firstUpgradeAt ~= nil and firstUpgradeAt <= 600, firstUpgradeAt)
	check("second_zone_reachable", zone2At ~= nil or #Config.Zones == 1, zone2At)
	check("rebirth_within_4h", rebirthAt ~= nil, rebirthAt)
	check("rebirth_not_trivial", rebirthAt == nil or rebirthAt >= 600, rebirthAt)
	local passed = true
	for _, c in checks do
		passed = passed and c.ok
	end
	return {
		passed = passed,
		checks = checks,
		metrics = {
			first_chest_s = firstChestAt,
			first_upgrade_s = firstUpgradeAt,
			second_zone_s = zone2At,
			first_rebirth_s = rebirthAt,
			chests_opened = data.stats.opened,
			items = #data.items,
		},
	}
end

function Harness.live(): any
	local factoryFolder = ServerStorage:FindFirstChild("Factory")
	local probe = factoryFolder and factoryFolder:FindFirstChild("ActionProbe")
	local player = Players:GetPlayers()[1]
	if not probe or not player then
		return { passed = false, error = "play-test not running (no player or server not started)" }
	end
	local Config = shared("Config")
	local steps = {}
	local function step(name: string, payload: any)
		local res = (probe :: BindableFunction):Invoke(player, payload)
		table.insert(steps, { name = name, ok = res.ok, result = res.result, coins = res.coins })
		return res
	end
	local remotes = ReplicatedStorage:FindFirstChild("Remotes")
	local ls = player:FindFirstChild("leaderstats")
	local mapOk = workspace:FindFirstChild("FactoryMap") ~= nil
	task.wait(2) -- earn a little income first
	local cheapest = Config.Chests[1]
	for _, c in Config.Chests do
		if c.Zone == 1 and c.Cost < cheapest.Cost then
			cheapest = c
		end
	end
	local opened = step("open_chest", { action = "OpenChest", arg = cheapest.Id })
	local rejectBad = step("reject_bad_payload", { action = "OpenChest", arg = { 1, 2, 3 } })
	local rejectUnknown = step("reject_unknown_action", { action = "GiveMeCoins", arg = 1e9 })
	local passed = remotes ~= nil and ls ~= nil and mapOk and opened.ok and not rejectBad.ok and not rejectUnknown.ok
	return {
		passed = passed,
		remotes = remotes ~= nil,
		leaderstats = ls ~= nil,
		map = mapOk,
		steps = steps,
	}
end

return Harness
