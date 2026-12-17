import { createMD5 } from "hash-wasm";

const READ_CHUNK_SIZE = 8 * 1024 * 1024;

self.onmessage = async (ev: MessageEvent<{ file: File }>) => {
    const { file } = ev.data;

    try {
        const hasher = await createMD5();
        hasher.init();

        let offset = 0;
        while (offset < file.size) {
            const end = Math.min(offset + READ_CHUNK_SIZE, file.size);
            const buf = await file.slice(offset, end).arrayBuffer();
            hasher.update(new Uint8Array(buf));
            offset = end;

            const percent = Math.round((offset / file.size) * 100);
            self.postMessage({ type: "progress", percent });
        }

        const hash = hasher.digest("hex");
        self.postMessage({ type: "done", hash });
    } catch (err) {
        self.postMessage({ type: "error", message: err instanceof Error ? err.message : String(err) });
    }
};
