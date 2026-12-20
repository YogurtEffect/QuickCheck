// QuickCheck - light safety checks for Vendetta-family mods (Distra, Kettu, Revenge...)
//   /invite link:<invite>   ->  server info + warnings, via Discord's public invite API (never joins)
//   /link url:<link>        ->  FishFish scam database + local look-alike/punycode/shortener checks
//   Copy Text               ->  long-press menu option on AutoMod / embed-only messages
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

function inviteCode(input: string) {
    const m = input.match(/(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg)\/([\w-]+)/i);
    if (m) return m[1];
    return /^[\w-]{2,}$/.test(input) ? input : "";
}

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

async function checkInvite(args: any[]) {
    const input = str(args, "link");
    const code = inviteCode(input);
    if (!code) return "QuickCheck: that doesn't look like a Discord invite (e.g. discord.gg/abc123).";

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
    if (SHORTENERS.some(s => isOrUnder(host, s))) w.push("This is a link shortener: the real destination is hidden. Turn on `follow` to see where it goes.");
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

async function checkLink(args: any[]) {
    let url = str(args, "url");
    if (!url) return "QuickCheck: paste a link to check.";
    let host = hostOf(url);
    if (!host || !host.includes(".")) return "QuickCheck: that doesn't look like a link.";

    const lines = [`🔗 **${host}**`];
    if (opt(args, "follow") === true) {
        try {
            const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : "https://" + url;
            const res = await fetch(full, { method: "GET" });
            const final = res.url || full;
            const finalHost = hostOf(final);
            if (finalHost && finalHost !== host) {
                lines.push(`↪️ Redirects to **${finalHost}**`);
                url = final;
                host = finalHost;
            } else {
                lines.push("↪️ No redirect to another site.");
            }
        } catch (e: any) {
            lines.push(`↪️ Couldn't follow the link: ${String(e?.message ?? e)}`);
        }
    }

    const official = OFFICIAL.some(d => isOrUnder(host, d));
    lines.push(await fishfish(host));
    const warnings = localWarnings(host, url);
    if (warnings.length) lines.push("", ...warnings.map(w => `⚠️ ${w}`));
    else lines.push("", official ? "✅ Official domain." : "✅ No warning signs found.");
    return lines.join("\n");
}

// ---------- "Copy Text" button for AutoMod messages ----------
// Discord hides its normal Copy Text option on AutoMod alerts. This adds one back
// to the long-press menu. It only copies to the clipboard; nothing is sent anywhere.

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

let sheetPatched = false;
let warnedNoMenu = false;

function patchLongPressMenu(): () => void {
    const sheets: any = vendetta.metro.findByProps("openLazy", "hideActionSheet");
    if (!sheets) throw new Error("menu module not found");
    const { before, after } = vendetta.patcher;
    const React = vendetta.metro.common.React;

    return before("openLazy", sheets, (args: any[]) => {
        const [component, key] = args;
        if (key !== "MessageLongPressActionSheet" || sheetPatched || !component?.then) return;
        component.then((mod: any) => {
            if (sheetPatched || !mod?.default) return;
            sheetPatched = true;
            unregisters.push(after("default", mod, (callArgs: any[], res: any) => {
                const message = callArgs?.[0]?.message;
                if (!needsCopyButton(message)) return;
                const rows = findRowList(res);
                if (!rows) {
                    if (!warnedNoMenu) { warnedNoMenu = true; try { showToast("QuickCheck: couldn't add Copy Text to this menu"); } catch { } }
                    return;
                }
                if (rows.some((r: any) => r?.key === "quickcheck-copy")) return;
                const template = rows.find(isRow);
                rows.unshift(React.cloneElement(template, {
                    key: "quickcheck-copy",
                    label: "Copy Text",
                    onPress: () => {
                        const text = messageText(message);
                        try {
                            vendetta.metro.common.clipboard.setString(text);
                            showToast(text ? "Copied to clipboard" : "Nothing to copy");
                        } catch (e: any) {
                            showToast("QuickCheck: copy failed: " + String(e?.message ?? e));
                        }
                        try { sheets.hideActionSheet(); } catch { }
                    },
                }));
            }));
        });
    });
}

// ---------- commands ----------

const textOpt = (name: string, description: string) => ({
    name, displayName: name, description, displayDescription: description, type: 3, required: true,
});
const command = (name: string, description: string, options: any[], fn: (args: any[], ctx: any) => Promise<string>) => ({
    name, displayName: name, description, displayDescription: description,
    options, applicationId: "-1", inputType: 1, type: 1,
    execute: wrap(name, fn),
});

const commands = [
    command("invite", "Check a Discord invite before joining. Only you see it.", [textOpt("link", "The invite link or code")], checkInvite),
    command("link", "Check if a link is a known scam or looks suspicious. Only you see it.", [
        textOpt("url", "The link to check"),
        {
            name: "follow", displayName: "follow",
            description: "Also open it to see where it redirects (visits the link)",
            displayDescription: "Also open it to see where it redirects (visits the link)",
            type: 5, required: false,
        },
    ], checkLink),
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
        added.push("Copy Text button");
    } catch (e: any) {
        try { showToast("QuickCheck: could not add Copy Text button: " + String(e?.message ?? e)); } catch { }
    }
    if (added.length) try { showToast(`QuickCheck loaded: ${added.join(" ")} ready`); } catch { }
};

const onUnload = () => {
    for (const un of unregisters) try { un(); } catch { }
    unregisters = [];
    sheetPatched = false;
    warnedNoMenu = false;
};

export default { onLoad, onUnload };
