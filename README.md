# QuickCheck

Light safety checks for Discord on **phone** (Vendetta-family mods: Distra, Kettu, Revenge, ...). No API keys needed.

- **`/invite link:<invite>`**: check a Discord invite before joining: server age, member count, verification level, badges, who made the invite, and warnings for brand-new servers, scam words or dead invites. It never joins the server.
- **`/link url:<link>`**: check a link against the FishFish scam database, and warn about look-alike domains (`dlscord`, `steamcornmunity`...), disguised letters, link shorteners, raw IP addresses and risky domain endings. Set `follow` to true to also see where the link redirects (this visits the link).
- **`/userage id:<user id>`**: see how old an account is, worked out from the ID on your phone.

Results are shown **only to you** ("Only you can see this"). Nothing is posted to the channel.

## Install on phone

1. Open Discord, then **Settings → Plugins**.
2. Tap **+** (add plugin).
3. Paste this link and confirm:
   ```
   https://raw.githubusercontent.com/YogurtEffect/QuickCheck/main/dist/QuickCheck/
   ```
4. Make sure **QuickCheck** is switched on. You should see "QuickCheck loaded: /invite /link /userage ready".

To get a user ID for `/userage`, turn on **Developer Mode** (Settings → Advanced), then long-press a user → **Copy User ID**.

## Privacy

- `/invite` asks Discord's own public invite API about the invite.
- `/link` sends the link's domain to [FishFish](https://fishfish.gg) to check it. With `follow`, the link itself is opened (fetched, nothing is run).
- `/userage` sends nothing anywhere.

## For developers

Source is in `plugins/QuickCheck`. To rebuild:

```
npm install
npm run build
```

Output goes to `dist/QuickCheck/`. Commit it after building so the install link stays up to date.
