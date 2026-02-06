export function scheduleResume(
    attempt: number,
    resume: () => void
) {
    const delay = Math.min(2 ** attempt * 1000, 30_000);
    return setTimeout(resume, delay);
}
