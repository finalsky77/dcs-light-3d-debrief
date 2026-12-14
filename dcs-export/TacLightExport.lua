-- TacLightExport.lua
-- Ultra-lightweight, non-blocking DCS World Export.lua logger for VR stutter prevention.
-- Samples at 5 Hz (every 0.2s), buffers in memory, and flushes every 2.0s + on mission stop.

local TacLight = {}

TacLight.SAMPLE_INTERVAL = 0.2  -- 5 Hz
TacLight.FLUSH_INTERVAL  = 2.0  -- flush every 2 seconds

TacLight.lastSampleTime = -1
TacLight.lastFlushTime  = 0
TacLight.buffer         = {}
TacLight.fileHandle     = nil
TacLight.logPath        = nil

local M_TO_FT  = 3.280839895
local MS_TO_KT = 1.943844492
local RAD_TO_DEG = 57.295779513

local function escapeJsonStr(s)
    if not s then return "" end
    s = tostring(s)
    s = s:gsub("\\", "\\\\"):gsub('"', '\\"')
    return s
end

local function formatNum(v, decimals)
    if type(v) ~= "number" or v ~= v then return "0" end
    local fmt = "%." .. tostring(decimals or 2) .. "f"
    return string.format(fmt, v)
end

local function flushBuffer()
    if not TacLight.fileHandle or #TacLight.buffer == 0 then
        return
    end
    local chunk = table.concat(TacLight.buffer, "\n") .. "\n"
    TacLight.fileHandle:write(chunk)
    TacLight.fileHandle:flush()
    TacLight.buffer = {}
end

local function openLogFile()
    local userProfile = os.getenv("USERPROFILE") or "."
    local logDir = userProfile .. "\\Saved Games\\DCS\\Logs"
    local stamp = os.date("%Y%m%d_%H%M%S")
    TacLight.logPath = logDir .. "\\TacLight_" .. stamp .. ".jsonl"

    local f = io.open(TacLight.logPath, "w")
    if not f then
        -- Fallback for DCS.openbeta folder if standard DCS folder doesn't exist
        local openBetaDir = userProfile .. "\\Saved Games\\DCS.openbeta\\Logs"
        TacLight.logPath = openBetaDir .. "\\TacLight_" .. stamp .. ".jsonl"
        f = io.open(TacLight.logPath, "w")
    end
    TacLight.fileHandle = f
end

-- Preserve existing hooks for safe chaining (SRS, Tacview, Helios, etc.)
local prevLuaExportStart          = LuaExportStart
local prevLuaExportAfterNextFrame = LuaExportAfterNextFrame
local prevLuaExportStop           = LuaExportStop

function LuaExportStart()
    if prevLuaExportStart then
        pcall(prevLuaExportStart)
    end
    TacLight.lastSampleTime = -1
    TacLight.lastFlushTime  = 0
    TacLight.buffer         = {}
    openLogFile()
end

function LuaExportAfterNextFrame()
    if prevLuaExportAfterNextFrame then
        pcall(prevLuaExportAfterNextFrame)
    end

    if not TacLight.fileHandle then return end

    local t = LoGetModelTime()
    if not t then return end

    if TacLight.lastSampleTime >= 0 and (t - TacLight.lastSampleTime) < TacLight.SAMPLE_INTERVAL then
        return
    end
    TacLight.lastSampleTime = t

    local selfData = LoGetSelfData()
    if not selfData then return end

    local aircraft = selfData.Name or "UNKNOWN"
    local lat = selfData.LatLongAlt and selfData.LatLongAlt.Lat or 0
    local lon = selfData.LatLongAlt and selfData.LatLongAlt.Long or 0
    local altM = selfData.LatLongAlt and selfData.LatLongAlt.Alt or 0
    local altFt = altM * M_TO_FT

    local iasMs = LoGetIndicatedAirSpeed() or 0
    local tasMs = LoGetTrueAirSpeed() or 0
    local iasKts = iasMs * MS_TO_KT
    local tasKts = tasMs * MS_TO_KT

    local pitch, bank, yaw = LoGetADIPitchBankYaw()
    local pitchDeg   = (pitch or 0) * RAD_TO_DEG
    local bankDeg    = (bank or 0) * RAD_TO_DEG
    local headingDeg = ((selfData.Heading or yaw or 0) * RAD_TO_DEG) % 360

    local accel = LoGetAccelerationUnits()
    local gLoad = (accel and accel.y) or 1.0
    local aoaDeg = LoGetAngleOfAttack() or 0

    local line = string.format(
        '{"t":%s,"aircraft":"%s","lat":%s,"lon":%s,"alt_ft":%s,"ias_kts":%s,"tas_kts":%s,"pitch_deg":%s,"bank_deg":%s,"heading_deg":%s,"g_load":%s,"aoa_deg":%s}',
        formatNum(t, 2),
        escapeJsonStr(aircraft),
        formatNum(lat, 6),
        formatNum(lon, 6),
        formatNum(altFt, 1),
        formatNum(iasKts, 1),
        formatNum(tasKts, 1),
        formatNum(pitchDeg, 2),
        formatNum(bankDeg, 2),
        formatNum(headingDeg, 2),
        formatNum(gLoad, 2),
        formatNum(aoaDeg, 2)
    )

    TacLight.buffer[#TacLight.buffer + 1] = line

    if (t - TacLight.lastFlushTime) >= TacLight.FLUSH_INTERVAL then
        TacLight.lastFlushTime = t
        flushBuffer()
    end
end

function LuaExportStop()
    flushBuffer()
    if TacLight.fileHandle then
        TacLight.fileHandle:close()
        TacLight.fileHandle = nil
    end
    if prevLuaExportStop then
        pcall(prevLuaExportStop)
    end
end
