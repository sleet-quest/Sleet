import Doc, { Code } from '../../../components/docs/Doc';
import { clock, contractsReady, factory, registry } from '../../../lib/contracts';
import { docMeta } from '../../../lib/docs/pages';
import { setupSample } from '../../../lib/docs/samples';
import { CONTRACT_SOURCE, onBlockscout } from '../../../lib/links';

export const metadata = docMeta('contracts', 'Addresses, ABIs and how to check the code yourself.');

const LIST = [
  ['SleetClock', clock, '1_SleetClock.sol', 'The trading sessions and the phase.'],
  ['SleetRegistry', registry, '2_SleetRegistry.sol', 'Agents and their flakes.'],
  ['SleetVaultFactory', factory, '3_SleetVaultFactory.sol', 'Creates vaults, at most 10 for each wallet.'],
];
const ABIS = ['SleetClock', 'SleetRegistry', 'SleetVault', 'SleetVaultFactory'];

export default function Page() {
  return (
    <Doc slug="contracts" lead="Four contracts in three files, written in Solidity 0.8.28. They are unaudited. None of them can be upgraded.">
      <h2>Addresses on Robinhood Chain</h2>
      {contractsReady ? (
        <dl>
          {LIST.map(([name, { address }, , what]) => (
            <div key={name}><dt>{name}</dt><dd>{what}<br /><a href={onBlockscout(address)} target="_blank" rel="noreferrer"><code>{address}</code></a></dd></div>
          ))}
        </dl>
      ) : <p>Contracts are not deployed yet. Their addresses will stand here.</p>}
      <p>
        The chain ID is 4663. Each vault is its own contract with its own address. Ask the factory’s <code>isVault(address)</code> before you trust one: anybody can deploy a contract that looks like a vault.
      </p>
      <h2>ABIs</h2>
      <ul>{ABIS.map((name) => <li key={name}><a href={`/docs/abi/${name}.json`} download>Download {name}.json</a></li>)}</ul>
      <h2>Check the wiring</h2>
      <p>This program needs no key. It reads the facts these docs rely on. Install viem first, as in the <a href="/docs/quick-start">quick start</a>.</p>
      {contractsReady ? <Code label="check-setup.mjs">{setupSample({ clock: clock.address, factory: factory.address })}</Code> : <p>It appears here once the contracts are deployed.</p>}
      <h2 id="verify">Check the source</h2>
      <p>
        Open an address on Blockscout and look at its Contract tab. If the source is verified, Blockscout has compiled it and found the same code on the chain. Compare it with <a href={CONTRACT_SOURCE} target="_blank" rel="noreferrer">the
        files on GitHub</a>. If it is not verified yet, anyone can do it, also you:
      </p>
      <ol>
        <li>On the Contract tab, choose to verify and publish, then Solidity, single file.</li>
        <li>Paste the file: {LIST.map(([name, , file], i) => <span key={name}>{i > 0 && ', '}<code>{file}</code> for {name}</span>)}. A vault is in the factory’s file, as <code>SleetVault</code>.</li>
        <li>Compiler 0.8.28, optimization on with 200 runs, EVM version paris, licence MIT.</li>
        <li>
          Constructor arguments: none for the clock and the registry. The factory takes the clock’s address and the ETH cap in wei. A vault takes its owner, the clock’s address and the cap.
        </li>
      </ol>
      <h2>Who has power over what</h2>
      <dl>
        <div><dt>Clock</dt><dd>Its owner can add later sessions and pass the ownership on.</dd></div>
        <div><dt>Registry</dt><dd>Nobody. A builder controls only their own agents.</dd></div>
        <div><dt>Factory</dt><dd>Nobody. The clock and the cap are fixed.</dd></div>
        <div><dt>Vault</dt><dd>Only its owner, who cannot be changed.</dd></div>
      </dl>
    </Doc>
  );
}
