import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { getUploadStatus } from "@/services/upload.api";
import { updateVideoDetails, type VideoVisibility } from "@/services/video.api";
import { VISIBILITY_OPTIONS } from "./visibility";

const TITLE_MAX = 100;
const DESCRIPTION_MAX = 5000;

type Details = { title: string; description: string; visibility: VideoVisibility };

function DetailsForm({
    uploadId,
    token,
    initial,
    placeholderTitle,
    onDone,
}: {
    uploadId: string;
    token?: string;
    initial: Details;
    placeholderTitle: string;
    onDone: () => void;
}) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState(initial);

    const save = useMutation({
        mutationFn: () => {
            // Send only what changed.
            const patch = Object.fromEntries(
                (Object.keys(form) as (keyof Details)[])
                    .filter((k) => form[k] !== initial[k])
                    .map((k) => [k, form[k]])
            );
            return updateVideoDetails(uploadId, token, patch);
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["videos"] });
            void queryClient.invalidateQueries({ queryKey: ["upload-details", uploadId] });
            toast.success("Details saved");
            onDone();
        },
        onError: (err) => toast.error("Could not save details", { description: err.message }),
    });

    const dirty = (Object.keys(form) as (keyof Details)[]).some((k) => form[k] !== initial[k]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (dirty) save.mutate();
        else onDone();
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
                <span className="flex justify-between text-sm font-medium">
                    Title
                    <span className="font-normal tabular-nums text-muted-foreground">
                        {form.title.length}/{TITLE_MAX}
                    </span>
                </span>
                <Input
                    value={form.title}
                    maxLength={TITLE_MAX}
                    placeholder={placeholderTitle}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    autoFocus
                />
                <span className="text-xs text-muted-foreground">Leave empty to use the file name.</span>
            </label>

            <label className="flex flex-col gap-1.5">
                <span className="flex justify-between text-sm font-medium">
                    Description
                    <span className="font-normal tabular-nums text-muted-foreground">
                        {form.description.length}/{DESCRIPTION_MAX}
                    </span>
                </span>
                <textarea
                    value={form.description}
                    maxLength={DESCRIPTION_MAX}
                    rows={5}
                    placeholder="Tell viewers about your video"
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="min-h-24 w-full resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
                />
            </label>

            <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-sm font-medium">Visibility</legend>
                {VISIBILITY_OPTIONS.map((o) => (
                    <label
                        key={o.value}
                        className={cn(
                            "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                            form.visibility === o.value ? "border-primary bg-muted" : "hover:bg-muted/50"
                        )}
                    >
                        <input
                            type="radio"
                            name="visibility"
                            value={o.value}
                            checked={form.visibility === o.value}
                            onChange={() => setForm({ ...form, visibility: o.value })}
                            className="sr-only"
                        />
                        <o.icon className="mt-0.5 size-4 shrink-0" />
                        <span className="flex flex-col">
                            <span className="text-sm font-medium">{o.label}</span>
                            <span className="text-xs text-muted-foreground">{o.hint}</span>
                        </span>
                    </label>
                ))}
            </fieldset>

            <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={onDone}>
                    Cancel
                </Button>
                <Button type="submit" disabled={save.isPending || !dirty}>
                    {save.isPending && <Loader2 className="animate-spin" />}
                    Save
                </Button>
            </div>
        </form>
    );
}

// Owner-only editor for a video's title, description and visibility. Loads the
// current values itself (owner status endpoint). Pass the upload token when this
// browser has it; without one the signed-in uploader's access token is used.
export function VideoDetailsDialog({
    uploadId,
    token,
    open,
    onOpenChange,
}: {
    uploadId: string;
    token?: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { data, status, error } = useQuery({
        queryKey: ["upload-details", uploadId],
        queryFn: ({ signal }) => getUploadStatus(uploadId, token, signal),
        enabled: open,
        staleTime: 0,
    });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Video details</DialogTitle>
                    <DialogDescription>Change how your video appears and who can watch it.</DialogDescription>
                </DialogHeader>
                {status === "pending" && (
                    <div className="flex justify-center py-10">
                        <Loader2 className="size-6 animate-spin text-muted-foreground" />
                    </div>
                )}
                {status === "error" && <p className="text-sm text-destructive">{error.message}</p>}
                {data && (
                    <DetailsForm
                        // fresh form state each time the dialog opens with new data
                        key={`${data.title}|${data.description}|${data.visibility}`}
                        uploadId={uploadId}
                        token={token}
                        placeholderTitle={data.filename.replace(/\.[^.]+$/, "")}
                        initial={{
                            title: data.title ?? "",
                            description: data.description ?? "",
                            visibility: data.visibility,
                        }}
                        onDone={() => onOpenChange(false)}
                    />
                )}
            </DialogContent>
        </Dialog>
    );
}
