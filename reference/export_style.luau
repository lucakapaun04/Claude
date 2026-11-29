--!strict
--[[
	Roblox Game Factory — style exporter for reference projects
	(e.g. "Loot to Enchant", "Snipe for Pets", "Snipe for Animals").

	How to use (with the reference place open in Roblox Studio):
	  A) Command bar: paste this file, press Enter, copy the JSON printed in Output,
	     save it as <name>.json and upload it in Dashboard → Settings → Style reference.
	  B) Studio MCP: run it with `execute_luau` (Edit data model); the JSON is the return value.

	The exporter only READS the data model. It changes nothing and sends nothing anywhere.
	Very large UIs can exceed the Output window limit; in that case save the place as .rbxlx
	(File → Save to File As…) and upload that instead.
]]

local HttpService = game:GetService("HttpService")

local GUI_CLASSES = {
	Frame = true, TextLabel = true, TextButton = true, TextBox = true, ImageLabel = true,
	ImageButton = true, ScrollingFrame = true, CanvasGroup = true, ViewportFrame = true,
	ScreenGui = true,
}
local MODIFIERS = {
	UICorner = true, UIStroke = true, UIGradient = true, UIPadding = true, UIScale = true,
	UIAspectRatioConstraint = true, UIListLayout = true, UIGridLayout = true,
}
local SCRIPTS = { LocalScript = true, ModuleScript = true, Script = true }

local function rgb(c: Color3): { number }
	return { math.round(c.R * 255), math.round(c.G * 255), math.round(c.B * 255) }
end

local function fontFamily(font: Font): string
	local family = font.Family
	local name = string.match(family, "families/([^/%.]+)%.json")
	if name then
		return name
	end
	local id = string.match(family, "(%d+)$")
	return id and ("asset:" .. id) or family
end

local function props(inst: Instance): { [string]: any }
	local p: { [string]: any } = {}
	if inst:IsA("GuiObject") then
		p.BackgroundColor3 = rgb(inst.BackgroundColor3)
		p.BackgroundTransparency = inst.BackgroundTransparency
		p.BorderSizePixel = inst.BorderSizePixel
	end
	if inst:IsA("TextLabel") or inst:IsA("TextButton") or inst:IsA("TextBox") then
		p.TextColor3 = rgb(inst.TextColor3)
		p.TextSize = inst.TextSize
		p.TextScaled = inst.TextScaled
		p.FontFamily = fontFamily(inst.FontFace)
		p.FontWeight = inst.FontFace.Weight.Value
	end
	if inst:IsA("ImageLabel") or inst:IsA("ImageButton") then
		p.ImageColor3 = rgb(inst.ImageColor3)
	end
	if inst:IsA("UICorner") then
		p.CornerRadius = { inst.CornerRadius.Scale, inst.CornerRadius.Offset }
	elseif inst:IsA("UIStroke") then
		p.Thickness = inst.Thickness
		p.Color = rgb(inst.Color)
	elseif inst:IsA("UIGradient") then
		local colors = {}
		for _, kp in inst.Color.Keypoints do
			table.insert(colors, rgb(kp.Value))
		end
		p.GradientColors = colors
	end
	return p
end

local nodes = {}
local scripts = {}
local roots = {
	game:GetService("StarterGui"),
	game:GetService("ReplicatedStorage"),
	game:GetService("StarterPlayer"),
	game:GetService("ServerScriptService"),
}

for _, root in roots do
	for _, inst in root:GetDescendants() do
		local cls = inst.ClassName
		if GUI_CLASSES[cls] or MODIFIERS[cls] then
			table.insert(nodes, { class = cls, path = inst:GetFullName(), props = props(inst) })
		elseif SCRIPTS[cls] then
			local ok, source = pcall(function()
				return (inst :: any).Source
			end)
			if ok and type(source) == "string" and (string.find(source, "Tween") or string.find(source, "UIScale")) then
				table.insert(scripts, { path = inst:GetFullName(), source = source })
			end
		end
	end
end

local json = HttpService:JSONEncode({
	version = 1,
	placeId = game.PlaceId,
	exportedAt = DateTime.now():ToIsoDate(),
	nodes = nodes,
	scripts = scripts,
})
print(json)
return json
