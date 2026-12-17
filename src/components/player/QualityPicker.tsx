import { cn } from "@/lib/utils";
import { AUTO_QUALITY, type Quality } from "@/hooks/useHls";

export function QualityPicker({
    qualities,
    selected,
    onChoose,
    playingLabel,
}: {
    qualities: Quality[];
    selected: number;
    onChoose: (index: number) => void;
    playingLabel: string | null;
}) {
    if (qualities.length === 0) return null;
    return (
        <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Quality</span>
            {[{ index: AUTO_QUALITY, label: "Auto" }, ...qualities].map((q) => (
                <button
                    key={q.index}
                    type="button"
                    onClick={() => onChoose(q.index)}
                    aria-pressed={selected === q.index}
                    className={cn(
                        "rounded-md border px-2.5 py-1 font-medium tabular-nums transition-colors",
                        selected === q.index ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
                    )}
                >
                    {q.label}
                </button>
            ))}
            {playingLabel && <span className="ml-auto text-muted-foreground tabular-nums">Now playing {playingLabel}</span>}
        </div>
    );
}
