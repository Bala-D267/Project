import { ethers } from "ethers";

// Returns a signer for ONE specific account.
//
// Why this exists: the Bank Portal and Customer Portal run on the same
// address (localhost:5173), so MetaMask treats them as a single site
// with a single list of connected accounts. Selecting a different
// account inside the MetaMask window does NOT change which account the
// site sees — it keeps seeing whichever account it was first connected
// with (usually the Bank). provider.getSigner() with no argument just
// takes the first connected account, which is how the Customer Portal
// ended up signing as the Bank.
//
// Fix: ask for the exact account we need. If the site isn't connected
// to it yet, open MetaMask's account picker so the user can add it.
export async function getSignerForAddress(expectedAddress, chainId = 1337) {
  if (!window.ethereum) {
    throw new Error("MetaMask is not installed.");
  }

  const provider = new ethers.providers.Web3Provider(window.ethereum);
  let accounts = await provider.send("eth_requestAccounts", []);

  const network = await provider.getNetwork();
  if (network.chainId !== chainId) {
    throw new Error(
      `Wrong network. Switch MetaMask to Ganache (Chain ID ${chainId}). Current chain: ${network.chainId}`
    );
  }

  const isConnected = (list) =>
    list.some((a) => a.toLowerCase() === expectedAddress.toLowerCase());

  if (!isConnected(accounts)) {
    // Opens MetaMask's "choose accounts" prompt.
    await provider.send("wallet_requestPermissions", [{ eth_accounts: {} }]);
    accounts = await provider.send("eth_requestAccounts", []);
  }

  if (!isConnected(accounts)) {
    throw new Error(
      `Your registered wallet ${expectedAddress} is not connected to this site. Click again, then tick that account in the MetaMask popup and press Connect.`
    );
  }

  return {
    provider,
    signer: provider.getSigner(expectedAddress),
    address: expectedAddress
  };
}