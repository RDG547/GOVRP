import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { getActiveMention, insertMention, splitMentions, MENTION_PAGE_SIZE } from '@/lib/xMentions';

const MentionEditor = forwardRef(function MentionEditor({ value, onChange, userId }, forwardedRef) {
    const input = useRef(null);
    const mirror = useRef(null);
    const pendingCaret = useRef(null);
    const [active, setActive] = useState(null);
    const [page, setPage] = useState(0);
    const [result, setResult] = useState(null);
    const [selected, setSelected] = useState([]);
    const query = active?.query ?? null;
    const queryKey = query === null ? null : JSON.stringify([userId, query]);
    const key = queryKey === null ? null : JSON.stringify([queryKey, page]);
    const attach = useCallback(node => {
        input.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
    }, [forwardedRef]);

    useEffect(() => {
        if (key === null) return;
        let current = true;
        const timer = setTimeout(async () => {
            try {
                const escaped = query.replace(/_/g, '\\_');
                let request = supabase.from('public_social_profiles')
                    .select('id,x_handle,x_username,x_avatar_url', { count: 'exact' })
                    .not('x_handle', 'is', null).neq('x_handle', '').neq('id', userId)
                    .order('x_handle').order('id');
                if (query) request = request.ilike('x_handle', '%' + escaped + '%');
                const { data, count, error } = await request.range(page * MENTION_PAGE_SIZE, (page + 1) * MENTION_PAGE_SIZE - 1);
                if (current) setResult({ key, queryKey, rows: data || [], count: count || 0, error: Boolean(error) });
            } catch {
                if (current) setResult({ key, queryKey, rows: [], count: 0, error: true });
            }
        }, 150);
        return () => { current = false; clearTimeout(timer); };
    }, [key, queryKey, query, page, userId]);

    const syncScroll = () => {
        if (mirror.current && input.current) {
            mirror.current.scrollTop = input.current.scrollTop;
            mirror.current.scrollLeft = input.current.scrollLeft;
        }
    };
    const close = () => { setActive(null); setResult(null); };
    const refresh = (text, caret) => {
        const next = getActiveMention(text, caret);
        if (next?.query !== active?.query || next?.start !== active?.start) setPage(0);
        setActive(next);
    };
    useEffect(() => {
        if (!value) { setSelected([]); setActive(null); setPage(0); }
        if (pendingCaret.current !== null && input.current) {
            const caret = pendingCaret.current;
            pendingCaret.current = null;
            input.current.focus();
            input.current.setSelectionRange(caret, caret);
        }
        syncScroll();
    }, [value]);

    const select = handle => {
        if (!active) return;
        const next = insertMention(value, active, handle);
        setSelected(previous => [...new Set([...previous, handle.toLowerCase()])]);
        pendingCaret.current = next.caret;
        close();
        onChange(next.text);
    };
    const visible = result?.key === key ? result : null;
    // Keep the pagination controls mounted while the next page is fetched.
    const sameQuery = result?.queryKey === queryKey ? result : null;
    const pages = Math.max(1, Math.ceil((sameQuery?.count || 0) / MENTION_PAGE_SIZE));
    const paging = !visible;
    const preserveEditorFocus = event => {
        // Touch/pen as well as mouse: don't focus a pagination button or
        // explicitly refocus the textarea (which could reopen the keyboard).
        event.preventDefault();
    };
    const typography = 'block w-full min-h-24 resize-none whitespace-pre-wrap break-words rounded-md border-0 p-0 text-base leading-6 tracking-normal sm:text-lg';
    return (
        <div className="min-w-0 flex-1" onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) close();
        }} onKeyDown={event => {
            if (event.key === 'Escape' && active) { event.stopPropagation(); close(); input.current?.focus(); }
        }}>
            <div className="relative">
                <div ref={mirror} aria-hidden="true" className={typography + ' pointer-events-none absolute inset-0 overflow-hidden text-foreground'}>
                    {splitMentions(value, selected).map((part, index) => <span key={index} className={part.mention ? 'text-sky-400' : undefined}>{part.text}</span>)}{'\n'}
                </div>
                <textarea ref={attach} id="main-post-textarea" aria-label="O que está acontecendo?" value={value}
                    rows={4} placeholder="O que está acontecendo?"
                    onChange={event => { onChange(event.target.value); refresh(event.target.value, event.target.selectionStart); }}
                    onClick={event => { if (active) refresh(event.currentTarget.value, event.currentTarget.selectionStart); }}
                    onKeyUp={event => { if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) refresh(event.currentTarget.value, event.currentTarget.selectionStart); }}
                    onScroll={syncScroll}
                    className={typography + ' relative bg-transparent text-transparent caret-foreground outline-none placeholder:text-muted-foreground selection:bg-primary/30 focus-visible:ring-1 focus-visible:ring-ring'} />
            </div>
            {active && <section aria-label="Sugestões de usuários para mencionar" className="relative z-10 mt-2 w-full min-w-0 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg">
                {!visible ? <p role="status" className="flex items-center gap-2 p-3 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin"/> Buscando usuários…</p>
                : visible.error ? <p role="status" className="p-3 text-sm text-muted-foreground">Não foi possível buscar usuários.</p>
                : visible.rows.length === 0 ? <p role="status" className="p-3 text-sm text-muted-foreground">Nenhum usuário encontrado.</p>
                : <div>{visible.rows.map(person => <button key={person.id} type="button"
                    onMouseDown={event => event.preventDefault()} onClick={() => select(person.x_handle)}
                    className="flex w-full min-w-0 items-center gap-2 px-2 py-2 text-left hover:bg-accent focus-visible:bg-accent">
                    {person.x_avatar_url ? <img src={person.x_avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover"/> : <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">{person.x_handle[0]}</span>}
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold">{person.x_username || person.x_handle}</span><span className="block truncate text-xs text-muted-foreground">@{person.x_handle}</span></span>
                </button>)}</div>}
                {sameQuery && (page > 0 || pages > 1) && <div className="flex items-center justify-between gap-1 border-t border-border p-1 text-xs">
                    <button type="button" aria-label="Página anterior de usuários" aria-disabled={paging || page === 0} onPointerDown={preserveEditorFocus} onMouseDown={preserveEditorFocus} onClick={()=>{ if (!paging && page > 0) setPage(p=>Math.max(0,p-1)); }} className="rounded p-2 hover:bg-accent aria-disabled:opacity-40"><ChevronLeft className="h-4 w-4"/></button>
                    <span aria-live="polite">{page+1} / {pages}</span>
                    <button type="button" aria-label="Próxima página de usuários" aria-disabled={paging || page+1>=pages} onPointerDown={preserveEditorFocus} onMouseDown={preserveEditorFocus} onClick={()=>{ if (!paging && page+1<pages) setPage(p=>p+1); }} className="rounded p-2 hover:bg-accent aria-disabled:opacity-40"><ChevronRight className="h-4 w-4"/></button>
                </div>}
            </section>}
        </div>
    );
});
export default MentionEditor;
