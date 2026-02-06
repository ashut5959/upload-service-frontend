import { useEffect, useState } from "react";

export type NetworkQuality = {
    effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
    downlink?: number;
    rtt?: number;
    saveData?: boolean;
    isCellular?: boolean;
};

export function useNetworkQuality(): NetworkQuality {
    const [quality, setQuality] = useState<NetworkQuality>({});

    useEffect(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const conn =
            (navigator as any).connection ||
            (navigator as any).mozConnection ||
            (navigator as any).webkitConnection;

        if (!conn) return;

        const update = () =>
            setQuality({
                effectiveType: conn.effectiveType,
                downlink: conn.downlink,
                rtt: conn.rtt,
                saveData: conn.saveData,
                isCellular: ["slow-2g", "2g", "3g"].includes(conn.effectiveType),
            });

        update();
        conn.addEventListener("change", update);
        return () => conn.removeEventListener("change", update);
    }, []);

    return quality;
}
