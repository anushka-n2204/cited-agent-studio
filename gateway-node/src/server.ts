import { buildGatewayApp } from "./app.js";
import { loadConfig } from "./config.js";
import { startGatewayTelemetry, stopGatewayTelemetry } from "./telemetry.js";

async function start() {
  const config = loadConfig();
  startGatewayTelemetry(config);

  const { app } = await buildGatewayApp({ config });
  const shutdown = async () => {
    await app.close();
    await stopGatewayTelemetry();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  try {
    await app.listen({ host: config.host, port: config.port });
  } catch (err) {
    app.log.error(err);
    await stopGatewayTelemetry();
    process.exit(1);
  }
}

void start();
