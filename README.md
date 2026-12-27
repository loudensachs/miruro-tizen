# Miruro

An unofficial remote-first client for Samsung TVs running TizenBrew. It uses Miruro's live pages, branding and embedded player. No video files, credentials or artwork are bundled.

## Install on the TV

1. Open **TizenBrew** and select **Module Manager** (the archive box in the top navigation).
2. Choose **Add GitHub Module**.
3. Type `loudensachs/miruro-tizen` and finish with **Done**. Leave the input to save it. Do not include a GitHub URL or the gh/ prefix.
4. Return to TizenBrew Home and open **Miruro**. If missing, fully close and reopen TizenBrew.

This is a TizenBrew site modification like TizenTube. The ZIP is a source backup. It cannot be installed as a WGT. No computer needs to stay running. The installed module uses the TV's internet connection.

## Update to 1.2.0

Fully close and reopen TizenBrew. Check the version beside Miruro. If you previously used a name ending in `@v1.1.0` or another version or still see an older version, select the old Miruro entry in Module Manager to remove it. Use **Add GitHub Module**, enter `loudensachs/miruro-tizen@v1.2.0`, and select **Done**. Return to Home and open **Miruro (1.2.0)**. This pins the module to this release. The unversioned name above follows future updates.

### Playback in 1.2.0

- **Up** opens Playback with focus on the current server. Move left or right and press OK to switch. Move up again to choose Sub or Dub. Miruro supplies these choices for each episode. Changing audio can change the server list.
- **Down** from the video opens the episode picker. Back closes either panel.
- **Left / Right** moves the seek marker in 10-second steps. Repeated presses preview one destination and perform a single seek when you pause or press OK. The lighter part of the timeline shows the buffered range.
- **TV video** asks the embedded player to use native HLS where the browser supports it. **Web player** uses the site's web playback path. Changing mode reloads the episode. The setting is remembered. Some servers also offer quality options.
- The Home banner uses Miruro's title colors, episode counts and scores when available. The TV interface defers offscreen poster loads and caches row positions.

### Black screen or no sound

1. Press **Up** and check the status line at the bottom. The frame count and audio indicator come from the browser when available. They cannot verify the TV panel or speakers.
2. Try another server in the current audio language. For example, select **bee** or **bun** if available. A hard-subbed stream includes captions in the image.
3. If the picture is still black, select the other playback mode. Try **Unmute player** if it appears. This only affects the embedded player.
4. If **Site controls active** appears, TizenBrew has not connected to the embedded player. Try a different server or reload. Resume, player diagnostics and the custom seek bar require the player connection.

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
| Video | OK toggles playback. Left and right seek 10 seconds. Rewind and fast forward seek 30 seconds. Press OK if playback does not start. |
| Episode picker | Down opens the episode grid. For long series, select a numbered range above the grid. Use OK on an episode to open it. |
| Audio and captions | Press Up during playback to choose the audio, server, playback mode, available captions or automatic next episode. Settings changes the default audio preference. |
| Back | Close the controls or go back one screen. From Home, move to the top and press Back to see the exit prompt. |
| Optional color keys | Red opens Home, green toggles a focused poster in My List, yellow opens Search, blue opens My List. |

## Compatibility and privacy

The TizenBrew 2.0.5 module loader and menu click handler were tested locally with simulated TV input. Desktop Chrome tests covered arrow-key input, live title matches, delayed search responses, pagination, Back navigation, saving a title, playback, seeking and resume. Physical Samsung hardware has not been tested. The TV browser must support the current Miruro site, web components and the embedded player's codecs. Older Tizen versions may fail even when TizenTube works.

The module currently targets [www.miruro.cx](https://www.miruro.cx/) as listed by [Miruro](https://miruro.com/). If the domain, page layout or player changes, the module may need an update. Search and recommendations reflect the titles loaded by the current page. Playback controls and progress depend on TizenBrew also injecting into a supported strm.cx or megaplay.buzz frame. If unavailable, basic keyboard shortcuts are attempted. Subtitles may be part of the picture, and dubbed audio is not available for every episode. Auto next depends on the player reporting the end of the episode and may require OK to start.

My List, recent positions and settings are stored in the TV browser under the Miruro origin. They are separate from the site's account features. Settings can clear the module's viewing history. Clearing site data or changing domains can reset all local lists. The client has no separate analytics or backend. Miruro, its player and their normal network requests still run.

## Module files

[Module format](https://github.com/reisxd/TizenBrew/blob/main/docs/MODULES.md) · [TizenBrew](https://github.com/reisxd/TizenBrew) · [TizenTube](https://github.com/reisxd/TizenTube)

The complete module consists of package.json and miruro.js. No build step is required. Run `node --check miruro.js` to check syntax. For a desktop smoke test, use Chrome with Playwright's page.addInitScript on miruro.js before loading the manifest websiteURL. Use arrows, Enter and Escape.
