import { readFileSync } from "node:fs";
import type { Express } from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { app } from "../app.ts";
import { OPENAPI_PATH } from "./docs.router.ts";

type Spec = { openapi: string; paths: Record<string, Record<string, unknown>> };

const METHODS = ["get", "post", "put", "patch", "delete"];

const spec = parse(readFileSync(OPENAPI_PATH, "utf8")) as Spec;

type Layer = {
  name: string;
  // Mount path of a router layer; "/" for plain middleware.
  rawPath: string;
  route?: { path: string; methods: Record<string, boolean> };
  handle: { stack?: Layer[] };
};

function mountPath(layer: Layer): string {
  return layer.rawPath === "/" ? "" : layer.rawPath;
}

function collectRoutes(layers: Layer[], prefix: string): string[] {
  return layers.flatMap((layer) => {
    if (layer.route !== undefined) {
      const route = layer.route;
      return Object.keys(route.methods).map((method) =>
        `${method.toUpperCase()} ${prefix}${route.path}`.replace(
          /:(\w+)/g,
          "{$1}",
        ),
      );
    }
    if (layer.name === "router" && layer.handle.stack !== undefined) {
      return collectRoutes(layer.handle.stack, prefix + mountPath(layer));
    }
    return [];
  });
}

function expressRoutes(): string[] {
  const router = (app as Express & { router: { stack: Layer[] } }).router;
  return collectRoutes(router.stack, "")
    .filter((route) => !route.split(" ")[1]?.startsWith("/docs"))
    .map((route) => route.replace(/\/$/, ""))
    .sort();
}

function specRoutes(): string[] {
  return Object.entries(spec.paths)
    .flatMap(([path, item]) =>
      Object.keys(item)
        .filter((key) => METHODS.includes(key))
        .map((method) => `${method.toUpperCase()} ${path}`),
    )
    .sort();
}

describe("docs/openapi.yaml", () => {
  it("is an OpenAPI 3.1 document", () => {
    expect(spec.openapi).toMatch(/^3\.1\./);
  });

  it("describes exactly the routes of the app", () => {
    expect(specRoutes()).toEqual(expressRoutes());
  });
});

describe("GET /docs/openapi.yaml", () => {
  it("serves the file without a session", async () => {
    const res = await request(app).get("/docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.type).toBe("application/yaml");
    expect(res.text).toBe(readFileSync(OPENAPI_PATH, "utf8"));
  });
});

describe("GET /docs/", () => {
  it("serves Swagger UI without a session", async () => {
    const res = await request(app).get("/docs/");

    expect(res.status).toBe(200);
    expect(res.type).toBe("text/html");
    expect(res.text).toContain("swagger-ui");
  });
});

describe("unknown route", () => {
  it("still returns 404", async () => {
    const res = await request(app).get("/nope");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ message: "Route not found" });
  });
});
