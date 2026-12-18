import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { engagementApi, type VideoStats } from "@/services/engagement.api";

const compact = new Intl.NumberFormat(undefined, { notation: "compact" });

// Like / unlike a video (engagement-service). Optimistic: the count moves at
// once and is put back if the request fails. Signed out, it sends you to log in.
export function LikeButton({ videoId }: { videoId: string }) {
  const auth = useAuth();
  const signedIn = auth.status === "signedIn";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Keyed by who is asking: "liked" differs per user.
  const key = ["engagement", "stats", videoId, auth.user?.id ?? null];

  const { data, isError } = useQuery({
    queryKey: key,
    queryFn: () => engagementApi.stats(videoId),
    enabled: auth.status !== "loading",
    staleTime: 15_000,
    retry: 1,
  });

  const mutation = useMutation({
    mutationFn: (like: boolean) => engagementApi.setLike(videoId, like),
    onMutate: async (like) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<VideoStats>(key);
      if (previous)
        queryClient.setQueryData<VideoStats>(key, {
          ...previous,
          liked: like,
          likes: Math.max(
            0,
            previous.likes + (like === !!previous.liked ? 0 : like ? 1 : -1),
          ),
        });
      return { previous };
    },
    onError: (err, _like, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
      toast.error("Couldn't save your like", {
        description: err instanceof Error ? err.message : String(err),
      });
    },
    onSuccess: (stats) => queryClient.setQueryData(key, stats),
  });

  // The video page works without engagement-service; the button just hides.
  if (isError) return null;

  const liked = !!data?.liked;
  const onClick = () => {
    if (!signedIn) {
      void navigate({
        to: "/login",
        search: { redirect: `/watch/${videoId}` },
      });
      return;
    }
    mutation.mutate(!liked);
  };

  return (
    <Button
      variant={liked ? "secondary" : "outline"}
      size="sm"
      onClick={onClick}
      disabled={!data || mutation.isPending}
      aria-pressed={liked}
      title={signedIn ? (liked ? "Unlike" : "Like") : "Sign in to like"}
    >
      <ThumbsUp className={cn(liked && "fill-current")} />
      {data ? compact.format(data.likes) : "—"}
    </Button>
  );
}
