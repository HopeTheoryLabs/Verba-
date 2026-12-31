import http from 'node:http';
import pkg from '../package.json' with { type: 'json' };
import { createVerbaRuntime } from '../src/server/bootstrap.ts';

const { verba } = createVerbaRuntime({
  version: pkg.version,
  forceProduction: true,
  requireStatelessTicketSecret: true,
});

verba.handleErrors();

const server = http.createServer(verba.app);
verba.attachWebSockets(server);

export default server;
