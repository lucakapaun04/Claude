--!strict
-- Pure, deterministic game rules. No Roblox services, no Players: the server wraps these
-- functions, and the factory's test harness simulates whole play sessions with them.

local Economy = {}
Economy.SCHEMA_VERSION = 1

export type Item = { uid: number, id: string, level: number, equipped: boolean }
export type Data = {
	version: number,
	coins: number,
	coinRemainder: number,
	rebirths: number,
	zone: number,
	pity: number,
	nextUid: number,
	items: { Item },
	upgrades: { [string]: number },
	receipts: { [string]: boolean },
	tutorial: number,
	stats: { opened: number, sold: number, enchanted: number, playSeconds: number, earned: number },
}

function Economy.newData(config: any): Data
	return {
		version = Economy.SCHEMA_VERSION,
		coins = config.StartingCoins or 0,
		coinRemainder = 0,
		rebirths = 0,
		zone = 1,
		pity = 0,
		nextUid = 1,
		items = {},
		upgrades = {},
		receipts = {},
		tutorial = 0,
		stats = { opened = 0, sold = 0, enchanted = 0, playSeconds = 0, earned = 0 },
	}
end

-- Fills fields added in later versions; never deletes player progress.
function Economy.migrate(config: any, raw: any): Data
	local fresh = Economy.newData(config)
	if type(raw) ~= "table" then
		return fresh
	end
	for key, value in fresh :: any do
		if raw[key] == nil then
			raw[key] = value
		end
	end
	for key, value in fresh.stats :: any do
		if raw.stats[key] == nil then
			raw.stats[key] = value
		end
	end
	raw.version = Economy.SCHEMA_VERSION
	return raw :: Data
end

local function indexBy(list: { any }, key: string): { [any]: any }
	local map = {}
	for i, entry in list do
		map[entry[key]] = entry
		entry._index = i
	end
	return map
end

local caches: { [any]: any } = setmetatable({}, { __mode = "k" }) :: any

local function lookup(config: any)
	local c = caches[config]
	if not c then
		c = {
			items = indexBy(config.Items, "Id"),
			rarities = indexBy(config.Rarities, "Id"),
			chests = indexBy(config.Chests, "Id"),
			upgrades = indexBy(config.Upgrades, "Id"),
		}
		caches[config] = c
	end
	return c
end

function Economy.itemDef(config: any, id: string): any
	return lookup(config).items[id]
end

function Economy.rarityOf(config: any, id: string): any
	local def = Economy.itemDef(config, id)
	return def and lookup(config).rarities[def.Rarity]
end

function Economy.findItem(data: Data, uid: number): (Item?, number?)
	for i, item in data.items do
		if item.uid == uid then
			return item, i
		end
	end
	return nil, nil
end

function Economy.upgradeLevel(data: Data, id: string): number
	return data.upgrades[id] or 0
end

function Economy.upgradeEffect(config: any, data: Data, id: string): number
	local def = lookup(config).upgrades[id]
	if not def then
		return 0
	end
	return Economy.upgradeLevel(data, id) * def.EffectPerLevel
end

function Economy.upgradeCost(config: any, data: Data, id: string): number?
	local def = lookup(config).upgrades[id]
	if not def then
		return nil
	end
	local level = Economy.upgradeLevel(data, id)
	if level >= def.MaxLevel then
		return nil
	end
	return math.floor(def.BaseCost * def.CostGrowth ^ level)
end

function Economy.rebirthMultiplier(config: any, data: Data): number
	return 1 + data.rebirths * config.Rebirth.MultiplierPerRebirth
end

function Economy.itemPower(config: any, item: Item): number
	local def = Economy.itemDef(config, item.id)
	local rarity = Economy.rarityOf(config, item.id)
	if not def or not rarity then
		return 0
	end
	return def.Power * rarity.Multiplier * (1 + item.level * config.Enchant.PowerPerLevel)
end

function Economy.incomePerSecond(config: any, data: Data, eventMultiplier: number?, passMultiplier: number?): number
	local total = config.BaseIncome or 1
	for _, item in data.items do
		if item.equipped then
			total += Economy.itemPower(config, item)
		end
	end
	local power = 1 + Economy.upgradeEffect(config, data, "power")
	return total * power * Economy.rebirthMultiplier(config, data) * (eventMultiplier or 1) * (passMultiplier or 1)
end

function Economy.equipBest(config: any, data: Data)
	local sorted = table.clone(data.items)
	table.sort(sorted, function(a, b)
		return Economy.itemPower(config, a) > Economy.itemPower(config, b)
	end)
	local slots = config.Inventory.EquipSlots
	for i, item in sorted do
		item.equipped = i <= slots
	end
end

function Economy.rollRarity(config: any, data: Data, rng: Random): any
	local luck = Economy.upgradeEffect(config, data, "luck")
	local pity = config.Pity
	local minIndex = 1
	if pity and data.pity >= pity.Threshold then
		minIndex = pity.MinRarityIndex
	end
	local weights = {}
	local total = 0
	for i, rarity in config.Rarities do
		local w = 0
		if i >= minIndex then
			w = rarity.Weight * (1 + luck * (i - 1))
		end
		weights[i] = w
		total += w
	end
	local roll = rng:NextNumber() * total
	for i, rarity in config.Rarities do
		roll -= weights[i]
		if roll <= 0 then
			return rarity
		end
	end
	return config.Rarities[#config.Rarities]
end

function Economy.chestCost(config: any, data: Data, chest: any): number
	local discount = math.min(Economy.upgradeEffect(config, data, "discount"), 0.5)
	return math.floor(chest.Cost * (1 - discount))
end

function Economy.openChest(config: any, data: Data, chestId: string, rng: Random): (boolean, any)
	local chest = lookup(config).chests[chestId]
	if not chest then
		return false, "Unknown chest"
	end
	if chest.Zone > data.zone then
		return false, "Zone locked"
	end
	if #data.items >= config.Inventory.MaxItems then
		return false, "Inventory full"
	end
	local cost = Economy.chestCost(config, data, chest)
	if data.coins < cost then
		return false, "Not enough " .. config.Currency.Name
	end
	data.coins -= cost
	local rarity = Economy.rollRarity(config, data, rng)
	-- choose an item of that rarity from the chest pool (fall back to the closest lower rarity)
	local candidates = {}
	local wanted = rarity._index
	while #candidates == 0 and wanted >= 1 do
		for _, itemId in chest.Pool do
			local r = Economy.rarityOf(config, itemId)
			if r and r._index == wanted then
				table.insert(candidates, itemId)
			end
		end
		wanted -= 1
	end
	if #candidates == 0 then
		data.coins += cost
		return false, "Chest has no items"
	end
	local itemId = candidates[rng:NextInteger(1, #candidates)]
	local finalRarity = Economy.rarityOf(config, itemId)
	local item: Item = { uid = data.nextUid, id = itemId, level = 0, equipped = false }
	data.nextUid += 1
	table.insert(data.items, item)
	if config.Pity and finalRarity._index >= config.Pity.MinRarityIndex then
		data.pity = 0
	else
		data.pity += 1
	end
	data.stats.opened += 1
	Economy.equipBest(config, data)
	return true, item
end

function Economy.sellValue(config: any, item: Item): number
	return math.max(1, math.floor(Economy.itemPower(config, item) * config.SellMultiplier))
end

function Economy.sellItem(config: any, data: Data, uid: number): (boolean, any)
	local item, index = Economy.findItem(data, uid)
	if not item or not index then
		return false, "Item not found"
	end
	local value = Economy.sellValue(config, item)
	table.remove(data.items, index)
	data.coins += value
	data.stats.sold += 1
	data.stats.earned += value
	Economy.equipBest(config, data)
	return true, value
end

function Economy.enchantCost(config: any, item: Item): number?
	local rarity = Economy.rarityOf(config, item.id)
	if not rarity or item.level >= config.Enchant.MaxLevel then
		return nil
	end
	return math.floor(config.Enchant.BaseCost * config.Enchant.CostGrowth ^ item.level * rarity._index)
end

function Economy.enchantItem(config: any, data: Data, uid: number): (boolean, any)
	local item = Economy.findItem(data, uid)
	if not item then
		return false, "Item not found"
	end
	local cost = Economy.enchantCost(config, item)
	if not cost then
		return false, "Max enchant level"
	end
	if data.coins < cost then
		return false, "Not enough " .. config.Currency.Name
	end
	data.coins -= cost
	item.level += 1
	data.stats.enchanted += 1
	Economy.equipBest(config, data)
	return true, item
end

function Economy.buyUpgrade(config: any, data: Data, id: string): (boolean, any)
	local cost = Economy.upgradeCost(config, data, id)
	if not cost then
		return false, "Upgrade unavailable"
	end
	if data.coins < cost then
		return false, "Not enough " .. config.Currency.Name
	end
	data.coins -= cost
	data.upgrades[id] = Economy.upgradeLevel(data, id) + 1
	return true, data.upgrades[id]
end

function Economy.nextZone(config: any, data: Data): any
	return config.Zones[data.zone + 1]
end

function Economy.unlockNextZone(config: any, data: Data): (boolean, any)
	local zone = Economy.nextZone(config, data)
	if not zone then
		return false, "All zones unlocked"
	end
	if data.coins < zone.UnlockCost then
		return false, "Not enough " .. config.Currency.Name
	end
	data.coins -= zone.UnlockCost
	data.zone += 1
	return true, zone
end

function Economy.rebirthCost(config: any, data: Data): number
	return math.floor(config.Rebirth.BaseCost * config.Rebirth.CostGrowth ^ data.rebirths)
end

function Economy.rebirth(config: any, data: Data): (boolean, any)
	local cost = Economy.rebirthCost(config, data)
	if data.coins < cost then
		return false, "Not enough " .. config.Currency.Name
	end
	data.rebirths += 1
	data.coins = config.StartingCoins or 0
	data.coinRemainder = 0
	data.items = {}
	data.upgrades = {}
	data.zone = 1
	return true, data.rebirths
end

function Economy.tick(config: any, data: Data, dt: number, eventMultiplier: number?, passMultiplier: number?): number
	local gained = Economy.incomePerSecond(config, data, eventMultiplier, passMultiplier) * dt + data.coinRemainder
	local whole = math.floor(gained)
	data.coinRemainder = gained - whole
	data.coins += whole
	data.stats.earned += whole
	data.stats.playSeconds += dt
	return whole
end

-- Integrity checks used by the server at startup and by the factory's quality gates.
function Economy.validateConfig(config: any): { string }
	local errors = {}
	local function err(msg: string)
		table.insert(errors, msg)
	end
	if #config.Rarities == 0 then
		err("no rarities")
	end
	for _, r in config.Rarities do
		if r.Weight <= 0 then
			err("rarity " .. r.Id .. " has no weight")
		end
	end
	local ids = {}
	for _, item in config.Items do
		if ids[item.Id] then
			err("duplicate item " .. item.Id)
		end
		ids[item.Id] = true
		if not lookup(config).rarities[item.Rarity] then
			err("item " .. item.Id .. " has unknown rarity " .. tostring(item.Rarity))
		end
		if item.Power <= 0 then
			err("item " .. item.Id .. " has no power")
		end
	end
	for _, chest in config.Chests do
		if #chest.Pool == 0 then
			err("chest " .. chest.Id .. " is empty")
		end
		for _, itemId in chest.Pool do
			if not ids[itemId] then
				err("chest " .. chest.Id .. " references unknown item " .. itemId)
			end
		end
		if not config.Zones[chest.Zone] then
			err("chest " .. chest.Id .. " is in unknown zone " .. tostring(chest.Zone))
		end
	end
	local hasStarterChest = false
	for _, chest in config.Chests do
		if chest.Zone == 1 and chest.Cost <= (config.StartingCoins or 0) + (config.BaseIncome or 1) * 60 then
			hasStarterChest = true
		end
	end
	if not hasStarterChest then
		err("no chest is affordable within the first minute (softlock risk)")
	end
	return errors
end

return Economy
