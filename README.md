# Miruro

An unofficial remote-first client for Samsung TVs running TizenBrew. It uses Miruro's live pages, branding and embedded player. No video files, credentials or artwork are bundled.

## Install on the TV

1. Open **TizenBrew** and select **Module Manager** (the archive box in the top navigation).
2. Choose **Add GitHub Module**.
3. Type `loudensachs/miruro-tizen` and finish with **Done**. Leave the input to save it. Do not include a GitHub URL or the gh/ prefix.
4. Return to TizenBrew Home and open **Miruro**. If missing, fully close and reopen TizenBrew.

This is a TizenBrew site modification like TizenTube. The ZIP is a source backup. It cannot be installed as a WGT. No computer needs to stay running. The installed module uses the TV's internet connection.

## Update to 1.3.2

Fully close and reopen TizenBrew and check the version beside Miruro. If you installed a pinned name such as `loudensachs/miruro-tizen@v1.2.0`, remove that entry in Module Manager and add `loudensachs/miruro-tizen@v1.3.2`.

### Playback in 1.3.0

- An episode starts by itself. OK pauses and resumes.
- **Up** opens audio, server and playback mode. **Down** opens the episode picker. Back closes either.
- **Auto** starts with the site's web player and tries the TV decoder if that fails, then up to two other servers. It remembers which one worked. **Web player** and **TV decoder** set which is tried first.
- **Left / Right** moves the seek marker in 10-second steps.

### If playback fails

On a TV the module asks once per playback mode whether you can see and hear the video. **No picture** or **No sound** tries the next mode.

The diagnostics screen opens by itself after the automatic attempts, usually within about a minute. To open it sooner, press **Up**, go to the bottom row and select **Diagnostics**. One photo of that screen shows the TV software version, codec support, every attempt and the player's own events. It contains no links, cookies or account data. **Site controls** on that screen shows or hides the original player interface.

### Ads that take over the screen

The site and its player load ad scripts. A TV has no tabs, so their popups would replace the app. The module refuses popups and jumps to other sites, and returns to the episode if one still gets through. It does not remove ads inside the page.

### Robot checks

If a page asks you to type an answer to prove you are not a robot, 1.3.1 shows a number pad for the remote and names the site that is asking. You read the question and enter the answer yourself. If the site is not Miruro or its player it may be an ad, and the pad offers to leave the page.

### Search and navigation

- Move across the posters on Home to preview a title. Each row remembers where you left it.
- Open Search and enter two or more letters to see live suggestions. For example, try “From” to find *From the New World* and *Uncle from Another World*. Direct title matches appear ahead of alternate names.
- Move right past the keyboard to choose a suggestion. Move left from the first poster to return to the keys. **View all results** opens a full grid. Select **Load more** at the bottom to request another batch when available.
- Home, search results and details now share a single page. Back restores your selection. Playback still opens the dedicated watch page.
- Search uses the Miruro catalog and can also surface matching titles in your library and viewing history. Results depend on the current site and its availability.

## Remote

| Screen | Controls |
| --- | --- |
| Home | Move up for navigation. Move down for title rows. Select Details or a poster for the title page. |
| Search | Choose letters with the arrows and OK. Select View all results on the bottom row or press the dedicated Play key to submit. With a physical keyboard, type the title and press Enter. |
| Title | Watch or resume, open Episodes, toggle My List, or read the synopsis. |
| Video | OK toggles playback. Left and right seek 10 seconds. Rewind and fast forward seek 30 seconds. |
| Episode picker | Down opens the episode grid. For long series, select a numbered range above the grid. Use OK on an episode to open it. |
| Audio and captions | Press Up during playback to choose the audio, server, playback mode, available captions or automatic next episode. Settings changes the default audio preference. |
| Back | Close the controls or go back one screen. From Home, move to the top and press Back to see the exit prompt. |
| Optional color keys | Red opens Home, green toggles a focused poster in My List, yellow opens Search, blue opens My List. |

## Compatibility and privacy

The TizenBrew 2.0.5 module loader and menu click handler were tested locally with simulated TV input. Desktop Chrome tests covered arrow-key input, live title matches, delayed search responses, pagination, Back navigation, saving a title, playback, seeking and resume. Playback in 1.3.0 has been tested only in desktop Chrome with emulated TV conditions. It has not been confirmed on Samsung hardware. The TV browser must support the current Miruro site, web components and the embedded player's codecs. Older Tizen versions may fail even when TizenTube works.

The module currently targets [www.miruro.cx](https://www.miruro.cx/) as listed by [Miruro](https://miruro.com/). If the domain, page layout or player changes, the module may need an update. Search and recommendations reflect the titles loaded by the current page. Playback controls and progress depend on TizenBrew also injecting into a supported strm.cx or megaplay.buzz frame. If unavailable, the module uses the site player's own play, pause and seek methods where they exist. Subtitles may be part of the picture, and dubbed audio is not available for every episode. Auto next depends on the player reporting the end of the episode and may require OK to start.

My List, recent positions and settings are stored in the TV browser under the Miruro origin. They are separate from the site's account features. Settings can clear the module's viewing history. Clearing site data or changing domains can reset all local lists. The client has no separate analytics or backend. Miruro, its player and their normal network requests still run.

## Module files

[Module format](https://github.com/reisxd/TizenBrew/blob/main/docs/MODULES.md) · [TizenBrew](https://github.com/reisxd/TizenBrew) · [TizenTube](https://github.com/reisxd/TizenTube)

The complete module consists of package.json and miruro.js. No build step is required. Run `node --check miruro.js` to check syntax. For a desktop smoke test, use Chrome with Playwright's page.addInitScript on miruro.js before loading the manifest websiteURL. Use arrows, Enter and Escape.

`node tests/tv.cjs <scenario> [sub|dub]` runs the module in desktop Chrome under emulated TV conditions (needs Playwright). Scenarios: `normal`, `select`, `native`, `hang`, `nomse`, `broken`, `nobridge`. Passing them does not prove playback on a TV.
