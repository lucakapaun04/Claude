--!strict
-- Server-authoritative live events. Windows are evaluated against server time (UTC), so every
-- server agrees and clients cannot fake an event. Events only multiply rewards; they never
-- remove or invalidate progress, and expire on their own (no rollback needed for player data).

local LiveEvents = {}

export type Event = {
	Id: string,
	Name: string,
	Kind: string, -- "coin_multiplier" | "luck_multiplier"
	Value: number,
	Weekdays: { number }?, -- os.date wday: 1 = Sunday … 7 = Saturday
	StartUtc: number?, -- unix seconds (one-off window)
	EndUtc: number?,
	StartHourUtc: number?,
	EndHourUtc: number?,
}

local function inWindow(event: Event, now: number): boolean
	if event.StartUtc and event.EndUtc then
		return now >= event.StartUtc and now < event.EndUtc
	end
	if event.Weekdays then
		local t = os.date("!*t", now) :: any
		local dayOk = table.find(event.Weekdays, t.wday) ~= nil
		local startH, endH = event.StartHourUtc or 0, event.EndHourUtc or 24
		return dayOk and t.hour >= startH and t.hour < endH
	end
	return false
end

function LiveEvents.active(config: any, now: number): { Event }
	local out = {}
	for _, event in config.Events or {} do
		if inWindow(event, now) then
			table.insert(out, event)
		end
	end
	return out
end

function LiveEvents.multiplier(config: any, now: number, kind: string): number
	local m = 1
	for _, event in LiveEvents.active(config, now) do
		if event.Kind == kind then
			m *= event.Value
		end
	end
	return m
end

return LiveEvents
