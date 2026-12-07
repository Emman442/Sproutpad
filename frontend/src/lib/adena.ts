// src/lib/adena.ts
export interface AdenaAccount {
  address: string;
  coins: string;
  chainId: string;
  status: string;
}

interface AdenaApi {
  AddEstablish: (siteName: string) => Promise<{ code: number; status: string; message: string }>;
  GetAccount: () => Promise<{ code: number; data: AdenaAccount; message: string }>;
  SwitchNetwork?: (chainId: string) => Promise<{ code: number; message: string }>;
  DoContract: (params: {
    messages: Array<{
      type: string;
      value: Record<string, unknown>;
    }>;
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }) => Promise<{ code: number; data: { hash: string }; message: string }>;
}

function getAdena(): AdenaApi | undefined {
  return (window as unknown as { adena?: AdenaApi }).adena;
}

// Wait up to 1.5s for Adena extension to inject window.adena
export async function waitForAdena(timeoutMs = 1500): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (getAdena()) return true;

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((r) => setTimeout(r, 100));
    if (getAdena()) return true;
  }
  return false;
}

export async function connectAdena(): Promise<AdenaAccount> {
  const installed = await waitForAdena();
  const adena = typeof window !== "undefined" ? getAdena() : undefined;
  if (!installed || !adena) {
    throw new Error("ADENA_NOT_INSTALLED");
  }

  // 1. Request site connection approval (code 0 = success, 4001 = already connected)
  const establish = await adena.AddEstablish("Sproutpad");
  if (establish.code !== 0 && establish.code !== 4001) {
    throw new Error(establish.message || "Failed to connect Adena");
  }

  // 2. Ensure wallet is on onyx-1 if SwitchNetwork is supported
  if (adena.SwitchNetwork) {
    await adena.SwitchNetwork("onyx-1").catch(() => {});
  }

  // 3. Fetch connected address & chainId
  const accountRes = await adena.GetAccount();
  if (accountRes.code !== 0 || !accountRes.data?.address) {
    throw new Error(accountRes.message || "Could not read Adena account");
  }

  return accountRes.data;
}