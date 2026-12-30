<a href="./README.md" title="切换到中文"><img align="right" src="./docs/chinese.svg" width="158" height="40" alt="切换到中文"></a>

# <img src="./public/spun.svg" width="34" height="34" align="absmiddle" alt=""> Spun

Spun is a listening journal you can browse by album cover. Write a review of the whole record, or leave a note beside the track you keep coming back to. Revisit your collection in release order or follow the order in which you finished listening.

**[Open Spun in English ↗](https://biiiiiigbun.github.io/Spun/?lang=en)** · Works on desktop, iPhone, and iPad. No sign-in required to get started.

Use the language button next to the Spun logo to switch between English and Chinese. Your browser remembers your choice. Album titles, reviews, and track notes stay in their original language.

## Log your first album

1. Select **Log an album** in the top right. Search by album title, artist, or both. Check the release date and track count to find the right edition. Review the track list and select **Add album**.
2. Select the center cover and choose **Album review**. Select a track title or its speech bubble to write a note. When you reopen the album, the review and track notes appear together.
3. Rate the album and its tracks independently. Select the fourth star for four stars, then select it again for three and a half. To remove a rating, open the review or note and select **Clear rating**. Choose **Mark as finished** to record today’s date, or pick an earlier date.

When your timeline is empty, Spun displays **iTunes picks**. Browsing leaves your journal unchanged. Select **Log this album** or give it a rating to add it to your timeline.

### Find a specific edition

Spun searches albums, song credits, and artist catalogs in your selected iTunes region. If there are no matches, it checks the US and UK catalogs. If the track list is missing, Spun looks up the same album ID in other regions and shows where it found the tracks.

You can also select **Enter manually**. Enter a year or the full release date, then type one track per line. Leave a blank line between discs.

Enter an HTTPS cover URL or select **Upload image** to choose a JPEG, PNG, or WebP from your photos or files. Images can be up to 20 MB and 50 megapixels. Spun converts them to JPEG on your device, preserving the aspect ratio and limiting the longest edge to 1,000 pixels and the file to 256 KiB. For an existing entry, open its details and select **Edit cover** to add, replace, or remove the image.

## Browse your timeline

Swipe across the covers or the space around them to browse in Cover Flow. On desktop, you can also use a trackpad, the arrow keys, or the slider at the bottom.

- **Select a side cover** to bring it to the center. Select the center cover to open the album details. Click or tap outside the panel to return.
- Select **Released**, **Added**, or **Finished** to change the sort order and the date above each cover. Albums appear from oldest to newest, with undated entries last. **Added** uses your device’s time zone.
- Open **My albums** at the bottom left to search for a title, artist, or phrase from a review or track note. Select an excerpt to jump to the highlighted text.
- Combine listening status, album rating (including half stars and unrated albums), and year finished. Selecting **Unfinished** clears the year. **Clear all** resets the search and filters.

## Storage and sync

Open Spun online once to cache the page and download covers in the background. Select the cloud icon to check whether the covers are ready. If you add Spun to your home screen, open it from there once while online. You can then reopen Spun offline, browse cached covers, search your notes, enter albums manually, and edit your journal. iTunes searches and GitHub sync require an internet connection.

Spun keeps the last synced snapshot and any pending changes in IndexedDB in this browser. It shows your local entries immediately and syncs in the background when GitHub is connected. Offline edits sync when the connection returns. Reconnect GitHub if the browser no longer has your token.

The hosted app saves album details, tracks, ratings, reviews, notes, and cover URLs or compressed images to `data/albums.json` in the private repository `BiiiiiigBun/Spun-data`. Sync requires read and write access to that repository.

1. Select the cloud icon in the top right, then **Create a token on GitHub**.
2. Choose **Only select repositories** and select only **Spun-data**. Set **Contents** to **Read and write** and select **Generate token**.
3. Paste the token into Spun and select **Connect and sync**. Connect each device separately.

By default, Spun keeps your token for the current browser session. **Remember this token on this device** saves it in localStorage. Use this option only on a trusted device. You can reconnect with a new token when yours expires.

The album snapshot and covers stay on this device even if you leave **Remember this token on this device** unchecked. Once the cloud button says **Synced**, select **Disconnect** to clear the token, snapshot, and cached covers. After a session ends, you can also select **Clear local snapshot and cached covers** in the sync dialog. Clearing browser site data deletes any unsynced entries.

If two devices edit the same review, select the cloud icon to choose which version to keep.

<details>
<summary><strong>Run Spun locally</strong></summary>

With Node.js 24 installed, run these commands from the repository root.

```sh
cd 时间线专辑记录
npm ci
npm run dev
```

- `npm test` checks date formatting, sorting, half-star ratings, search, filters, and cover formats.
- `npm run test:live` uses live iTunes data to check search, track lists, and merging changes across devices.
- `npm run build` checks TypeScript and builds the site.
- `npm run preview` serves the build locally. Keep it running and use another terminal to run `npm run test:browser`, `npm run test:touch`, and `npm run test:offline` in Chrome. These check browser and touch interactions, snapshot recovery, cover uploads, and offline launch. To use WebKit, install Playwright’s WebKit browser and prefix each test command with `WEBKIT=1`. The service worker runs only in production builds.

Pushing changes to this project on `main` runs the unit tests in GitHub Actions and publishes `dist` to GitHub Pages.

To sync your own copy with a different private repository, create `data/albums.json` on its `main` branch with the initial contents `{"version":1,"albums":[]}`. Update the repository URL in [github.ts](./src/github.ts) and the token creation link and repository names in [Account.tsx](./src/Account.tsx).

</details>
