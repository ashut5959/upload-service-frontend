import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

// How long typing has to pause before the search runs.
const DEBOUNCE_MS = 300;

// Search box for the video feed. The query itself lives in the URL (?q=), so
// results can be shared and survive a reload; this keeps the typed text and
// reports it after a short pause (or at once on Enter).
export function VideoSearchBar({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
    const [text, setText] = useState(value);
    const inputRef = useRef<HTMLInputElement>(null);
    const latest = useRef(onSearch);
    useEffect(() => {
        latest.current = onSearch;
    });

    // The URL changed from outside (back button, a link): show that query. Our
    // own updates match the typed text apart from trailing spaces: keep it.
    const [shownValue, setShownValue] = useState(value);
    if (value !== shownValue) {
        setShownValue(value);
        if (text.trim() !== value) setText(value);
    }

    useEffect(() => {
        if (text.trim() === value) return;
        const t = window.setTimeout(() => latest.current(text.trim()), DEBOUNCE_MS);
        return () => window.clearTimeout(t);
    }, [text, value]);

    // "/" focuses the search box, like YouTube, unless the user is typing elsewhere.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
            e.preventDefault();
            inputRef.current?.focus();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    return (
        <form
            role="search"
            className="relative w-full max-w-xl"
            onSubmit={(e) => {
                e.preventDefault();
                onSearch(text.trim());
            }}
        >
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
                ref={inputRef}
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Escape" && text) {
                        e.preventDefault();
                        setText("");
                        onSearch("");
                    }
                }}
                placeholder="Search videos"
                aria-label="Search videos"
                maxLength={100}
                className="h-10 rounded-full pr-10 pl-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
                <button
                    type="button"
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => {
                        setText("");
                        onSearch("");
                        inputRef.current?.focus();
                    }}
                >
                    <X className="size-4" />
                </button>
            )}
        </form>
    );
}
