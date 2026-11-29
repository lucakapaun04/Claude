--!strict
-- Client: renders server state and sends requests. It never changes game values itself.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local CollectionService = game:GetService("CollectionService")

local player = Players.LocalPlayer
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Theme = require(Shared:WaitForChild("Theme"))
local Format = require(Shared:WaitForChild("Format"))
local UI = require(script.Parent:WaitForChild("UI"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Action = Remotes:WaitForChild("Action") :: RemoteFunction
local StateEvent = Remotes:WaitForChild("State") :: RemoteEvent
local Notify = Remotes:WaitForChild("Notify") :: RemoteEvent

local state: any = nil
local gui = Instance.new("ScreenGui")
gui.Name = "FactoryUI"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = false
gui.Parent = player:WaitForChild("PlayerGui")

-- Toasts --------------------------------------------------------------------------------------
local toastHolder = Instance.new("Frame")
toastHolder.BackgroundTransparency = 1
toastHolder.Size = UDim2.new(0, 320, 1, -120)
toastHolder.Position = UDim2.new(1, -336, 0, 80)
toastHolder.Parent = gui
local toastLayout = UI.list(toastHolder, 6)
toastLayout.VerticalAlignment = Enum.VerticalAlignment.Bottom

local function toast(text: string, color: Color3?)
	local f = UI.frame({ Size = UDim2.new(1, 0, 0, 44) }, toastHolder)
	UI.pad(f, 10)
	UI.label(text, { Size = UDim2.fromScale(1, 1), TextColor3 = color or Theme.Colors.Text, TextWrapped = true }, f)
	UI.pop(f)
	task.delay(3, function()
		TweenService:Create(f, UI.tweenInfo(), { BackgroundTransparency = 1 }):Play()
		task.wait(Theme.TweenTime)
		f:Destroy()
	end)
end

local function request(action: string, arg: any?)
	local ok, res = pcall(function()
		return Action:InvokeServer({ action = action, arg = arg })
	end)
	if not ok then
		toast("Connection problem, try again", Theme.Colors.Bad)
		return nil
	end
	if not res.ok then
		toast(tostring(res.result), Theme.Colors.Bad)
		return nil
	end
	return res.result
end

-- HUD -------------------------------------------------------------------------------------------
local hud = UI.frame({ Size = UDim2.fromOffset(300, 92), Position = UDim2.fromOffset(16, 16),
	BackgroundColor3 = Theme.Colors.Background }, gui)
UI.pad(hud, 12)
local coinsLabel = UI.label("0", { Size = UDim2.new(1, 0, 0, 34), FontFace = Theme.FontBold, TextSize = Theme.TextSize + 10 }, hud)
local incomeLabel = UI.label("", { Size = UDim2.new(1, 0, 0, 20), Position = UDim2.fromOffset(0, 38),
	TextColor3 = Theme.Colors.MutedText }, hud)
local eventBanner = UI.frame({ Size = UDim2.fromOffset(360, 40), Position = UDim2.new(0.5, -180, 0, 16),
	BackgroundColor3 = Theme.Colors.Accent, Visible = false }, gui)
local eventLabel = UI.label("", { Size = UDim2.fromScale(1, 1), TextXAlignment = Enum.TextXAlignment.Center,
	FontFace = Theme.FontBold, TextColor3 = Theme.Colors.AccentText }, eventBanner)

-- Panels --------------------------------------------------------------------------------------
local panel = UI.frame({ Size = UDim2.fromOffset(420, 420), Position = UDim2.new(0.5, -210, 0.5, -210),
	Visible = false, BackgroundColor3 = Theme.Colors.Background }, gui)
UI.pad(panel, 14)
local panelTitle = UI.label("", { Size = UDim2.new(1, -40, 0, 30), FontFace = Theme.FontBold, TextSize = Theme.TextSize + 4 }, panel)
UI.button("X", { Size = UDim2.fromOffset(30, 30), Position = UDim2.new(1, -30, 0, 0), BackgroundColor3 = Theme.Colors.PanelAlt,
	TextColor3 = Theme.Colors.Text }, function()
	panel.Visible = false
end, panel)
local body = Instance.new("ScrollingFrame")
body.BackgroundTransparency = 1
body.BorderSizePixel = 0
body.Size = UDim2.new(1, 0, 1, -42)
body.Position = UDim2.fromOffset(0, 42)
body.AutomaticCanvasSize = Enum.AutomaticSize.Y
body.CanvasSize = UDim2.new()
body.ScrollBarThickness = 4
body.Parent = panel
UI.list(body, 8)

local current: string? = nil
local lastSignature = ""

local function row(height: number): Frame
	local f = UI.frame({ Size = UDim2.new(1, -8, 0, height), BackgroundColor3 = Theme.Colors.Panel }, body)
	UI.pad(f, 8)
	return f
end

local renderers: { [string]: () -> () } = {}

renderers.Chests = function()
	for _, chest in Config.Chests do
		local r = row(56)
		local locked = state and chest.Zone > state.zone
		UI.label(chest.Name .. (if locked then "  (locked)" else ""), { Size = UDim2.new(0.6, 0, 0, 20) }, r)
		UI.label(Format.number(chest.Cost) .. " " .. Config.Currency.Name, { Size = UDim2.new(0.6, 0, 0, 18),
			Position = UDim2.fromOffset(0, 22), TextColor3 = Theme.Colors.MutedText }, r)
		UI.button("Open", { Size = UDim2.new(0.35, 0, 1, 0), Position = UDim2.fromScale(0.65, 0) }, function()
			local res = request("OpenChest", chest.Id)
			if res then
				toast(res.item .. " (" .. res.rarity .. ")", UI.rarityColor(res.rarity))
			end
		end, r)
	end
end

renderers.Inventory = function()
	if not state then
		return
	end
	UI.label(string.format("%d / %d items · best %d are equipped automatically", #state.items, state.maxItems,
		Config.Inventory.EquipSlots), { Size = UDim2.new(1, 0, 0, 20), TextColor3 = Theme.Colors.MutedText }, body)
	local items = table.clone(state.items)
	table.sort(items, function(a, b)
		return a.power > b.power
	end)
	for _, item in items do
		local r = row(56)
		UI.label((if item.equipped then "★ " else "") .. item.name .. (if item.level > 0 then " +" .. item.level else ""),
			{ Size = UDim2.new(0.5, 0, 0, 20), TextColor3 = UI.rarityColor(item.rarity) }, r)
		UI.label("Power " .. Format.number(item.power), { Size = UDim2.new(0.5, 0, 0, 18), Position = UDim2.fromOffset(0, 22),
			TextColor3 = Theme.Colors.MutedText }, r)
		UI.button("Sell " .. Format.number(item.sell), { Size = UDim2.new(0.24, 0, 1, 0), Position = UDim2.fromScale(0.5, 0),
			BackgroundColor3 = Theme.Colors.PanelAlt, TextColor3 = Theme.Colors.Text }, function()
			request("SellItem", item.uid)
		end, r)
		if item.enchantCost then
			UI.button("Enchant " .. Format.number(item.enchantCost), { Size = UDim2.new(0.24, 0, 1, 0),
				Position = UDim2.fromScale(0.76, 0) }, function()
				request("EnchantItem", item.uid)
			end, r)
		end
	end
end

renderers.Upgrades = function()
	if not state then
		return
	end
	for _, u in state.upgrades do
		local r = row(56)
		UI.label(u.name .. "  Lv " .. u.level .. "/" .. u.max, { Size = UDim2.new(0.6, 0, 0, 20) }, r)
		UI.button(if u.cost then Format.number(u.cost) else "MAX", { Size = UDim2.new(0.35, 0, 1, 0),
			Position = UDim2.fromScale(0.65, 0) }, function()
			request("BuyUpgrade", u.id)
		end, r)
	end
	if state.nextZone then
		local r = row(56)
		UI.label("Unlock " .. state.nextZone.name, { Size = UDim2.new(0.6, 0, 1, 0) }, r)
		UI.button(Format.number(state.nextZone.cost), { Size = UDim2.new(0.35, 0, 1, 0), Position = UDim2.fromScale(0.65, 0) },
			function()
				local res = request("UnlockZone")
				if res then
					toast("Unlocked " .. tostring(res) .. "!", Theme.Colors.Good)
				end
			end, r)
	end
end

renderers.Rebirth = function()
	if not state then
		return
	end
	local r = row(96)
	UI.label(string.format("Rebirths: %d · income ×%.1f", state.rebirths, state.rebirthMultiplier),
		{ Size = UDim2.new(1, 0, 0, 22) }, r)
	UI.label("Resets coins, items, upgrades and zones for a permanent multiplier.",
		{ Size = UDim2.new(1, 0, 0, 20), Position = UDim2.fromOffset(0, 24), TextColor3 = Theme.Colors.MutedText, TextWrapped = true }, r)
	UI.button("Rebirth for " .. Format.number(state.rebirthCost), { Size = UDim2.new(1, 0, 0, 30), Position = UDim2.fromOffset(0, 50) },
		function()
			if request("Rebirth") then
				toast("Rebirth complete!", Theme.Colors.Good)
			end
		end, r)
end

local function render()
	for _, child in body:GetChildren() do
		if not child:IsA("UIListLayout") then
			child:Destroy()
		end
	end
	if current and renderers[current] then
		renderers[current]()
	end
end

local function open(name: string)
	if panel.Visible and current == name then
		panel.Visible = false
		return
	end
	current = name
	panelTitle.Text = name
	panel.Visible = true
	UI.pop(panel)
	lastSignature = ""
	render()
end

local bar = Instance.new("Frame")
bar.BackgroundTransparency = 1
bar.Size = UDim2.fromOffset(520, 52)
bar.Position = UDim2.new(0.5, -260, 1, -72)
bar.Parent = gui
local barLayout = UI.list(bar, 10)
barLayout.FillDirection = Enum.FillDirection.Horizontal
for _, name in { "Chests", "Inventory", "Upgrades", "Rebirth" } do
	UI.button(name, { Size = UDim2.fromOffset(122, 52) }, function()
		open(name)
	end, bar)
end

-- State -----------------------------------------------------------------------------------------
local lastCoins = 0
StateEvent.OnClientEvent:Connect(function(s)
	local first = state == nil
	state = s
	coinsLabel.Text = Format.number(s.coins) .. " " .. Config.Currency.Name
	incomeLabel.Text = "+" .. Format.number(s.income) .. "/s" .. (if s.rebirths > 0 then " · Rebirth " .. s.rebirths else "")
	if s.coins > lastCoins + s.income * 2 then
		UI.pop(hud)
	end
	lastCoins = s.coins
	if #s.events > 0 then
		eventBanner.Visible = true
		eventLabel.Text = s.events[1].name .. " · ×" .. s.events[1].value
	else
		eventBanner.Visible = false
	end
	for _, gate in CollectionService:GetTagged("ZoneGate") do
		local zone = gate:GetAttribute("Zone")
		if typeof(zone) == "number" and zone <= s.zone then
			(gate :: BasePart).CanCollide = false;
			(gate :: BasePart).LocalTransparencyModifier = 1
		end
	end
	if first then
		toast(Config.Tutorial[1] or ("Welcome to " .. Config.GameName .. "!"), Theme.Colors.Good)
	elseif panel.Visible and current ~= "Chests" then
		-- re-render only when the content changed, so buttons are not rebuilt every second
		local sig = { #s.items, s.zone, s.rebirths }
		for _, item in s.items do
			table.insert(sig, item.uid * 100 + item.level)
		end
		for _, u in s.upgrades do
			table.insert(sig, u.level)
		end
		local key = table.concat(sig, ",")
		if key ~= lastSignature then
			lastSignature = key
			render()
		end
	end
end)

Notify.OnClientEvent:Connect(function(n)
	if n.kind == "loot" and typeof(n.result) == "table" then
		toast(n.result.item .. " (" .. n.result.rarity .. ")", UI.rarityColor(n.result.rarity))
	elseif n.kind == "error" then
		toast(tostring(n.result), Theme.Colors.Bad)
	end
end)
