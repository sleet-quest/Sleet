#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { connect, explain } from '../src/core.js';
import { createServer } from '../src/server.js';

// stdout belongs to the protocol, so words for people go to stderr
try {
  await createServer(connect(process.env)).connect(new StdioServerTransport());
} catch (error) {
  console.error(explain(error));
  process.exitCode = 1;
}
