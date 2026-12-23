// The checks around one write, without React, so the end-to-end test runs the same code as the page.
import { encodeFunctionData } from 'viem';

/**
 * Asks the chain whether this would work, and throws if not. A call is { address, abi, functionName, args },
 * or { to, value } for plain ETH. Returns what the wallet should be given.
 */
export async function simulate(client, account, call) {
  if (!call.abi) {
    await client.call({ account, to: call.to, value: call.value });
    return { to: call.to, value: call.value };
  }
  const { address, abi, functionName, args = [] } = call;
  const { request } = await client.simulateContract({ account, address, abi, functionName, args });
  return { to: request.address, data: encodeFunctionData({ abi, functionName, args }) };
}
