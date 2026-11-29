--!strict
-- Builds the world procedurally from the config: a spawn plaza and one zone per config entry,
-- each with chest stations (ProximityPrompt) and a gate that opens for players who unlocked it.

local MapBuilder = {}

local function part(props: { [string]: any }, parent: Instance): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in props do
		(p :: any)[k] = v
	end
	p.Parent = parent
	return p
end

local function rgb(c: { number }): Color3
	return Color3.fromRGB(c[1], c[2], c[3])
end

function MapBuilder.build(config: any, onChestPrompt: (Player, string) -> ()): Folder
	local old = workspace:FindFirstChild("FactoryMap")
	if old then
		old:Destroy()
	end
	local map = Instance.new("Folder")
	map.Name = "FactoryMap"
	map.Parent = workspace

	local zoneLength = 120
	local spawnPad = part({ Name = "Plaza", Size = Vector3.new(80, 2, 80), Position = Vector3.new(0, 0, 0),
		Color = rgb(config.Zones[1].Color), Material = Enum.Material.SmoothPlastic }, map)
	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(10, 1, 10)
	spawn.Position = spawnPad.Position + Vector3.new(0, 1.5, 0)
	spawn.Neutral = true
	spawn.Transparency = 0.5
	spawn.Parent = map

	for zi, zone in config.Zones do
		local origin = Vector3.new(0, 0, -60 - (zi - 1) * zoneLength - zoneLength / 2)
		local floor = part({ Name = "Zone" .. zi, Size = Vector3.new(80, 2, zoneLength), Position = origin,
			Color = rgb(zone.Color), Material = Enum.Material.Grass }, map)
		floor:SetAttribute("Zone", zi)
		if zi > 1 then
			local gate = part({ Name = "Gate" .. zi, Size = Vector3.new(80, 30, 2),
				Position = origin + Vector3.new(0, 15, zoneLength / 2), Transparency = 0.4,
				Color = Color3.fromRGB(40, 40, 50), Material = Enum.Material.ForceField, CanCollide = true }, map)
			gate:SetAttribute("Zone", zi)
			gate:AddTag("ZoneGate")
		end
		local chestIndex = 0
		for _, chest in config.Chests do
			if chest.Zone == zi then
				chestIndex += 1
				local station = part({ Name = "Chest_" .. chest.Id, Size = Vector3.new(6, 5, 6),
					Position = origin + Vector3.new(-24 + (chestIndex - 1) * 16, 3.5, 0),
					Color = rgb(chest.Color or { 160, 110, 60 }), Material = Enum.Material.Wood }, map)
				local prompt = Instance.new("ProximityPrompt")
				prompt.ActionText = "Open"
				prompt.ObjectText = chest.Name
				prompt.HoldDuration = 0.25
				prompt.MaxActivationDistance = 12
				prompt.Parent = station
				prompt.Triggered:Connect(function(player)
					onChestPrompt(player, chest.Id)
				end)
				local billboard = Instance.new("BillboardGui")
				billboard.Size = UDim2.fromOffset(200, 50)
				billboard.StudsOffset = Vector3.new(0, 5, 0)
				billboard.AlwaysOnTop = true
				local label = Instance.new("TextLabel")
				label.Size = UDim2.fromScale(1, 1)
				label.BackgroundTransparency = 1
				label.TextScaled = true
				label.Text = chest.Name
				label.TextColor3 = Color3.new(1, 1, 1)
				label.TextStrokeTransparency = 0.4
				label.Parent = billboard
				billboard.Parent = station
			end
		end
	end
	return map
end

return MapBuilder
