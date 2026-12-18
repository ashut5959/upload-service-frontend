import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import type { VideoSort } from "@/services/video.api";
import { ContinueWatching } from "./ContinueWatching";
import { VideoGrid } from "./VideoGrid";
import { VideoSearchBar } from "./VideoSearchBar";

const route = getRouteApi("/videos");

const SORTS: { value: VideoSort; label: string }[] = [
    { value: "latest", label: "Latest" },
    { value: "trending", label: "Trending" },
    { value: "popular", label: "Most viewed" },
];

// YouTube-style filter chips for the feed order.
function SortChips({ value, onChange }: { value: VideoSort; onChange: (sort: VideoSort) => void }) {
    return (
        <div role="radiogroup" aria-label="Sort videos" className="flex flex-wrap gap-2">
            {SORTS.map((s) => (
                <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={value === s.value}
                    onClick={() => onChange(s.value)}
                    className={cn(
                        "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                        value === s.value
                            ? "bg-foreground text-background"
                            : "bg-muted text-foreground hover:bg-muted-foreground/15"
                    )}
                >
                    {s.label}
                </button>
            ))}
        </div>
    );
}

export function VideosPage() {
    const { q = "", sort = "latest" } = route.useSearch();
    const navigate = useNavigate({ from: "/videos" });
    // Typing replaces the history entry: each pause in typing isn't its own back step.
    const search = (next: string) =>
        void navigate({ search: (prev) => ({ ...prev, q: next || undefined }), replace: true });
    const setSort = (next: VideoSort) =>
        void navigate({ search: (prev) => ({ ...prev, sort: next === "latest" ? undefined : next }) });

    return (
        <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <h1 className="text-2xl font-semibold tracking-tight">Videos</h1>
                <VideoSearchBar value={q} onSearch={search} />
            </div>
            {q ? (
                <p className="-mt-2 text-sm text-muted-foreground">
                    Results for <span className="font-medium text-foreground">“{q}”</span>
                </p>
            ) : (
                <>
                    <SortChips value={sort} onChange={setSort} />
                    {sort === "latest" && <ContinueWatching />}
                </>
            )}
            <VideoGrid q={q} sort={sort} onClearSearch={() => search("")} />
        </div>
    );
}
