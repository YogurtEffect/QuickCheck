/*
 * QuickCheck (PC) - adds "Copy Text" to the right-click menu of AutoMod messages.
 *
 * Discord hides its normal Copy Text option on AutoMod alerts, so their text
 * (and any links in it) can't be copied. This puts the option back.
 * It only copies to your clipboard; nothing is sent anywhere.
 */

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import { CopyIcon } from "@components/Icons";
import { copyToClipboard } from "@utils/clipboard";
import definePlugin from "@utils/types";
import { Menu, showToast } from "@webpack/common";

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

const messageCtxPatch: NavContextMenuPatchCallback = (children, { message }: { message: any; }) => {
    if (!needsCopyButton(message)) return;
    const item = (
        <Menu.MenuItem
            id="quickcheck-copy-text"
            label="Copy Text"
            icon={CopyIcon}
            leadingAccessory={{ type: "icon", icon: CopyIcon }}
            action={() => {
                const text = messageText(message);
                if (!text) return showToast({ text: "Nothing to copy", variant: "critical" });
                copyToClipboard(text);
                showToast({ text: "Copied to clipboard", variant: "success" });
            }}
        />
    );
    // Same spot as Discord's own Copy Text: first item of the section with Pin / Bookmark / Mark Unread.
    const group = findGroupChildrenByChildId(["pin", "bookmark", "mark-unread"], children);
    (group ?? children).unshift(item);
};

export default definePlugin({
    name: "QuickCheck",
    description: "Adds Copy Text to the right-click menu of AutoMod messages, where Discord hides it.",
    authors: [{ name: "YogurtEffect", id: 0n }],
    contextMenus: {
        "message": messageCtxPatch,
    },
});
