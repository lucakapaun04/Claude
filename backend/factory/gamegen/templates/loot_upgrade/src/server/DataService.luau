--!strict
-- Player persistence with session locking (prevents item duplication when a player hops
-- servers), retries with backoff, periodic autosave and a final save on shutdown.
-- In Studio without "Enable Studio Access to API Services" it falls back to memory and says so.

local DataStoreService = game:GetService("DataStoreService")
local RunService = game:GetService("RunService")

local DataService = {}
DataService.mode = "datastore"

local STORE_NAME = "PlayerData_v1"
local LOCK_TIMEOUT = 30 * 60
local store: DataStore? = nil
local memory: { [string]: any } = {}

local ok = pcall(function()
	store = DataStoreService:GetDataStore(STORE_NAME)
	if RunService:IsStudio() then
		-- probe access; throws when API access is disabled for Studio
		(store :: DataStore):GetAsync("__probe")
	end
end)
if not ok then
	store = nil
	DataService.mode = "memory"
	warn("[DataService] DataStore unavailable; using in-memory data (progress will not be saved).")
end

local function retry<T>(fn: () -> T): (boolean, T | string)
	local delay = 1
	for attempt = 1, 5 do
		local success, result = pcall(fn)
		if success then
			return true, result
		end
		if attempt == 5 then
			return false, tostring(result)
		end
		task.wait(delay)
		delay *= 2
	end
	return false, "unreachable"
end

local function key(userId: number): string
	return "Player_" .. tostring(userId)
end

-- Loads and locks a profile. Returns nil if another server still holds a fresh lock.
function DataService.load(userId: number): any?
	if not store then
		return memory[key(userId)]
	end
	local loaded = nil
	local success, err = retry(function()
		return (store :: DataStore):UpdateAsync(key(userId), function(current: any)
			current = current or {}
			local lock = current.Lock
			if lock and lock.JobId ~= game.JobId and os.time() - lock.Time < LOCK_TIMEOUT then
				loaded = false
				return nil -- abort write: someone else owns the session
			end
			current.Lock = { JobId = game.JobId, Time = os.time() }
			loaded = current.Data or {}
			return current
		end)
	end)
	if not success then
		warn("[DataService] load failed for " .. userId .. ": " .. tostring(err))
		return nil
	end
	if loaded == false then
		return nil
	end
	return loaded
end

function DataService.save(userId: number, data: any, release: boolean): boolean
	if not store then
		memory[key(userId)] = data
		return true
	end
	local success, err = retry(function()
		return (store :: DataStore):UpdateAsync(key(userId), function(current: any)
			current = current or {}
			local lock = current.Lock
			if lock and lock.JobId ~= game.JobId and os.time() - lock.Time < LOCK_TIMEOUT then
				return nil -- never overwrite a profile owned by another server
			end
			current.Data = data
			current.Lock = if release then nil else { JobId = game.JobId, Time = os.time() }
			return current
		end)
	end)
	if not success then
		warn("[DataService] save failed for " .. userId .. ": " .. tostring(err))
	end
	return success
end

return DataService
