import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { ContinueWatching } from "./ContinueWatching";
import { VideoGrid } from "./VideoGrid";
import { VideoSearchBar } from "./VideoSearchBar";

const route = getRouteApi("/videos");

export function VideosPage() {
    const { q = "" } = route.useSearch();
    const navigate = useNavigate({ from: "/videos" });
    // Typing replaces the history entry: each pause in typing isn't its own back step.
    const search = (next: string) => void navigate({ search: next ? { q: next } : {}, replace: true });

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
                <ContinueWatching />
            )}
            <VideoGrid q={q} onClearSearch={() => search("")} />
        </div>
    );
}
