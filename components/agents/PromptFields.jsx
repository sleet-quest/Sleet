'use client';
import { fingerprint, linkProblem, MAX, textProblem } from '../../lib/registry-forms';
import { TextField } from '../app/LimitFields';
import app from '../app/app.module.css';

export const EMPTY = { model: '', prompt: '', uri: '' };

/** The first thing wrong with the model, prompt and link, or null. */
export const promptProblem = ({ model, prompt, uri }) => {
  const m = textProblem(model, MAX.model);
  const u = linkProblem(uri);
  return (m && `Model: ${m}`) ?? (!prompt.trim() ? 'Prompt: Paste the prompt the agent runs on.' : null) ?? (u && `Link: ${u}`) ?? null;
};
export const promptArgs = ({ model, prompt, uri }) => [model.trim(), fingerprint(prompt), uri.trim()];

/** Model, prompt and link. The prompt is only ever held here, in the page's memory. `only` shows the prompt, or the other two. */
export default function PromptFields({ value, onChange, only }) {
  const set = (field) => (text) => onChange({ ...value, [field]: text });
  return (
    <>
      {only !== 'prompt' && <TextField label="Model" maxLength={60} value={value.model} onChange={set('model')} problem={value.model ? textProblem(value.model, MAX.model) : null} hint="A claim, stored on chain for everyone to read. Nothing there can prove it." />}
      {only !== 'model' && (
        <>
          <TextField label="Prompt" rows={only ? 3 : 6} value={value.prompt} onChange={set('prompt')} hint="The text never leaves this page. Your browser makes a keccak256 fingerprint of it, and only that goes on chain. Keep the text yourself: we cannot give it back." />
          <p className={app.full}>Fingerprint: {value.prompt.trim() ? fingerprint(value.prompt) : 'none yet'}</p>
        </>
      )}
      {only !== 'prompt' && <TextField label="Link, optional" maxLength={300} value={value.uri} onChange={set('uri')} problem={linkProblem(value.uri)} hint="A page about the agent. It is public too." />}
    </>
  );
}
