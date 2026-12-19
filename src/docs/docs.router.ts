import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { parse } from "yaml";

export const OPENAPI_PATH = join(
  import.meta.dirname,
  "..",
  "..",
  "docs",
  "openapi.yaml",
);

const openapiText = readFileSync(OPENAPI_PATH, "utf8");
const openapiDocument = parse(openapiText) as swaggerUi.JsonObject;

export const docsRouter = Router();

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("application/yaml").send(openapiText);
});
docsRouter.use("/", swaggerUi.serve, swaggerUi.setup(openapiDocument));
