import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./root";
import { WatchPage } from "@/components/videos/WatchPage";

export const watchRoute = createRoute({
    path: "/watch/$videoId",
    getParentRoute: () => rootRoute,
    component: function Watch() {
        const { videoId } = watchRoute.useParams();
        return <WatchPage videoId={videoId} />;
    },
});
