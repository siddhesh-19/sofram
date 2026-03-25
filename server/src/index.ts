import { createServer } from "node:http";

import { config } from "./config";
import { createApp } from "./app";

const app = createApp();
const server = createServer(app);

server.listen(config.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ event: "server.started", port: config.PORT }));
});
