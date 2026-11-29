--!strict
-- Server entry point. All game state lives here; clients only send *requests* that are
-- type-checked, rate-limited and executed against the server's copy of the player's data.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")
local MarketplaceService = game:GetService("MarketplaceService")
local AnalyticsService = game:GetService("AnalyticsService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Economy = require(Shared:WaitForChild("Economy"))
local LiveEvents = require(Shared:WaitForChild("LiveEvents"))
local DataService = require(script.Parent:WaitForChild("DataService"))
local MapBuilder = require(script.Parent:WaitForChild("MapBuilder"))

local configErrors = Economy.validateConfig(Config)
for _, e in configErrors do
	warn("[Config] " .. e)
end

-- Remotes ---------------------------------------------------------------------------------
local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
local Action = Instance.new("RemoteFunction")
Action.Name = "Action"
Action.Parent = remotes
local StateEvent = Instance.new("RemoteEvent")
StateEvent.Name = "State"
StateEvent.Parent = remotes
local Notify = Instance.new("RemoteEvent")
Notify.Name = "Notify"
Notify.Parent = remotes
remotes.Parent = ReplicatedStorage

local profiles: { [Player]: any } = {}
local passMultiplier: { [Player]: number } = {}
local rng = Random.new()
local buckets: { [Player]: { tokens: number, last: number } } = {}

local function allow(player: Player): boolean
	local now = os.clock()
	local b = buckets[player] or { tokens = 10, last = now }
	b.tokens = math.min(10, b.tokens + (now - b.last) * 8)
	b.last = now
	buckets[player] = b
	if b.tokens < 1 then
		return false
	end
	b.tokens -= 1
	return true
end

local function now(): number
	return math.floor(workspace:GetServerTimeNow())
end

local function snapshot(player: Player): any
	local data = profiles[player]
	if not data then
		return nil
	end
	local items = {}
	for _, item in data.items do
		local def = Economy.itemDef(Config, item.id)
		table.insert(items, {
			uid = item.uid,
			id = item.id,
			name = def and def.Name or item.id,
			rarity = def and def.Rarity or "?",
			level = item.level,
			equipped = item.equipped,
			power = Economy.itemPower(Config, item),
			sell = Economy.sellValue(Config, item),
			enchantCost = Economy.enchantCost(Config, item),
		})
	end
	local upgrades = {}
	for _, u in Config.Upgrades do
		table.insert(upgrades, { id = u.Id, name = u.Name, level = Economy.upgradeLevel(data, u.Id),
			max = u.MaxLevel, cost = Economy.upgradeCost(Config, data, u.Id) })
	end
	local events = {}
	for _, e in LiveEvents.active(Config, now()) do
		table.insert(events, { id = e.Id, name = e.Name, kind = e.Kind, value = e.Value })
	end
	local nextZone = Economy.nextZone(Config, data)
	return {
		coins = data.coins,
		rebirths = data.rebirths,
		zone = data.zone,
		income = Economy.incomePerSecond(Config, data, LiveEvents.multiplier(Config, now(), "coin_multiplier"),
			passMultiplier[player]),
		items = items,
		maxItems = Config.Inventory.MaxItems,
		upgrades = upgrades,
		rebirthCost = Economy.rebirthCost(Config, data),
		rebirthMultiplier = Economy.rebirthMultiplier(Config, data),
		nextZone = nextZone and { name = nextZone.Name, cost = nextZone.UnlockCost } or nil,
		events = events,
		tutorial = data.tutorial,
	}
end

local function push(player: Player)
	local data = profiles[player]
	if not data then
		return
	end
	local ls = player:FindFirstChild("leaderstats")
	if ls then
		local coinsValue = ls:FindFirstChild(Config.Currency.Name) :: IntValue
		local rebirthValue = ls:FindFirstChild("Rebirths") :: IntValue
		coinsValue.Value = math.floor(math.min(data.coins, 2 ^ 53))
		rebirthValue.Value = data.rebirths
	end
	StateEvent:FireClient(player, snapshot(player))
end

local function funnel(player: Player, step: number, name: string)
	local data = profiles[player]
	if data and data.tutorial < step then
		data.tutorial = step
		pcall(function()
			AnalyticsService:LogOnboardingFunnelStepEvent(player, step, name)
		end)
	end
end

local function economyEvent(player: Player, flow: Enum.AnalyticsEconomyFlowType, amount: number, tx: string, sku: string)
	if amount <= 0 then
		return
	end
	local data = profiles[player]
	pcall(function()
		AnalyticsService:LogEconomyEvent(player, flow, Config.Currency.Name, amount, data and data.coins or 0,
			tx, sku)
	end)
end

-- Every client request goes through here. Returns (ok, message).
local ACTIONS = {
	OpenChest = function(player: Player, data: any, arg: any)
		if typeof(arg) ~= "string" then
			return false, "bad chest"
		end
		local before = data.coins
		local ok, result = Economy.openChest(Config, data, arg, rng)
		if ok then
			economyEvent(player, Enum.AnalyticsEconomyFlowType.Sink, before - data.coins,
				Enum.AnalyticsEconomyTransactionType.Shop.Name, "chest_" .. arg)
			funnel(player, 1, "OpenedFirstChest")
			local def = Economy.itemDef(Config, result.id)
			return true, { item = def.Name, rarity = def.Rarity }
		end
		return false, result
	end,
	SellItem = function(player: Player, data: any, arg: any)
		if typeof(arg) ~= "number" then
			return false, "bad item"
		end
		local ok, result = Economy.sellItem(Config, data, arg)
		if ok then
			economyEvent(player, Enum.AnalyticsEconomyFlowType.Source, result,
				Enum.AnalyticsEconomyTransactionType.Gameplay.Name, "sell")
			funnel(player, 2, "SoldItem")
		end
		return ok, result
	end,
	EnchantItem = function(player: Player, data: any, arg: any)
		if typeof(arg) ~= "number" then
			return false, "bad item"
		end
		local ok, result = Economy.enchantItem(Config, data, arg)
		if ok then
			funnel(player, 3, "EnchantedItem")
		end
		return ok, ok and "Enchanted!" or result
	end,
	BuyUpgrade = function(player: Player, data: any, arg: any)
		if typeof(arg) ~= "string" then
			return false, "bad upgrade"
		end
		local ok, result = Economy.buyUpgrade(Config, data, arg)
		if ok then
			funnel(player, 4, "BoughtUpgrade")
		end
		return ok, result
	end,
	UnlockZone = function(player: Player, data: any, _arg: any)
		local ok, result = Economy.unlockNextZone(Config, data)
		if ok then
			funnel(player, 5, "UnlockedZone")
			local map = workspace:FindFirstChild("FactoryMap")
			local gate = map and map:FindFirstChild("Gate" .. data.zone)
			Notify:FireClient(player, { kind = "zone", zone = data.zone, gate = gate and gate.Name })
			return true, result.Name
		end
		return false, result
	end,
	Rebirth = function(player: Player, data: any, _arg: any)
		local ok, result = Economy.rebirth(Config, data)
		if ok then
			funnel(player, 6, "Rebirthed")
		end
		return ok, result
	end,
}

local function handle(player: Player, payload: any): (boolean, any)
	if typeof(payload) ~= "table" or typeof(payload.action) ~= "string" then
		return false, "bad request"
	end
	local fn = ACTIONS[payload.action]
	if not fn then
		return false, "unknown action"
	end
	if not allow(player) then
		return false, "slow down"
	end
	local data = profiles[player]
	if not data then
		return false, "data not loaded"
	end
	local ok, result = fn(player, data, payload.arg)
	push(player)
	return ok, result
end

Action.OnServerInvoke = function(player: Player, payload: any)
	local ok, result = handle(player, payload)
	return { ok = ok, result = result }
end

-- Server-only probe for the factory's live gameplay test (not reachable from clients).
local factoryFolder = ServerStorage:FindFirstChild("Factory") or Instance.new("Folder")
factoryFolder.Name = "Factory"
factoryFolder.Parent = ServerStorage
local probe = Instance.new("BindableFunction")
probe.Name = "ActionProbe"
probe.OnInvoke = function(player: Player, payload: any)
	local ok, result = handle(player, payload)
	return { ok = ok, result = result, coins = profiles[player] and profiles[player].coins }
end
probe.Parent = factoryFolder

-- Players ---------------------------------------------------------------------------------
local function onPlayerAdded(player: Player)
	local raw = DataService.load(player.UserId)
	if raw == nil and DataService.mode == "datastore" then
		player:Kick("Your data is still being saved on another server. Please rejoin in a moment.")
		return
	end
	local data = Economy.migrate(Config, raw)
	profiles[player] = data
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	local coins = Instance.new("IntValue")
	coins.Name = Config.Currency.Name
	coins.Parent = ls
	local rebirths = Instance.new("IntValue")
	rebirths.Name = "Rebirths"
	rebirths.Parent = ls
	ls.Parent = player
	passMultiplier[player] = 1
	local passId = Config.Monetization.GamePasses.DoubleCoins
	if passId and passId > 0 then
		local okPass, owns = pcall(function()
			return MarketplaceService:UserOwnsGamePassAsync(player.UserId, passId)
		end)
		if okPass and owns then
			passMultiplier[player] = 2
		end
	end
	funnel(player, 0, "Joined")
	push(player)
end

local function onPlayerRemoving(player: Player)
	local data = profiles[player]
	if data then
		DataService.save(player.UserId, data, true)
	end
	profiles[player] = nil
	passMultiplier[player] = nil
	buckets[player] = nil
end

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)
for _, p in Players:GetPlayers() do
	task.spawn(onPlayerAdded, p)
end

game:BindToClose(function()
	for player, data in profiles do
		DataService.save(player.UserId, data, true)
	end
end)

-- Monetization: idempotent developer-product receipts (stored in the player's profile).
MarketplaceService.ProcessReceipt = function(receipt)
	local player = Players:GetPlayerByUserId(receipt.PlayerId)
	local data = player and profiles[player]
	if not data then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if data.receipts[receipt.PurchaseId] then
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end
	for name, productId in Config.Monetization.Products do
		if productId == receipt.ProductId then
			local reward = Config.Monetization.ProductRewards[name] or 0
			data.coins += reward
			data.receipts[receipt.PurchaseId] = true
			if DataService.save(receipt.PlayerId, data, false) then
				push(player :: Player)
				return Enum.ProductPurchaseDecision.PurchaseGranted
			end
			data.receipts[receipt.PurchaseId] = nil
			data.coins -= reward
			return Enum.ProductPurchaseDecision.NotProcessedYet
		end
	end
	return Enum.ProductPurchaseDecision.NotProcessedYet
end

-- World & loops -----------------------------------------------------------------------------
MapBuilder.build(Config, function(player, chestId)
	local ok, result = handle(player, { action = "OpenChest", arg = chestId })
	Notify:FireClient(player, { kind = ok and "loot" or "error", result = result })
end)

-- Optional game-specific module written by the development agent (cosmetic world dressing,
-- ambience). It runs isolated: a failure here can never break the economy or saving.
local customModule = script.Parent:FindFirstChild("Custom")
if customModule and customModule:IsA("ModuleScript") then
	local okCustom, errCustom = pcall(function()
		local Custom = require(customModule) :: any
		if typeof(Custom) == "table" and typeof(Custom.init) == "function" then
			Custom.init({ Config = Config, Map = workspace:FindFirstChild("FactoryMap") })
		end
	end)
	if not okCustom then
		warn("[Custom] " .. tostring(errCustom))
	end
end

task.spawn(function()
	local autosave = 0
	while true do
		local dt = task.wait(1)
		local coinEvent = LiveEvents.multiplier(Config, now(), "coin_multiplier")
		for player, data in profiles do
			Economy.tick(Config, data, dt, coinEvent, passMultiplier[player])
			push(player)
		end
		autosave += dt
		if autosave >= 60 then
			autosave = 0
			for player, data in profiles do
				task.spawn(DataService.save, player.UserId, data, false)
			end
		end
	end
end)

print(string.format("[%s] server ready · data mode: %s · config errors: %d", Config.GameName, DataService.mode,
	#configErrors))
