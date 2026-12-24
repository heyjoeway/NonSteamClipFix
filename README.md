# Non-Steam Clip Fix (Decky plugin)

Makes Steam's save clip shortcut work in non-Steam games.

In Gaming Mode, Steam's "save clip" button shortcut silently does nothing in games you've
added to Steam yourself ([steam-for-linux#11523](https://github.com/ValveSoftware/steam-for-linux/issues/11523),
[#14042](https://github.com/ValveSoftware/steam-for-linux/issues/14042)). Steam cuts the
game's ID short, then can't find the game. This plugin notices and saves the clip with the
right ID.

- Uses the shortcut you already have. There's nothing to rebind.
- Saves normal Steam clips. Steam still does all the recording.
- Leaves regular Steam games alone, and only acts when Steam's own attempt fails.

## Requirements

- [Decky Loader](https://decky.xyz)
- Steam's background recording turned on (Settings → Game Recording)

Tested on Bazzite with the 2026 Steam Controller. It should work with any controller and on
SteamOS, but that hasn't been tested yet.

## Installation

1. In Decky's settings, turn on Developer Mode under General.
2. Under Developer, enter this address in Install Plugin from URL and select Install:

   ```
   https://github.com/heyjoeway/NonSteamClipFix/releases/latest/download/non-steam-clip-fix.zip
   ```

When there's a new version, an update button appears in the plugin's panel. Decky's own update
check and Reinstall button only cover plugins from its store. Installing from the same address
again also gets the newest release.

You can also download the ZIP from the
[Releases page](https://github.com/heyjoeway/NonSteamClipFix/releases) and use Install Plugin
from ZIP File.

## Usage

Press your save clip shortcut in a non-Steam game. A message confirms the clip after a few
seconds, because Steam has to finish writing the newest footage first. The clip length
comes from Steam's own Game Recording settings. You can also save a clip without the shortcut
from the plugin's panel.

Steam records one game at a time. With several open, only the one being recorded can be clipped.

## How it works

The backend watches Steam's `streaming_log.txt` for a clip request that fails with "is not
running". The frontend finds the matching recording and saves it through the same function
Steam's recording panel uses. These are Steam internals, so a Steam update could break it.

## Building

Needs Node.js, pnpm and zip. Run `./build-zip.sh`, which creates `out/non-steam-clip-fix.zip`.

## Releasing

Every push to `main` that changes the plugin publishes a release with the next patch version
(1.0.0, 1.0.1, and so on). For a bigger jump, set `version` in `package.json` to the version
you want. Changes to only the docs or workflow don't publish anything.
