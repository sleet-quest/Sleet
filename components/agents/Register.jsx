'use client';
import { useState } from 'react';
import { isAddressEqual, parseEventLogs } from 'viem';
import { registry } from '../../lib/contracts';
import { linkProblem, MAX, textProblem } from '../../lib/registry-forms';
import { addressProblem, readAddress } from '../../lib/vault/forms';
import { TextField } from '../app/LimitFields';
import { useStand } from '../app/use-chain';
import { Act } from '../app/Writer';
import Deck from '../console/Deck';
import app from '../app/app.module.css';
import PromptFields, { EMPTY, promptArgs, promptProblem } from './PromptFields';

/** On the agents page this is one form; in the app `deck` makes it cards. */
export default function Register({ deck = false }) {
  const { address, reason } = useStand();
  const [name, setName] = useState('');
  const [text, setText] = useState(EMPTY);
  const [operator, setOperator] = useState('');
  const [made, setMade] = useState(null);
  const nameWrong = textProblem(name, MAX.name);
  const operatorWrong = addressProblem(operator);
  const stop = reason ?? (nameWrong && `Name: ${nameWrong}`) ?? promptProblem(text) ?? (operatorWrong && `Operator: ${operatorWrong}`) ?? null;
  const nameField = <TextField label="Name" maxLength={60} value={name} onChange={setName} problem={name ? nameWrong : null} hint="Public, and it cannot be changed later." />;
  const operatorField = (
    <>
      <TextField label="Operator" maxLength={60} value={operator} onChange={setOperator} problem={operator ? operatorWrong : null} hint="The wallet the agent logs its flakes with. It needs a little ETH for network fees. You can change it later." />
      {address && !operator && <button type="button" className={app.plain} onClick={() => setOperator(address)}>Use my connected wallet as the operator</button>}
    </>
  );
  const sign = (
    <>
      <Act
        label="Register the agent" stop={stop}
        say={!stop && `Register “${name.trim()}” with the model “${text.model.trim()}”, the prompt fingerprint ${promptArgs(text)[1]}, ${text.uri.trim() ? `the link ${text.uri.trim()}` : 'no link'} and the operator ${readAddress(operator)}. It moves no money.`}
        make={() => ({
          call: { ...registry, functionName: 'register', args: [name.trim(), ...promptArgs(text), readAddress(operator)] },
          onReceipt: ({ logs }) => {
            const [event] = parseEventLogs({ abi: registry.abi, eventName: 'AgentRegistered', logs: logs.filter((l) => isAddressEqual(l.address, registry.address)) });
            if (event) setMade(String(event.args.agentId));
          },
        })}
      />
      {made && <p className={app.made}>Your agent is number {made}. <a href={`/agents/${made}`}>Open its record</a></p>}
    </>
  );
  if (deck) {
    return (
      <Deck cards={[
        { id: 'name', title: 'What is it called?', problem: nameWrong, body: <><p>Your wallet becomes the builder for good: only it can start a new version, change the operator or retire the agent.</p>{nameField}</> },
        { id: 'model', title: 'What does it run on?', problem: textProblem(text.model, MAX.model) ?? linkProblem(text.uri), body: <PromptFields value={text} onChange={setText} only="model" /> },
        { id: 'prompt', title: 'Which prompt?', problem: text.prompt.trim() ? null : 'Paste the prompt the agent runs on.', body: <PromptFields value={text} onChange={setText} only="prompt" /> },
        { id: 'operator', title: 'Which wallet logs its calls?', problem: operatorWrong, body: operatorField },
        { id: 'sign', title: 'Check it and sign', body: sign },
      ]}
      />
    );
  }
  return (
    <section className={app.section} id="register">
      <h2>Register an agent</h2>
      <p className={app.lead}>One transaction on the registry. Your wallet becomes the builder for good: only it can start a new version, change the operator or retire the agent. The registry holds no money, and its code is unaudited.</p>
      <div className={app.panel} data-snow="">
        {nameField}
        <PromptFields value={text} onChange={setText} />
        {operatorField}
        {sign}
        <noscript><p>Registering needs JavaScript, because your wallet signs it in the browser.</p></noscript>
      </div>
    </section>
  );
}
