/** Demo data is served only when MOCK is exactly "1". There is no fallback. */
export const isMock = () => process.env.MOCK === "1";

export const backendUrl = () => process.env.BACKEND_URL?.replace(/\/+$/, "") ?? null;
