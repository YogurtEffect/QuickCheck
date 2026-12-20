# QuickCheck

Light safety and moderator tools for Discord on **phone** (Vendetta-family mods: Distra, Kettu, Revenge, ...), plus a **Copy Text** fix on **PC** (Equicord / Equibop). No API keys needed.

Most of QuickCheck brings things you can already do on PC to your phone. The PC column says where to find the same thing on PC.

| Feature | Phone (QuickCheck) | PC |
|---|---|---|
| Check Link / Check Invite | ✅ long-press menu | [vAnalyzer](https://github.com/nay-cat/vAnalyzer) plugin (checks links and invites automatically) |
| `/perms` | ✅ | PermissionsViewer plugin (built into Equicord / Vencord) |
| Copy Text on AutoMod and embed messages | ✅ long-press menu | ✅ QuickCheck PC (right-click menu) |
| Copy User ID | ✅ long-press menu | Built into Discord: turn on **Developer Mode** (Settings → Advanced), then right-click a name → **Copy User ID** |
| Jump to Moment (AutoMod alerts) | ✅ long-press menu | Built into Discord: AutoMod alerts have a "jump to surrounding" option on PC |

### Long-press buttons

Long-press a message and QuickCheck adds buttons to the menu, **only when they apply**. They also work on AutoMod alerts, using the blocked message's text.

- **Check Link** (shows up when the message has a link): checks each link (up to 5) against the FishFish scam database, and warns about:
  - **disguised links** that show one site but go to another (`[discord.com](scam-site.xyz)`)
  - look-alike domains (`dlscord`, `steamcornmunity`...), disguised letters, raw IP addresses and risky domain endings
  - **link shorteners** (bit.ly and others): QuickCheck opens these to see where they really go, then checks that site. Other links are never opened.
- **Check Invite** (shows up when the message has a Discord invite): server age, member count, verification level, badges, who made the invite, and warnings for brand-new servers, scam words, dead invites, and servers pretending to be Discord, Nitro, Steam, Roblox or Epic Games (also disguised spellings like `Dlscord`). It never joins the server.
- **Copy Text** (shows up on AutoMod alerts and embed-only messages): Discord hides its Copy Text option there, so QuickCheck puts one back in the same spot as Discord's own (phone: top of the block with Mark Unread; PC: the section with Pin / Bookmark). On AutoMod alerts it copies just the blocked message, not the rule info.
- **Copy User ID** (every message with a sender, next to Discord's Copy Message ID): copies the sender's user ID, like right-clicking a name on PC. On AutoMod alerts it's the person who got flagged. The message says whose ID was copied.
- **Jump to Moment** (AutoMod alerts): opens the channel where it happened, at that moment, so you can see what was said around it. (A blocked message was never posted, so there's nothing to jump *to*; for alerts that only flagged a message, it jumps to that message.)

You can also **long-press a link itself**: **Check Link** or **Check Invite** appears at the top of Discord's "Link Options" menu.

### `/perms user:<@name or user ID>`

See what a member can do **in the channel you're in**: moderator powers (ban, kick, timeout, delete messages, manage roles, ...) and channel basics (see, send, links, files, reactions), with where each one comes from: a role, or a setting on this channel. It also shows if they're the owner, an Administrator, or timed out. Type `@name` or paste a user ID.

Results are shown **only to you** ("Only you can see this"). Nothing is posted to the channel.

## Install on phone

1. Open Discord, then **Settings → Plugins**.
2. Tap **+** (add plugin).
3. Paste this link and confirm:
   ```
   https://raw.githubusercontent.com/YogurtEffect/QuickCheck/main/dist/QuickCheck/
   ```
4. Make sure **QuickCheck** is switched on. You should see "QuickCheck loaded: /perms + menu buttons ready".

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
- **PC:** download [`pc/update-pc-plugins.bat`](pc/update-pc-plugins.bat) and [`pc/update-pc-plugins.ps1`](pc/update-pc-plugins.ps1) into the same folder and double-click the `.bat`. It downloads the newest PC versions of **QuickCheck and [QuickChat](https://github.com/YogurtEffect/QuickChat)**, backs up your current ones, rebuilds Equicord, and tells you what to do next (usually: press **Ctrl+R** in Discord). If Equicord isn't in your user folder (`%USERPROFILE%\Equicord`), run `update-pc-plugins.ps1 -EquicordPath "C:\path\to\Equicord"` instead.
  - Or by hand: copy the new `pc/quickCheck` over the old one, run the build again, then press **Ctrl+R** in Discord.

## Privacy

- Check Invite asks Discord's own public invite API about the invite.
- Check Link sends the link's domain to [FishFish](https://fishfish.gg) to check it. Shortened links are opened (fetched, nothing is run) to see where they go.
- `/perms` uses only what your Discord app already knows. Nothing is sent anywhere.
- Copy Text only copies to your clipboard. Nothing is sent anywhere.

## For developers

- Phone source: `plugins/QuickCheck`. Rebuild with `npm install` then `npm run build`. Output goes to `dist/QuickCheck/`; commit it after building so the install link stays up to date.
- PC source: `pc/quickCheck` (a copy of the live plugin in `Equicord/src/userplugins/quickCheck`; keep them the same).
