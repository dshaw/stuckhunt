-- Stuck Hunt — Rex floating-layer integration
--
-- Add to ~/.config/rex/init.lua:
--   dofile(os.getenv("HOME") .. "/path/to/stuckhunt/rex/stuckhunt.lua").register()
--
-- Override any option by passing a table to register(), e.g.:
--   dofile(os.getenv("HOME") .. "/src/stuckhunt/rex/stuckhunt.lua").register {
--     key = "shift+cmd+d",
--     dry_run = false,
--     grid = 3,
--   }
--
-- Then validate & reload Rex config:
--   rex config check && rex config reload

local M = {}

local function detect_default_bin()
  local env_bin = os.getenv("STUCKHUNT_BIN")
  if env_bin and env_bin ~= "" then
    return env_bin
  end
  local info = debug and debug.getinfo and debug.getinfo(1, "S")
  local src = info and info.source
  if src and src:sub(1, 1) == "@" then
    local path = src:sub(2)
    -- Git checkout: <repo>/rex/stuckhunt.lua -> <repo>/bin/stuckhunt
    local repo_dir = path:match("^(.*)/rex/stuckhunt%.lua$")
    if repo_dir then
      return repo_dir .. "/bin/stuckhunt"
    end
    -- Homebrew pkgshare: <prefix>/share/stuckhunt/stuckhunt.lua -> <prefix>/bin/stuckhunt
    local brew_prefix = path:match("^(.*)/share/stuckhunt/stuckhunt%.lua$")
    if brew_prefix then
      return brew_prefix .. "/bin/stuckhunt"
    end
  end
  return "stuckhunt"
end

M.options = {
  key = "shift+cmd+d", -- Keybinding to open Stuck Hunt; false to bind nothing
  bin = detect_default_bin(),
  bounds = { 0.04, 0.04, 0.92, 0.92 }, -- Floating layer [x, y, w, h]
  dry_run = false,
  grid = 3, -- 1, 2, 3, or 4 (1x1, 2x2, 3x3, 4x4)
  mute = false,
}

local function call(method, args)
  local result, err = rex.call(method, args or {})
  if not result then error(err, 0) end
  return result
end

local function build_command(extra_args)
  local cmd = { M.options.bin }
  if M.options.grid then
    cmd[#cmd + 1] = "--grid"
    cmd[#cmd + 1] = tostring(M.options.grid)
  end
  if M.options.mute then
    cmd[#cmd + 1] = "--mute"
  end
  if M.options.dry_run then
    cmd[#cmd + 1] = "--dry-run"
  end
  if extra_args then
    for _, arg in ipairs(extra_args) do
      cmd[#cmd + 1] = arg
    end
  end
  return cmd
end

function M.open(ctx, extra_args)
  local session_id = ctx and ctx.session_id
  if not session_id then
    error("Stuck Hunt requires an active Rex session", 0)
  end

  return call("session.new_layer", {
    session_id = session_id,
    bounds = M.options.bounds,
    focus = true,
    layout = rex.layout.block {
      flavor = "com.superlogical.terminal.shell",
      label = "Stuck Hunt",
      options = {
        command = build_command(extra_args),
      },
    },
  })
end

function M.register(options)
  for key, value in pairs(options or {}) do
    M.options[key] = value
  end

  rex.action {
    name = "stuckhunt",
    title = "Stuck Hunt (N-up Session Cleanup)",
    description = "Open an N-up Rex session viewer with Duck Hunt kill animations.",
    category = "Session",
    keywords = "stuck hunt duck cleanup sessions grid kill",
    run = function(ctx)
      return M.open(ctx)
    end,
  }

  rex.action {
    name = "stuckhunt_dry_run",
    title = "Stuck Hunt — Dry-Run Practice",
    description = "Practice hunting stale Rex sessions without killing anything.",
    category = "Session",
    keywords = "stuck hunt duck practice dry run sessions",
    run = function(ctx)
      return M.open(ctx, { "--dry-run" })
    end,
  }

  if M.options.key then
    rex.bind(M.options.key, "stuckhunt")
  end
end

return M
