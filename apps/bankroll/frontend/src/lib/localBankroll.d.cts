declare const adapter: { createLocalBankrollHandler(storage: Pick<Storage, "getItem" | "setItem">): (relative: string, init: RequestInit) => Promise<Response | undefined> };
export default adapter;
