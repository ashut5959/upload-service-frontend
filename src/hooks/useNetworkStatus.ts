import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

type NetworkOptions = {
    onOffline?: () => void;
    onOnline?: () => void;
    notify?: boolean;
};

export function useNetworkStatus(options?: NetworkOptions) {
    const [isOnline, setIsOnline] = useState<boolean>(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );

    // Latest options without re-subscribing the window listeners on every render.
    const optionsRef = useRef(options);
    useEffect(() => {
        optionsRef.current = options;
    });

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);
            if (optionsRef.current?.notify !== false) {
                toast.success("Network online", { description: "Resuming uploads" });
            }
            optionsRef.current?.onOnline?.();
        };

        const handleOffline = () => {
            setIsOnline(false);
            if (optionsRef.current?.notify !== false) {
                toast.error("Network offline", { description: "Uploads paused" });
            }
            optionsRef.current?.onOffline?.();
        };

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);

        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);

    return { isOnline };
}
