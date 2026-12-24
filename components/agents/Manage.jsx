'use client';
import { useState } from 'react';
import { contractsReady, registry } from '../../lib/contracts';
import { addressProblem, readAddress } from '../../lib/vault/forms';
import { chain } from '../../lib/wallet/config';
import { TextField } from '../app/LimitFields';
import { useReads, useStand } from '../app/use-chain';
import { Act } from '../app/Writer';
import app from '../app/app.module.css';
import PromptFields, { EMPTY, promptArgs, promptProblem } from './PromptFields';

/** The builder's three writes. Who may do them is read from the chain, not from our copy. */
export default function Manage({ id }) {
  const { address, reason } = useStand();
  const { step, values: [agent] } = useReads(contractsReady ? [{ ...registry, functionName: 'agent', args: [BigInt(id)], chainId: chain.id }] : []);
  const [text, setText] = useState(EMPTY);
  const [operator, setOperator] = useState('');
  const [sure, setSure] = useState(false);

  const stop = reason
    ?? (step === 'reading' ? 'Reading this agent from the chain.' : null)
    ?? (!agent ? 'The chain did not answer about this agent. This page tries again every 15 seconds.' : null)
    ?? (agent.retired ? 'This agent is retired, so nothing about it can change.' : null)
    ?? (agent.builder !== address ? `Only the builder can change this agent. Connect ${agent.builder}.` : null);
  const operatorWrong = addressProblem(operator, agent ? { [agent.operator]: 'This is the operator already.' } : {});
  const call = (functionName, ...args) => ({ call: { ...registry, functionName, args: [BigInt(id), ...args] } });

  return (
    <section className={app.section}>
      <h2>For the builder</h2>
      {stop ? <p>{stop}</p> : (
        <div className={app.money}>
          <div className={app.panel}>
            <h2>Start a new version</h2>
            <p>For a new model or prompt. The record starts from zero, and the old one stays readable.</p>
            <PromptFields value={text} onChange={setText} />
            <Act
              label="Start a new version" stop={promptProblem(text)}
              say={!promptProblem(text) && `Start version ${agent.version + 1} of agent ${id} with the model “${text.model.trim()}”, the prompt fingerprint ${promptArgs(text)[1]} and ${text.uri.trim() ? `the link ${text.uri.trim()}` : 'no link'}.`}
              make={() => call('revise', ...promptArgs(text))} onEnd={(end) => end === 'confirmed' && setText(EMPTY)}
            />
          </div>
          <div className={app.panel}>
            <h2>Set the operator</h2>
            <p className={app.hint}>Now {agent.operator}</p>
            <TextField label="New operator" maxLength={60} value={operator} onChange={setOperator} problem={operator ? operatorWrong : null} hint="From the next block on, only this wallet can log flakes for the agent." />
            <Act
              label="Set the operator" stop={operatorWrong && `New operator: ${operatorWrong}`}
              say={!operatorWrong && `Let ${readAddress(operator)} log flakes for agent ${id}, and stop ${agent.operator}.`}
              make={() => call('setOperator', readAddress(operator))} onEnd={(end) => end === 'confirmed' && setOperator('')}
            />
            <h2>Retire the agent</h2>
            <label className={app.stop}><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I know this cannot be undone</label>
            <Act
              label="Retire the agent" quiet stop={sure ? null : 'Tick the box first.'}
              say={`Retire agent ${id} for good. Its record stays, and nothing can be added to it.`}
              make={() => call('retire')}
            />
          </div>
        </div>
      )}
    </section>
  );
}
