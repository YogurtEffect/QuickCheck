// QuickCheck - light safety + mod tools for Vendetta-family mods (Distra, Kettu, Revenge...)
// Long-press menu buttons (only shown when they apply, also on AutoMod alerts):
//   Check Link    ->  FishFish scam database + local look-alike/punycode checks; shorteners are followed
//   Check Invite  ->  server info + warnings, via Discord's public invite API (never joins)
//   Copy Text     ->  on AutoMod / embed-only messages, where Discord hides it
// Command:
//   /perms user:<@name or ID>  ->  what that member can do in the current channel, and why
// No API keys. Results are local-only messages; nothing is posted to the channel.

// Distra APIs are read straight from `vendetta` (see QuickChat for why).
declare const vendetta: any;
const registerCommand = (cmd: any) => vendetta.commands.registerCommand(cmd);
const showToast = (msg: string) => vendetta.ui.toasts.showToast(msg);

function showLocal(channelId: string, content: string) {
    const actions: any = vendetta.metro.findByProps("sendBotMessage", "sendMessage", "receiveMessage");
    if (actions?.sendBotMessage) {
        actions.sendBotMessage(channelId, content);
        return null;
    }
    return { type: 4, data: { content, flags: 64 } };
}

const opt = (args: any[], name: string) => args.find(a => a.name === name)?.value;
const str = (args: any[], name: string) => String(opt(args, name) ?? "").trim();

// ---------- shared helpers ----------

const DISCORD_EPOCH = 1420070400000;
// Snowflake -> creation time. Division keeps millisecond precision without BigInt.
const snowflakeDate = (id: string) => new Date(Math.floor(Number(id) / 4194304) + DISCORD_EPOCH);
const daysSince = (d: Date) => Math.floor((Date.now() - d.getTime()) / 86400000);
const ts = (d: Date) => `<t:${Math.floor(d.getTime() / 1000)}:D>`;
const age = (d: Date) => {
    const days = daysSince(d);
    if (days < 1) return "less than a day old";
    if (days < 60) return `${days} day${days === 1 ? "" : "s"} old`;
    if (days < 730) return `${Math.floor(days / 30)} months old`;
    return `${(days / 365).toFixed(1)} years old`;
};

function wrap(name: string, fn: (args: any[], ctx: any) => Promise<string>) {
    return async (args: any[], ctx: any) => {
        const channelId = ctx.channel.id;
        try {
            return showLocal(channelId, await fn(args, ctx));
        } catch (e: any) {
            return showLocal(channelId, `QuickCheck /${name} failed: ${String(e?.message ?? e)}`);
        }
    };
}

// ---------- /invite ----------

const VERIFICATION = ["None", "Low (verified email)", "Medium (account 5+ min old)", "High (member 10+ min)", "Highest (verified phone)"];
const NICE_FEATURES: Record<string, string> = {
    VERIFIED: "✅ Verified", PARTNERED: "🤝 Partnered", COMMUNITY: "Community",
    DISCOVERABLE: "In Server Discovery", VANITY_URL: "Custom invite link",
};
const SCAM_WORDS = /\b(free\s*nitro|nitro\s*(gift|drop|free)|airdrop|giveaway|claim|reward|crypto|nft|steam\s*gift|robux|free\s*money|cash\s*app|onlyfans|leaks?)\b/i;

const inviteCode = (url: string) => (url.match(/(?:discord(?:app)?\.com\/invite|discord\.gg)\/([\w-]+)/i) ?? [])[1] ?? "";

// Server name copies a big brand ("Discord Nitro Support", "Dlscord Staff", "Steam Rewards")
// and isn't Verified/Partnered. Uses the same look-alike undoing as /link.
const OFFICIAL_CLAIM = /\b(official|support|staff|team|admin|moderators?|help\s*desk|rewards?|gifts?|claim)\b/i;
function brandInName(name: string, features: string[]) {
    if (features.includes("VERIFIED") || features.includes("PARTNERED")) return "";
    const plain = name.toLowerCase().replace(/[^a-z0-9!|]/g, "");
    const b = BRANDS.find(x => plain.includes(x) || deconfuse(plain).includes(deconfuse(x)));
    if (!b) return "";
    const disguised = !plain.includes(b);
    if (disguised) return `Server name imitates "${b}" with a disguised spelling. This is a common scam trick.`;
    if (OFFICIAL_CLAIM.test(name)) return `Server name uses "${b}" and sounds official, but it is NOT an official or verified ${b} server.`;
    return `Server name mentions "${b}" but isn't an official or verified ${b} server (fine for fan servers, but be careful if it offers free stuff).`;
}

async function checkInvite(code: string) {
    const res = await fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true&with_expiration=true`);
    if (res.status === 404) return `🔍 **Invite ${code}**\n⚠️ Invalid or expired invite: it doesn't lead anywhere.`;
    if (!res.ok) return `QuickCheck: Discord returned HTTP ${res.status} for that invite. Try again later.`;
    const inv: any = await res.json();
    const g = inv.guild;
    if (!g) return `🔍 **Invite ${code}**\nThis invite isn't for a server (probably a group DM).`;

    const created = snowflakeDate(g.id);
    const warnings: string[] = [];
    const days = daysSince(created);
    if (days < 30) warnings.push(`Server is very new (${age(created)}). Scam servers are often days old.`);
    const text = `${g.name ?? ""} ${g.description ?? ""}`;
    const scam = text.match(SCAM_WORDS);
    if (scam) warnings.push(`Name/description contains "${scam[0]}", common in scam servers.`);
    const brand = brandInName(g.name ?? "", g.features ?? []);
    if (brand) warnings.push(brand);
    if ((g.nsfw_level ?? 0) >= 1 || g.nsfw) warnings.push("Server is marked NSFW / age-restricted.");
    if (inv.expires_at) warnings.push(`Invite expires ${ts(new Date(inv.expires_at))} (temporary invites are common in scams, but also normal).`);

    const features = (g.features ?? []).map((f: string) => NICE_FEATURES[f]).filter(Boolean);
    const lines = [
        `🔍 **${g.name}**`,
        g.description ? `> ${String(g.description).slice(0, 200).split("\n").join(" ")}` : "",
        `• Created ${ts(created)} (${age(created)})`,
        inv.approximate_member_count != null
            ? `• Members: ${inv.approximate_member_count.toLocaleString()} (${(inv.approximate_presence_count ?? 0).toLocaleString()} online)` : "",
        `• Verification: ${VERIFICATION[g.verification_level] ?? "Unknown"}`,
        features.length ? `• ${features.join(" · ")}` : "",
        inv.inviter ? `• Invite made by ${inv.inviter.global_name ?? inv.inviter.username} (@${inv.inviter.username})` : "",
        `• Server ID: ${g.id}`,
        "",
        warnings.length ? warnings.map(w => `⚠️ ${w}`).join("\n") : "✅ No red flags found. Still be careful with DMs and links from strangers.",
    ];
    return lines.filter((l, i) => l !== "" || i === lines.length - 2).join("\n");
}

// ---------- /link ----------

const OFFICIAL = [
    "discord.com", "discord.gg", "discordapp.com", "discordapp.net", "discord.media", "discord.new", "discord.gift",
    "steampowered.com", "steamcommunity.com", "youtube.com", "youtu.be", "google.com", "github.com", "twitch.tv",
];
const SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "tiny.cc", "ow.ly", "bit.do", "rebrand.ly", "s.id", "t.ly", "v.gd", "shorturl.gg"];
const RISKY_TLDS = ["xyz", "top", "gift", "click", "icu", "tk", "ml", "ga", "cf", "gq", "buzz", "rest", "cfd", "sbs", "monster", "zip", "mov"];
const BRANDS = ["discord", "nitro", "steam", "steamcommunity", "roblox", "epicgames"];

function hostOf(url: string) {
    const m = url.trim().match(/^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^@\/?#]*@)?(\[[^\]]+\]|[^\/?#:]+)/i);
    return (m?.[1] ?? "").toLowerCase().replace(/\.$/, "");
}
const isOrUnder = (host: string, domain: string) => host === domain || host.endsWith("." + domain);
// Undo common look-alike tricks: dlscord, disc0rd, discorcl, steamcornmunity...
const deconfuse = (s: string) => s.replace(/0/g, "o").replace(/[1!|]/g, "l").replace(/3/g, "e").replace(/rn/g, "m").replace(/cl/g, "d").replace(/vv/g, "w").replace(/l/g, "i");

function localWarnings(host: string, url: string) {
    const w: string[] = [];
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[")) w.push("Link uses a raw IP address instead of a domain name.");
    if (host.split(".").some(l => l.startsWith("xn--"))) w.push("Domain uses special look-alike characters (punycode): it may imitate a real site.");
    if (SHORTENERS.some(s => isOrUnder(host, s))) w.push("This is a link shortener: the real destination is hidden.");
    const tld = host.split(".").pop() ?? "";
    if (RISKY_TLDS.includes(tld)) w.push(`Domain ends in .${tld}, which is common for scam sites.`);
    if (/@/.test(url.split(/[\/?#]/).slice(0, 3).join("/"))) w.push("Link contains an @, a trick to hide the real domain.");
    if (!OFFICIAL.some(d => isOrUnder(host, d))) {
        const plain = host.replace(/[^a-z0-9.]/g, "");
        const brand = BRANDS.find(b => plain.includes(b) || deconfuse(plain).includes(deconfuse(b)));
        if (brand) w.push(`Domain mentions or imitates "${brand}" but is NOT an official ${brand} site.`);
    }
    return w;
}

async function fishfish(host: string): Promise<string> {
    // Check the host and its parent domain (a.b.evil.com -> evil.com)
    const parts = host.split(".");
    const candidates = [host, ...(parts.length > 2 ? [parts.slice(-2).join(".")] : [])];
    for (const d of candidates) {
        try {
            const res = await fetch(`https://api.fishfish.gg/v1/domains/${encodeURIComponent(d)}`);
            if (res.status === 200) {
                const j: any = await res.json();
                if (j.category === "phishing") return `🚨 **FishFish: known PHISHING site** (${d}). Do not open it.`;
                if (j.category === "malware") return `🚨 **FishFish: known MALWARE site** (${d}). Do not open it.`;
                if (j.category === "safe") return `✅ FishFish: ${d} is listed as safe.`;
            }
        } catch {
            return "FishFish: couldn't be reached right now.";
        }
    }
    return "FishFish: not in the scam database (that doesn't guarantee it's safe).";
}

async function checkLink(input: string, shownAs = "") {
    let url = input;
    let host = hostOf(url);
    if (!host || !host.includes(".")) return `QuickCheck: "${input}" doesn't look like a link.`;

    const lines = [`🔗 **${host}**`];
    if (shownAs) lines.push(`🎭 **Disguised link:** it shows "${shownAs}" but actually goes to **${host}**.`);
    // Shorteners hide the real site, so open them (only them) to see where they lead.
    if (SHORTENERS.some(s => isOrUnder(host, s))) {
        try {
            const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : "https://" + url;
            const res = await fetch(full, { method: "GET" });
            const final = res.url || full;
            const finalHost = hostOf(final);
            if (finalHost && finalHost !== host) {
                lines.push(`↪️ Shortened link. It really goes to **${finalHost}**`);
                url = final;
                host = finalHost;
            } else {
                lines.push("↪️ Shortened link, but QuickCheck couldn't see where it goes. Be careful.");
            }
        } catch (e: any) {
            lines.push(`↪️ Shortened link, couldn't follow it (${String(e?.message ?? e)}). Be careful.`);
        }
    }

    const official = OFFICIAL.some(d => isOrUnder(host, d));
    lines.push(await fishfish(host));
    const warnings = localWarnings(host, url);
    if (warnings.length) lines.push("", ...warnings.map(w => `⚠️ ${w}`));
    else if (!shownAs) lines.push("", official ? "✅ Official domain." : "✅ No warning signs found.");
    return lines.join("\n");
}


// ---------- reading messages ----------

const AUTOMOD_TYPE = 24; // AUTO_MODERATION_ACTION

function embedText(e: any) {
    const parts = [
        e?.rawTitle ?? e?.title,
        e?.rawDescription ?? e?.description,
        ...(e?.fields ?? []).map((f: any) => f?.rawValue ?? f?.value),
    ];
    return parts.filter(p => typeof p === "string" && p.trim()).join("\n");
}

function messageText(m: any) {
    // AutoMod alert: the person's message is the embed's main text; the fields
    // (rule name, channel, keyword) are Discord's extra info, so skip them.
    if (m?.type === AUTOMOD_TYPE) {
        return (m.embeds ?? []).map((e: any) => e?.rawDescription ?? e?.description)
            .filter((p: any) => typeof p === "string" && p.trim()).join("\n").trim();
    }
    return [m?.content, ...(m?.embeds ?? []).map(embedText)]
        .filter(p => typeof p === "string" && p.trim()).join("\n").trim();
}

const needsCopyButton = (m: any) =>
    m && (m.type === AUTOMOD_TYPE || (!String(m.content ?? "").trim() && (m.embeds?.length ?? 0) > 0));

// Text to search for links: the blocked message on AutoMod alerts, otherwise what the
// person wrote (embed text only for embed-only messages, so link previews don't add extra links).
function linkSearchText(m: any) {
    if (m?.type === AUTOMOD_TYPE || !String(m?.content ?? "").trim()) return messageText(m);
    return String(m.content);
}

const URL_RE = /\bhttps?:\/\/[^\s<>"'`[\]]+/gi;
// Masked link: [shown text](real link)
const MASKED_RE = /\[([^\]]*)\]\(\s*<?(https?:\/\/[^\s)>]+)/gi;
const BARE_INVITE_RE = /(?:^|[^\w.\/-])((?:discord(?:app)?\.com\/invite|discord\.gg)\/[\w-]+)/gi;
const trimUrl = (u: string) => u.replace(/[)\].,!?:;*_~|>]+$/, "");
const MAX_CHECKS = 5;

function findTargets(m: any) {
    const text = linkSearchText(m);
    const links: string[] = [], invites: string[] = [], seen = new Set<string>();
    const add = (raw: string) => {
        const url = trimUrl(raw);
        const code = inviteCode(url);
        const key = code ? "invite:" + code.toLowerCase() : url.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        if (code) invites.push(code); else if (hostOf(url).includes(".")) links.push(url);
    };
    // Disguised links: the shown text names one site but the link goes to another.
    const disguised: Record<string, string> = {};
    MASKED_RE.lastIndex = 0;
    for (let x; (x = MASKED_RE.exec(text));) {
        const real = trimUrl(x[2]);
        const shown = hostOf((x[1].match(/(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+/) ?? [""])[0]);
        const realHost = hostOf(real);
        if (shown && realHost && shown !== realHost && !isOrUnder(realHost, shown)) disguised[real.toLowerCase()] = shown;
        add(real);
    }
    // Remove masked links before the plain search, so their shown text isn't checked as a link too.
    const rest = text.replace(/\[[^\]]*\]\([^)]*\)/g, " ");
    for (const u of rest.match(URL_RE) ?? []) add(u);
    BARE_INVITE_RE.lastIndex = 0;
    for (let x; (x = BARE_INVITE_RE.exec(rest));) add(x[1]);
    return { links: links.slice(0, MAX_CHECKS), invites: invites.slice(0, MAX_CHECKS), disguised };
}

// ---------- long-press menu buttons ----------

// Find the list of menu rows: an array holding at least one element with a text label and onPress.
const isRow = (x: any) => x?.props && typeof x.props.onPress === "function" && typeof x.props.label === "string";
function findRowList(node: any, depth = 0): any[] | null {
    if (!node || depth > 40 || typeof node !== "object") return null;
    if (Array.isArray(node)) {
        if (node.some(isRow)) return node;
        for (const c of node) { const r = findRowList(c, depth + 1); if (r) return r; }
        return null;
    }
    return findRowList(node.props?.children, depth + 1);
}
// Every list of menu rows (the menu is split into blocks).
function findAllRowLists(node: any, out: any[][] = [], depth = 0): any[][] {
    if (!node || depth > 40 || typeof node !== "object") return out;
    if (Array.isArray(node)) {
        if (node.some(isRow)) out.push(node);
        else for (const c of node) findAllRowLists(c, out, depth + 1);
        return out;
    }
    return findAllRowLists(node.props?.children, out, depth + 1);
}
// Discord's own Copy Text sits at the top of the block with these rows.
const COPY_BLOCK = /^(mark unread|pin message|unpin message|bookmark message|remove bookmark)$/i;

// Swap a row's icon for one of Discord's own icons (by asset name), if both can be found.
function iconProps(template: any, names: string[]) {
    let id: any;
    try {
        const getId = vendetta.ui?.assets?.getAssetIDByName;
        for (const n of names) { id = getId?.(n); if (id != null) break; }
    } catch { }
    if (id == null) return {};
    const React = vendetta.metro.common.React;
    const tp = template?.props ?? {};
    for (const [k, v] of Object.entries<any>(tp)) {
        if (!/icon/i.test(k)) continue;
        if (typeof v === "number") return { [k]: id };
        if (v?.props && "source" in v.props) return { [k]: React.cloneElement(v, { source: id }) };
    }
    return {};
}
const COPY_ICONS = ["CopyIcon", "ic_message_copy", "ic_copy"];
const LINK_ICONS = ["LinkIcon", "ic_link", "ic_link_24px"];
const ID_ICONS = ["IdIcon", "ic_id", "ic_copy_id"];
const JUMP_ICONS = ["ArrowAngleRightUpIcon", "ArrowRightIcon", "ic_jump", "ic_arrow_right"];

// Copy the ID of whoever sent the message (on AutoMod alerts: the person who got flagged).
function copyUserId(message: any) {
    const a = message?.author;
    if (!a?.id) return showToast("QuickCheck: this message has no sender");
    try {
        vendetta.metro.common.clipboard.setString(String(a.id));
        const name = a.globalName ?? a.global_name ?? a.username;
        showToast(name ? `Copied ${name}'s ID` : "Copied user ID");
    } catch (e: any) {
        showToast("QuickCheck: copy failed: " + String(e?.message ?? e));
    }
}

// AutoMod alert -> open the channel where it happened, at that moment.
// A blocked message was never posted, so we jump to the alert's time (its ID is a timestamp);
// for alerts that only flagged a message, we jump to that message.
function jumpToMoment(message: any) {
    const fields: any[] = (message.embeds ?? []).flatMap((e: any) => e?.fields ?? []);
    const field = (n: string) => {
        const f = fields.find(x => String(x?.rawName ?? x?.name ?? "").toLowerCase() === n);
        return String(f?.rawValue ?? f?.value ?? "").trim();
    };
    const channelId = field("channel_id");
    if (!/^\d{17,20}$/.test(channelId)) return showToast("QuickCheck: couldn't find the channel in this alert");
    const messageId = /^\d{17,20}$/.test(field("flagged_message_id")) ? field("flagged_message_id") : String(message.id);
    const guildId = store("ChannelStore")?.getChannel?.(channelId)?.guild_id
        ?? store("ChannelStore")?.getChannel?.(message.channel_id)?.guild_id;
    if (!guildId) return showToast("QuickCheck: couldn't find that channel's server");

    const errors: string[] = [];
    // 1) Discord's own router (same as tapping a message link inside Discord)
    try {
        const router: any = vendetta.metro.findByProps("transitionToGuild", "transitionTo");
        if (router?.transitionTo) { router.transitionTo(`/channels/${guildId}/${channelId}/${messageId}`); return; }
        errors.push("no router");
    } catch (e: any) { errors.push("router: " + String(e?.message ?? e)); }
    // 2) Jump action
    try {
        const actions: any = vendetta.metro.findByProps("jumpToMessage");
        if (actions?.jumpToMessage) { actions.jumpToMessage({ channelId, messageId, flash: true }); return; }
        errors.push("no jump action");
    } catch (e: any) { errors.push("jump: " + String(e?.message ?? e)); }
    showToast("QuickCheck: couldn't jump (" + errors.join("; ") + ")");
}

async function runChecks(channelId: string, items: string[], fn: (x: string) => Promise<string>) {
    showToast(items.length > 1 ? `Checking ${items.length}...` : "Checking...");
    for (const item of items) {
        let out: string;
        try { out = await fn(item); } catch (e: any) { out = `QuickCheck: check failed for ${item}: ${String(e?.message ?? e)}`; }
        try { showLocal(channelId, out); debugMenu(`result shown in channel ${channelId || "(none)"}`); } catch (e: any) { showToast("QuickCheck: could not show result: " + String(e?.message ?? e)); }
    }
}

function copyText(message: any) {
    const text = messageText(message);
    try {
        vendetta.metro.common.clipboard.setString(text);
        showToast(text ? "Copied to clipboard" : "Nothing to copy");
    } catch (e: any) {
        showToast("QuickCheck: copy failed: " + String(e?.message ?? e));
    }
}

// [key, label, action, icon asset names]
type Button = [string, string, () => void, string[]?];

// Buttons for one link (used by the link's own long-press menu).
function buttonsForUrl(url: string, channelId: string): Button[] {
    const code = inviteCode(url);
    if (code) return [["quickcheck-invite", "Check Invite", () => { void runChecks(channelId, [code], checkInvite); }, LINK_ICONS]];
    if (!hostOf(url).includes(".")) return [];
    return [["quickcheck-link", "Check Link", () => { void runChecks(channelId, [url], u => checkLink(u)); }, LINK_ICONS]];
}

const LINKISH = /^(?:https?:\/\/|(?:www\.)?discord(?:app)?\.com\/invite\/|discord\.gg\/)\S+$/i;
// Find a link in a menu's props: common names first, then any string field (one level deep).
function findUrl(props: any): string {
    if (!props || typeof props !== "object") return "";
    for (const k of ["url", "href", "link", "uri", "target", "title"]) {
        const v = props[k];
        if (typeof v === "string" && LINKISH.test(v.trim())) return v.trim();
        if (v && typeof v === "object" && typeof v.url === "string" && LINKISH.test(v.url)) return v.url;
    }
    for (const v of Object.values(props)) {
        if (typeof v === "string" && LINKISH.test(v.trim())) return v.trim();
        if (v && typeof v === "object" && !Array.isArray(v)) {
            for (const w of Object.values(v)) if (typeof w === "string" && LINKISH.test(w.trim())) return w.trim();
        }
    }
    return "";
}

const currentChannel = () => { try { return store("SelectedChannelStore")?.getChannelId?.() ?? ""; } catch { return ""; } };

let patchedSheets = new Set<string>();
let warnedNoMenu = false;
// Set to true to show which menu opened / which button was tapped (for debugging on the phone).
const DEBUG_MENUS = false;
let lastDebug = "";
function debugMenu(text: string) {
    if (!DEBUG_MENUS || text === lastDebug) return;
    lastDebug = text;
    setTimeout(() => { if (lastDebug === text) lastDebug = ""; }, 3000);
    try { showToast("QuickCheck test: " + text); } catch { }
}

function patchLongPressMenu(): () => void {
    const sheets: any = vendetta.metro.findByProps("openLazy", "hideActionSheet");
    if (!sheets) throw new Error("menu module not found");
    const { before, after } = vendetta.patcher;
    const React = vendetta.metro.common.React;
    const close = () => { try { sheets.hideActionSheet(); } catch { } };

    // Put rows into a row list (the first block, or the given one), at the top or at position `at`.
    const addRows = (res: any, buttons: Button[], into?: any[] | null, at = 0) => {
        if (!buttons.length) return true;
        const rows = into ?? findRowList(res);
        if (!rows) {
            if (!warnedNoMenu) { warnedNoMenu = true; try { showToast("QuickCheck: couldn't add buttons to this menu"); } catch { } }
            return false;
        }
        if (rows.some((r: any) => buttons.some(b => r?.key === b[0]))) return true;
        // Use a row that isn't one of Discord's copy rows: those keep copying whatever onPress we give them.
        const candidates = rows.filter(isRow);
        const template = candidates.find((r: any) => !/copy/i.test(r.props.label)) ?? candidates[0];
        const tp = template?.props ?? {};
        // Give each copied row its own ID-like props, so they never share one with the original row.
        const idProps = Object.keys(tp).filter(p => /^(id|key|testID|nativeID|accessibilityIdentifier|identifier|actionKey)$/i.test(p) && (typeof tp[p] === "string" || typeof tp[p] === "number"));
        debugMenu(`row "${tp.label}" props: ${Object.keys(tp).join(", ")}`);
        // Build each row in its own function call (.map), NOT in a for-loop: Hermes doesn't give
        // loop variables a fresh copy per round, so every onPress ended up running the last button.
        const made = buttons.map(([k, label, action, icons]) => React.cloneElement(template, {
            ...Object.fromEntries(idProps.map(p => [p, `${k}-${p}`])),
            ...(icons ? iconProps(template, icons) : {}),
            key: k, label,
            onPress: () => { debugMenu(`tapped "${label}"`); close(); action(); },
        }));
        rows.splice(Math.min(Math.max(at, 0), rows.length), 0, ...made);
        return true;
    };

    // The message's long-press menu: Copy Text, Check Link(s), Check Invite(s).
    const messageSheet = (callArgs: any[], res: any) => {
        const message = callArgs?.[0]?.message;
        if (!message) return;
        const channelId = message.channel_id ?? message.channelId;
        // Check Link / Check Invite: top of the first block.
        const buttons: Button[] = [];
        const { links, invites, disguised } = findTargets(message);
        if (links.length) buttons.push(["quickcheck-link", links.length > 1 ? `Check Links (${links.length})` : "Check Link",
            () => { void runChecks(channelId, links, u => checkLink(u, disguised[u.toLowerCase()])); }, LINK_ICONS]);
        if (invites.length) buttons.push(["quickcheck-invite", invites.length > 1 ? `Check Invites (${invites.length})` : "Check Invite",
            () => { void runChecks(channelId, invites, checkInvite); }, LINK_ICONS]);
        if (message.type === AUTOMOD_TYPE) buttons.push(["quickcheck-jump", "Jump to Moment", () => jumpToMoment(message), JUMP_ICONS]);
        addRows(res, buttons);
        const lists = findAllRowLists(res);
        // Copy Text: where Discord puts its own, at the top of the block with Mark Unread / Pin / Bookmark.
        if (needsCopyButton(message)) {
            const copyBlock = lists.find(l => l.some((r: any) => isRow(r) && COPY_BLOCK.test(r.props.label.trim())));
            addRows(res, [["quickcheck-copy", "Copy Text", () => copyText(message), COPY_ICONS]], copyBlock);
        }
        // Copy User ID: right after Discord's Copy Message ID (or at the end of the menu).
        if (message.author?.id) {
            const withId = lists.find(l => l.some((r: any) => isRow(r) && /^copy message id$/i.test(r.props.label.trim())));
            const target = withId ?? lists[lists.length - 1] ?? null;
            const at = withId ? withId.findIndex((r: any) => isRow(r) && /^copy message id$/i.test(r.props.label.trim())) + 1 : (target?.length ?? 0);
            addRows(res, [["quickcheck-userid", "Copy User ID", () => copyUserId(message), ID_ICONS]], target, at);
        }
    };

    // Any other menu that was opened for a link (long-pressing the link itself).
    const otherSheet = (key: string) => (callArgs: any[], res: any) => {
        const props = callArgs?.[0];
        const url = findUrl(props);
        debugMenu(`menu "${key}"${url ? " (link found)" : ""}`);
        if (!url) return;
        const buttons = buttonsForUrl(url, props?.channelId ?? props?.message?.channel_id ?? currentChannel());
        if (buttons.length) addRows(res, buttons);
    };

    const unOpenLazy = before("openLazy", sheets, (args: any[]) => {
        const [component, key] = args;
        if (!component?.then || patchedSheets.has(key)) {
            if (key !== "MessageLongPressActionSheet") debugMenu(`menu "${key}"`);
            return;
        }
        component.then((mod: any) => {
            if (patchedSheets.has(key) || !mod?.default) return;
            patchedSheets.add(key);
            unregisters.push(after("default", mod, key === "MessageLongPressActionSheet" ? messageSheet : otherSheet(String(key))));
        });
    });

    // Some menus are simple lists of options instead (possibly the link menu).
    let unSimple = () => { };
    const simple: any = vendetta.metro.findByProps("showSimpleActionSheet");
    if (simple) {
        unSimple = before("showSimpleActionSheet", simple, (args: any[]) => {
            const opts = args?.[0];
            const url = findUrl(opts) || findUrl(opts?.header);
            debugMenu(`simple menu "${opts?.key ?? "?"}"${url ? " (link found)" : ""}`);
            if (!url || !Array.isArray(opts?.options)) return;
            if (opts.options.some((o: any) => String(o?.key ?? "").startsWith("quickcheck-"))) return;
            const buttons = buttonsForUrl(url, currentChannel());
            opts.options.unshift(...buttons.map(([k, label, action]) => ({ key: k, label, onPress: () => { debugMenu(`tapped "${label}"`); action(); } })));
        });
    }

    return () => { unOpenLazy(); unSimple(); };
}

// ---------- /perms ----------

const bit = (n: number) => BigInt(1) << BigInt(n);
const ZERO = BigInt(0);
const big = (x: any) => { try { return typeof x === "bigint" ? x : BigInt(String(x ?? 0)); } catch { return ZERO; } };
const has = (perms: bigint, n: number) => (perms & bit(n)) !== ZERO;

// [bit, label, server-wide only (channel settings can't change it)]
const MOD_PERMS: [number, string, boolean][] = [
    [3, "Administrator", true],
    [5, "Manage server", true],
    [28, "Manage roles", false],
    [4, "Manage channels", false],
    [2, "Ban members", true],
    [1, "Kick members", true],
    [40, "Timeout members", true],
    [13, "Delete others' messages", false],
    [27, "Change others' nicknames", true],
    [17, "Ping @everyone / @here", false],
    [7, "View audit log", true],
    [34, "Manage threads", false],
];
const CHANNEL_PERMS: [number, string, boolean][] = [
    [10, "See this channel", false],
    [16, "Read message history", false],
    [11, "Send messages", false],
    [38, "Send messages in threads", false],
    [14, "Post link previews", false],
    [15, "Attach files", false],
    [6, "Add reactions", false],
];
const THREAD_TYPES = [10, 11, 12];

const store = (name: string) => vendetta.metro.findByStoreName(name);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
async function waitFor<T>(fn: () => T, ms = 2500): Promise<T> {
    for (let t = 0; t < ms; t += 250) {
        const v = fn();
        if (v) return v;
        await sleep(250);
    }
    return fn();
}
function requestMembers(payload: any) {
    try { vendetta.metro.common.FluxDispatcher.dispatch({ type: "GUILD_MEMBERS_REQUEST", ...payload }); } catch { }
}

// Find a member from "<@123>", "123...", "@name" or "name".
async function resolveMember(input: string, guildId: string): Promise<string> {
    const Members = store("GuildMemberStore"), Users = store("UserStore");
    const id = (input.match(/\d{17,20}/) ?? [])[0];
    if (id) {
        if (!Members.getMember(guildId, id)) {
            requestMembers({ guildIds: [guildId], userIds: [id] });
            await waitFor(() => Members.getMember(guildId, id));
        }
        return id;
    }
    const q = input.replace(/^@/, "").trim().toLowerCase();
    if (!q) return "";
    const search = () => {
        const list: any[] = Members.getMembers?.(guildId) ?? [];
        const names = (m: any) => {
            const u = Users.getUser(m.userId);
            return [u?.username, u?.globalName, m.nick].filter(Boolean).map((s: string) => s.toLowerCase());
        };
        const exact = list.filter(m => names(m).includes(q));
        if (exact.length === 1) return exact[0].userId;
        const prefix = list.filter(m => names(m).some((n: string) => n.startsWith(q)));
        return prefix.length === 1 ? prefix[0].userId : "";
    };
    let found = search();
    if (!found) {
        requestMembers({ guildIds: [guildId], query: q, limit: 10 });
        found = await waitFor(search);
    }
    return found;
}

function getRole(guildId: string, roleId: string) {
    const Roles = store("GuildRoleStore");
    return Roles?.getRole?.(guildId, roleId) ?? store("GuildStore")?.getGuild(guildId)?.roles?.[roleId];
}

async function checkPerms(args: any[], ctx: any) {
    const channel = ctx.channel;
    const guildId = ctx.guild?.id ?? channel?.guild_id;
    if (!guildId) return "QuickCheck: /perms only works in a server channel.";
    const input = str(args, "user");
    if (!input) return "QuickCheck: type their @name or paste their user ID.";

    const id = await resolveMember(input, guildId);
    if (!id) return `QuickCheck: couldn't find a member matching "${input}". Try their user ID, or open their profile once and try again.`;
    const member = store("GuildMemberStore").getMember(guildId, id);
    const user = store("UserStore").getUser(id);
    const who = user ? `${member?.nick ?? user.globalName ?? user.username} (@${user.username})` : id;
    if (!member) return `QuickCheck: ${who} isn't a member of this server (or your phone couldn't load them). Open their profile once and try again.`;

    const guild = store("GuildStore").getGuild(guildId);
    // Threads use their parent channel's settings.
    const permChannel = THREAD_TYPES.includes(channel?.type) && channel?.parent_id
        ? store("ChannelStore").getChannel(channel.parent_id) ?? channel : channel;
    const everyone = getRole(guildId, guildId);
    const roles = (member.roles ?? []).map((r: string) => getRole(guildId, r)).filter(Boolean);
    const roleName = (r: any) => "@" + (r?.name ?? "unknown role");
    const listNames = (rs: any[]) => rs.slice(0, 3).map(roleName).join(", ") + (rs.length > 3 ? ` +${rs.length - 3} more` : "");

    const isOwner = guild?.ownerId === id;
    const adminRoles = [everyone, ...roles].filter(r => r && has(big(r.permissions), 3));
    const overwrites: any[] = Object.values(permChannel?.permissionOverwrites ?? {});
    const ow = (targetId: string) => overwrites.find(o => o.id === targetId);
    const memberRoleIds = new Set<string>(member.roles ?? []);

    const until = member.communicationDisabledUntil ? new Date(member.communicationDisabledUntil) : null;
    const timedOut = !!until && until.getTime() > Date.now();

    const where = permChannel !== channel ? `thread in #${permChannel?.name}` : `#${channel?.name ?? "this channel"}`;
    const out = [`🛡️ **${who}** in ${where}`];
    if (isOwner) return [...out, "👑 Server owner: can do everything, everywhere."].join("\n");
    if (adminRoles.length) return [...out, `⭐ Has Administrator (from ${listNames(adminRoles)}): can do everything, everywhere.`].join("\n");

    const calc = (n: number, serverWide: boolean): [boolean, string] => {
        const granting = [everyone, ...roles].filter(r => r && has(big(r.permissions), n));
        let ok = granting.length > 0;
        let why = ok ? (granting.some(r => r === everyone) ? "everyone has it" : `from ${listNames(granting)}`) : "";
        if (!serverWide) {
            const e = ow(guildId);
            if (e && has(big(e.deny), n)) { ok = false; why = "blocked here for @everyone"; }
            if (e && has(big(e.allow), n)) { ok = true; why = "allowed here for @everyone"; }
            const roleOws = overwrites.filter(o => o.type === 0 && o.id !== guildId && memberRoleIds.has(o.id));
            const denied = roleOws.filter(o => has(big(o.deny), n)), allowed = roleOws.filter(o => has(big(o.allow), n));
            if (denied.length) { ok = false; why = `blocked here for ${listNames(denied.map(o => getRole(guildId, o.id)))}`; }
            if (allowed.length) { ok = true; why = `allowed here for ${listNames(allowed.map(o => getRole(guildId, o.id)))}`; }
            const m = ow(id);
            if (m && m.type === 1 && has(big(m.deny), n)) { ok = false; why = "blocked here for them specifically"; }
            if (m && m.type === 1 && has(big(m.allow), n)) { ok = true; why = "allowed here for them specifically"; }
        }
        return [ok, why];
    };
    const [canView] = calc(10, false);

    const line = ([n, label, serverWide]: [number, string, boolean]) => {
        const [ok, why] = calc(n, serverWide);
        const channelPerm = CHANNEL_PERMS.some(p => p[0] === n);
        // Discord's rules: can't see the channel -> no channel powers; timed out -> only see + read history.
        if (ok && channelPerm && n !== 10 && !canView) return `❌ ${label} (can't see this channel)`;
        if (ok && timedOut && n !== 10 && n !== 16) return `⏳ ${label} (blocked while timed out)`;
        return `${ok ? "✅" : "❌"} ${label}${why ? ` (${why})` : ""}`;
    };

    if (timedOut) out.push(`⏳ Timed out until ${ts(until!)}: they can only read until then.`);
    out.push("", "**Moderator powers**", ...MOD_PERMS.map(line), "", "**This channel**", ...CHANNEL_PERMS.map(line));
    return out.join("\n");
}

// ---------- commands ----------

const command = (name: string, description: string, options: any[], fn: (args: any[], ctx: any) => Promise<string>) => ({
    name, displayName: name, description, displayDescription: description,
    options, applicationId: "-1", inputType: 1, type: 1,
    execute: wrap(name, fn),
});

const commands = [
    command("perms", "See what a member can do in this channel, and why. Only you see it.", [{
        name: "user", displayName: "user",
        description: "Their @name or user ID", displayDescription: "Their @name or user ID",
        type: 3, required: true,
    }], checkPerms),
];

let unregisters: (() => void)[] = [];

const onLoad = () => {
    const added: string[] = [];
    for (const cmd of commands) {
        try {
            unregisters.push(registerCommand(cmd));
            added.push("/" + cmd.name);
        } catch (e: any) {
            try { showToast(`QuickCheck: could not add /${cmd.name}: ` + String(e?.message ?? e)); } catch { }
        }
    }
    try {
        unregisters.push(patchLongPressMenu());
        added.push("+ menu buttons");
    } catch (e: any) {
        try { showToast("QuickCheck: could not add menu buttons: " + String(e?.message ?? e)); } catch { }
    }
    if (added.length) try { showToast(`QuickCheck loaded: ${added.join(" ")} ready`); } catch { }
};

const onUnload = () => {
    for (const un of unregisters) try { un(); } catch { }
    unregisters = [];
    patchedSheets = new Set<string>();
    warnedNoMenu = false;
};

export default { onLoad, onUnload };
