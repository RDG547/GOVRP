export const MENTION_PAGE_SIZE = 5;
export function getActiveMention(text, caret) {
    const before = text.slice(0, caret);
    const match = before.match(/(?:^|\s)@([\w.]*)$/);
    if (!match) return null;
    const start = caret - match[1].length - 1;
    const rest = text.slice(caret).match(/^[\w.]*/)[0];
    return { query: match[1], start, end: caret + rest.length };
}
export function insertMention(text, active, handle) {
    const after = text.slice(active.end);
    const space = /^\s/.test(after) ? '' : ' ';
    const prefix = text.slice(0, active.start) + '@' + handle + space;
    return { text: prefix + after, caret: prefix.length + (space ? 0 : 1) };
}
export function splitMentions(text, selected) {
    const known = new Set(selected.map(handle => handle.toLowerCase()));
    return text.split(/((?:^|\s)@[\w.]+)/g).flatMap(part => {
        const match = part.match(/^(\s*)@([\w.]+)$/);
        if (!match || !known.has(match[2].toLowerCase())) return [{ text: part, mention: false }];
        return [{ text: match[1], mention: false }, { text: '@' + match[2], mention: true }];
    });
}
