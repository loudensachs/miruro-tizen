# Miruro

An unofficial remote-first client for Samsung TVs running TizenBrew. It uses Miruro's live pages, branding and embedded player. No video files, credentials or artwork are bundled.

## Install on the TV

1. Open **TizenBrew** and select **Module Manager** (the archive box in the top navigation).
2. Choose **Add GitHub Module**.
3. Type `loudensachs/miruro-tizen` and finish with **Done**. Leave the input to save it. Do not include a GitHub URL or the gh/ prefix.
4. Return to TizenBrew Home and open **Miruro**. If missing, fully close and reopen TizenBrew.

This is a TizenBrew site modification like TizenTube. The ZIP is a source backup. It cannot be installed as a WGT. No computer needs to stay running. The installed module uses the TV's internet connection.

## If selecting Miruro leaves you on the TizenBrew menu

Version 1.0.1 fixes the launch problem in 1.0.0. Fully close and reopen TizenBrew to refresh the module list. Check the version next to Miruro on the home screen.

If you still see 1.0.0, open Module Manager and select the old Miruro entry to remove it. Choose **Add GitHub Module** and enter `loudensachs/miruro-tizen@v1.0.1`. Select **Done**, return to Home and open **Miruro (1.0.1)**. This pins the module to that release. Use the unversioned name above for future updates.

## Remote

| Screen | Controls |
| --- | --- |
| Home | Move up for navigation. Move down for title rows. Select Details or a poster for the title page. |
| Search | Choose letters with the arrows and OK. Use Search on the bottom row or the dedicated Play key to submit. |
| Title | Watch or resume, open Episodes, toggle My List, or read the synopsis. |
| Video | OK toggles playback. Left and right seek 10 seconds. Rewind and fast forward seek 30 seconds. Press OK if playback does not start. |
| Episode picker | Down opens the episode grid. Up from playback opens the control row. For long series, select a numbered range above the grid. Use OK on an episode to open it. |
| Audio and captions | Open the control row to try sub or dub, cycle available text tracks, or toggle automatic next episode. Settings changes the default audio preference. |
| Back | Close the controls or go back one screen. From Home, move to the top and press Back to see the exit prompt. |
| Optional color keys | Red opens Home, green toggles a focused poster in My List, yellow opens Search, blue opens My List. |

## Compatibility and privacy

The TizenBrew 2.0.5 module loader and menu click handler were tested locally with simulated TV input. The updated launch path was tested in desktop Chrome by running the module after the live site loaded and opening a title. Earlier Chrome tests covered search, saving a title, playback, seeking, resume and episode ranges. Physical Samsung hardware has not been tested. The TV browser must support the current Miruro site, web components and the embedded player's codecs. Older Tizen versions may fail even when TizenTube works.

The module currently targets [www.miruro.cx](https://www.miruro.cx/) as listed by [Miruro](https://miruro.com/). If the domain, page layout or player changes, the module may need an update. Search and recommendations reflect the titles loaded by the current page. Playback controls and progress depend on TizenBrew also injecting into the strm.cx frame. If unavailable, basic keyboard shortcuts are attempted. Subtitles may be part of the picture, and dubbed audio is not available for every episode. Auto next depends on the player reporting the end of the episode and may require OK to start.

My List, recent positions and settings are stored in the TV browser under the Miruro origin. They are separate from the site's account features. Settings can clear the module's viewing history. Clearing site data or changing domains can reset all local lists. The client has no separate analytics or backend. Miruro, its player and their normal network requests still run.

## Module files

[Module format](https://github.com/reisxd/TizenBrew/blob/main/docs/MODULES.md) · [TizenBrew](https://github.com/reisxd/TizenBrew) · [TizenTube](https://github.com/reisxd/TizenTube)

The complete module consists of package.json and miruro.js. No build step is required. Run `node --check miruro.js` to check syntax. For a desktop smoke test, use Chrome with Playwright's page.addInitScript on miruro.js before loading the manifest websiteURL. Use arrows, Enter and Escape.
