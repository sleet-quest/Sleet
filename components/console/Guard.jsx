'use client';
import { Component } from 'react';
import app from '../app/app.module.css';

/** One function that breaks stays one function: the others, and a transaction that is on its way, go on. */
export default class Guard extends Component {
  state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error) {
    console.error('[function]', error?.name, error?.message);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className={app.gate} role="alert">
        <p>This function stopped working on the page. The vault itself is on the chain and is not affected.</p>
        <button type="button" className={app.solid} onClick={() => this.setState({ broken: false })}>Open it again</button>
      </div>
    );
  }
}
