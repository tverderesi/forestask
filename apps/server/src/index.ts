import { createPublicServer } from "./publicApp";

const port = Number(process.env.PORT ?? "4000");
const server = createPublicServer();

server.listen(port, "0.0.0.0", () => {
  console.info(`Server started on port ${(server.address() as { port: number }).port}`);
});
