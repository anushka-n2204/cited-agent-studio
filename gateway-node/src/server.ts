import { buildGatewayApp } from "./app.js";

async function start() {
  const { app, config } = await buildGatewayApp();
  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

void start();
