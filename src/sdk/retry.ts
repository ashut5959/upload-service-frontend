export async function backoff(attempt: number) {
    // base 150ms, exponential
    const ms = Math.round(150 * Math.pow(2, attempt - 1));
    return new Promise((res) => setTimeout(res, ms));
}
