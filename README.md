# QuickCheck

Light safety checks for Discord on **phone** (Vendetta-family mods: Distra, Kettu, Revenge, ...), plus a **Copy Text** fix on phone and **PC** (Equicord / Equibop). No API keys needed.

| Feature | Phone | PC |
|---|---|---|
| `/invite`, `/link`, `/userage` | ✅ | – |
| Copy Text on AutoMod messages | ✅ (long-press menu) | ✅ (right-click menu) |

- **`/invite link:<invite>`**: check a Discord invite before joining: server age, member count, verification level, badges, who made the invite, and warnings for brand-new servers, scam words or dead invites. It never joins the server.
- **`/link url:<link>`**: check a link against the FishFish scam database, and warn about look-alike domains (`dlscord`, `steamcornmunity`...), disguised letters, link shorteners, raw IP addresses and risky domain endings. Set `follow` to true to also see where the link redirects (this visits the link).
- **`/userage id:<user id>`**: see how old an account is, worked out from the ID on your phone.
- **Copy Text**: Discord hides its Copy Text option on AutoMod alerts (and on messages that are only an embed), so you can't copy their text or links. QuickCheck adds **Copy Text** back to the top of the menu for those messages. On AutoMod alerts it copies just the blocked message, not the rule info.

Command results are shown **only to you** ("Only you can see this"). Nothing is posted to the channel.

## Install on phone

1. Open Discord, then **Settings → Plugins**.
2. Tap **+** (add plugin).
3. Paste this link and confirm:
   ```
   https://raw.githubusercontent.com/YogurtEffect/QuickCheck/main/dist/QuickCheck/
   ```
4. Make sure **QuickCheck** is switched on. You should see "QuickCheck loaded: /invite /link /userage Copy Text button ready".

To get a user ID for `/userage`, turn on **Developer Mode** (Settings → Advanced), then long-press a user → **Copy User ID**.

To use Copy Text, long-press an AutoMod alert and tap **Copy Text** at the top.

## Install on PC (Equicord / Equibop)

The PC version only adds Copy Text (to the right-click menu). Equicord must be built from source, the same way as for [QuickChat](https://github.com/YogurtEffect/QuickChat#step-2b-install-on-pc-equicord--equibop). You need [Node.js](https://nodejs.org), [git](https://git-scm.com) and pnpm (`npm install -g pnpm`).

1. If you don't have Equicord yet:
   ```
   git clone https://github.com/Equicord/Equicord
   cd Equicord
   pnpm install
   ```
2. Copy the `pc/quickCheck` folder from this repo into `Equicord/src/userplugins/`. You should end up with `Equicord/src/userplugins/quickCheck/index.tsx`.
3. Build: `pnpm build` (in Windows PowerShell: `pnpm.cmd build`).
4. **Equibop:** set **Equicord Location** to the `Equicord/dist` folder in Equibop settings, then fully quit Equibop (tray icon → Quit) and open it again. **Regular Discord:** run `pnpm inject` and restart Discord. (This full restart is only needed the first time.)
5. In Discord go to **Settings → Equicord → Plugins**, search for **QuickCheck** and enable it.
6. Right-click an AutoMod alert and choose **Copy Text**.

## Updating

- **Phone:** on QuickCheck's plugin page tap **Check for updates**, then turn the plugin off and on.
- **PC:** copy the new `pc/quickCheck` over the old one, run the build again, then click on Discord and press **Ctrl+R**. No need to quit the app.

## Privacy

- `/invite` asks Discord's own public invite API about the invite.
- `/link` sends the link's domain to [FishFish](https://fishfish.gg) to check it. With `follow`, the link itself is opened (fetched, nothing is run).
- `/userage` sends nothing anywhere.
- Copy Text only copies to your clipboard. Nothing is sent anywhere.

## For developers

- Phone source: `plugins/QuickCheck`. Rebuild with `npm install` then `npm run build`. Output goes to `dist/QuickCheck/`; commit it after building so the install link stays up to date.
- PC source: `pc/quickCheck` (a copy of the live plugin in `Equicord/src/userplugins/quickCheck`; keep them the same).
