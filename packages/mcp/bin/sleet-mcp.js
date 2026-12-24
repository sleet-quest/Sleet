#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { connect, explain } from '../src/core.js';
import { createServer } from '../src/server.js';

// stdout belongs to the protocol, so words for people go to stderr
try {
  const ctx = connect(process.env);
  // serves apps that open with the older initialize handshake and apps that speak the 2026-07-28 protocol
  serveStdio(() => createServer(ctx));
} catch (error) {
  console.error(explain(error));
  process.exitCode = 1;
}
