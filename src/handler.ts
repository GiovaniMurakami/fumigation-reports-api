import serverless from "serverless-http";
import { criarAplicacao } from "./app";

export const handler = serverless(criarAplicacao(), { binary: ["image/*", "application/octet-stream"] });
