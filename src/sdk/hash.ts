export function hashFile(file: File, onProgress?: (percent: number) => void): Promise<string> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL("./hashWorker.ts", import.meta.url), { type: "module" });

        worker.onmessage = (ev: MessageEvent<{ type: string; percent?: number; hash?: string; message?: string }>) => {
            const { type } = ev.data;

            if (type === "progress") {
                onProgress?.(ev.data.percent ?? 0);
                return;
            }

            if (type === "done") {
                worker.terminate();
                resolve(ev.data.hash!);
                return;
            }

            if (type === "error") {
                worker.terminate();
                reject(new Error(ev.data.message ?? "Hashing failed"));
            }
        };

        worker.onerror = (err) => {
            worker.terminate();
            reject(err.error ?? new Error("Hashing worker error"));
        };

        worker.postMessage({ file });
    });
}
