<a href="./README.md" title="切换到中文"><img align="right" src="./.github/assets/chinese.svg" width="158" height="40" alt="切换到中文"></a>

# <img src="./时间线专辑记录/public/spun.svg" width="34" height="34" align="absmiddle" alt=""> Spun

Spun is a listening journal you can browse by album cover. Write a review of the whole record, or leave a note beside the track you keep coming back to. Revisit your collection in release order or follow the order in which you finished listening.

**[Open Spun ↗](https://biiiiiigbun.github.io/Spun/)** · Works on desktop, iPhone, and iPad. No sign-in required to get started. The app interface is in Chinese.

## Log your first album

1. Select **记录新专辑** (Log an album) in the top right. Search by album title, artist, or both. Use the release date to tell editions apart, check the track list, and select **添加专辑** (Add album). You can also choose **手动填写** (Enter manually).
2. Select the center cover and choose **专辑点评** (Album review). Select a track title or its speech bubble to write a note. When you reopen the album, the review and track notes appear together.
3. Rate the album and its tracks independently. Select the fourth star for four stars, then select it again for three and a half. Choose **标记听完** (Mark as finished) to record today’s date, or pick an earlier date.

When your timeline is empty, Spun displays **iTunes 精选** (iTunes picks). Browsing leaves your journal unchanged. Select **记录这张专辑** (Log this album) or give it a rating to add it to your timeline.

## Browse your timeline

Swipe across the covers or the space around them to browse in Cover Flow. On desktop, you can also use a trackpad, the arrow keys, or the slider at the bottom.

- **Select a side cover** to bring it to the center. Select the center cover to open the album details. Click or tap outside the panel to return.
- **Choose a date** to sort by release (**发行时间**), addition (**添加时间**), or completion (**听完时间**). The date above the cover changes with the sort order. Albums appear from oldest to newest, with undated entries last.
- **Find a record** by opening **我的专辑** (My albums) at the bottom left and searching by title or artist.

## Storage and sync

Until you connect GitHub, your entries stay in the current browser. Clearing site data deletes any unsynced entries.

The hosted app syncs to `data/albums.json` in the private repository `BiiiiiigBun/Spun-data`. Sync requires read and write access to that repository. Use the cloud icon in the top right to connect each device. If two devices edit the same review, you can choose which version to keep.

<details>
<summary><strong>Run Spun locally</strong></summary>

With Node.js 24 installed, run these commands from the repository root.

```sh
cd 时间线专辑记录
npm ci
npm run dev
```

Run `npm test` for unit tests and `npm run build` to check TypeScript and build the site. The [project directory](./时间线专辑记录/) contains the source code and additional test commands.

To sync your own copy with a different private repository, create `data/albums.json` on its `main` branch with the initial contents `{"version":1,"albums":[]}`. Update the repository URL in [github.ts](./时间线专辑记录/src/github.ts) and the token creation link and repository names in [Account.tsx](./时间线专辑记录/src/Account.tsx).

</details>
