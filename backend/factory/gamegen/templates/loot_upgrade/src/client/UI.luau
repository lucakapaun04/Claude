--!strict
-- UI built entirely from the generated Theme (derived from the owner's reference project):
-- palette, typography, corner radius, stroke and tween timing/easing all come from Theme.

local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Theme = require(Shared:WaitForChild("Theme"))

local UI = {}

local function corner(parent: Instance, px: number?)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, px or Theme.Corner)
	c.Parent = parent
end

local function stroke(parent: Instance, color: Color3?)
	local s = Instance.new("UIStroke")
	s.Thickness = Theme.Stroke
	s.Color = color or Theme.Colors.Stroke
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	s.Parent = parent
end

function UI.tweenInfo(scale: number?): TweenInfo
	return TweenInfo.new(Theme.TweenTime * (scale or 1), Theme.Easing, Theme.Direction)
end

function UI.pop(gui: GuiObject)
	local s = gui:FindFirstChildOfClass("UIScale") or Instance.new("UIScale")
	s.Parent = gui
	s.Scale = 0.85
	TweenService:Create(s, UI.tweenInfo(), { Scale = 1 }):Play()
end

function UI.frame(props: { [string]: any }, parent: Instance?): Frame
	local f = Instance.new("Frame")
	f.BackgroundColor3 = Theme.Colors.Panel
	f.BorderSizePixel = 0
	for k, v in props do
		(f :: any)[k] = v
	end
	corner(f)
	stroke(f)
	f.Parent = parent
	return f
end

function UI.label(text: string, props: { [string]: any }, parent: Instance?): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Text = text
	l.FontFace = Theme.Font
	l.TextColor3 = Theme.Colors.Text
	l.TextSize = Theme.TextSize
	l.TextXAlignment = Enum.TextXAlignment.Left
	for k, v in props do
		(l :: any)[k] = v
	end
	l.Parent = parent
	return l
end

function UI.button(text: string, props: { [string]: any }, onClick: () -> (), parent: Instance?): TextButton
	local b = Instance.new("TextButton")
	b.AutoButtonColor = false
	b.BackgroundColor3 = Theme.Colors.Accent
	b.TextColor3 = Theme.Colors.AccentText
	b.FontFace = Theme.FontBold
	b.TextSize = Theme.TextSize
	b.Text = text
	b.BorderSizePixel = 0
	for k, v in props do
		(b :: any)[k] = v
	end
	corner(b)
	stroke(b, Theme.Colors.Stroke)
	local base = b.BackgroundColor3
	b.MouseEnter:Connect(function()
		TweenService:Create(b, UI.tweenInfo(0.6), { BackgroundColor3 = base:Lerp(Color3.new(1, 1, 1), 0.12) }):Play()
	end)
	b.MouseLeave:Connect(function()
		TweenService:Create(b, UI.tweenInfo(0.6), { BackgroundColor3 = base }):Play()
	end)
	b.Activated:Connect(function()
		UI.pop(b)
		onClick()
	end)
	b.Parent = parent
	return b
end

function UI.list(parent: Instance, padding: number?): UIListLayout
	local l = Instance.new("UIListLayout")
	l.Padding = UDim.new(0, padding or 8)
	l.SortOrder = Enum.SortOrder.LayoutOrder
	l.Parent = parent
	return l
end

function UI.pad(parent: Instance, px: number)
	local p = Instance.new("UIPadding")
	p.PaddingTop = UDim.new(0, px)
	p.PaddingBottom = UDim.new(0, px)
	p.PaddingLeft = UDim.new(0, px)
	p.PaddingRight = UDim.new(0, px)
	p.Parent = parent
end

function UI.rarityColor(rarity: string): Color3
	return Theme.Rarity[rarity] or Theme.Colors.Text
end

return UI
