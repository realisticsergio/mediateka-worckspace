import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

const titles = (res: { body: unknown }): string[] =>
  (res.body as { items: { title: string }[] }).items.map((item) => item.title);

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });

  describe("sorted by rating", () => {
    // Created in this order, so "newest first" means the reverse.
    beforeEach(async () => {
      const items = [
        { title: "Low", status: "completed", rating: 1 },
        { title: "Mid", status: "completed", rating: 3 },
        { title: "Planned", status: "planned" },
        { title: "High1", status: "completed", rating: 5 },
        { title: "Unrated", status: "completed" },
        { title: "High2", status: "completed", rating: 5 },
      ];
      for (const item of items) {
        await agent.post("/media").send({ ...item, type: "book" });
      }
    });

    it("puts the highest rating first when order is not given", async () => {
      const res = await agent.get("/media?sort=rating");

      expect(res.status).toBe(200);
      expect(titles(res)).toEqual([
        "High2",
        "High1",
        "Mid",
        "Low",
        "Unrated",
        "Planned",
      ]);
    });

    it("treats order=desc as the default direction", async () => {
      const implicit = await agent.get("/media?sort=rating");
      const explicit = await agent.get("/media?sort=rating&order=desc");

      expect(titles(explicit)).toEqual(titles(implicit));
    });

    it("puts the lowest rating first with order=asc", async () => {
      const res = await agent.get("/media?sort=rating&order=asc");

      expect(titles(res)).toEqual([
        "Low",
        "Mid",
        "High2",
        "High1",
        "Unrated",
        "Planned",
      ]);
    });

    it("keeps items without a rating last in both directions", async () => {
      for (const order of ["asc", "desc"]) {
        const res = await agent.get(`/media?sort=rating&order=${order}`);

        expect(titles(res).slice(-2)).toEqual(["Unrated", "Planned"]);
      }
    });

    it("keeps the default order without sort", async () => {
      const res = await agent.get("/media");

      expect(titles(res)).toEqual([
        "High2",
        "Unrated",
        "High1",
        "Planned",
        "Mid",
        "Low",
      ]);
    });

    it("ignores order when sort is not given", async () => {
      const plain = await agent.get("/media");
      const res = await agent.get("/media?order=asc");

      expect(res.status).toBe(200);
      expect(titles(res)).toEqual(titles(plain));
    });

    it("rejects an unknown sort value", async () => {
      const res = await agent.get("/media?sort=title");

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("errors.sort");
    });

    it("rejects an unknown order value", async () => {
      const res = await agent.get("/media?sort=rating&order=up");

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("errors.order");
    });

    it("follows one global order across pages", async () => {
      const first = await agent.get("/media?sort=rating&page=1&perPage=4");
      const second = await agent.get("/media?sort=rating&page=2&perPage=4");

      expect([...titles(first), ...titles(second)]).toEqual([
        "High2",
        "High1",
        "Mid",
        "Low",
        "Unrated",
        "Planned",
      ]);
      expect(second.body).toMatchObject({ totalItems: 6, totalPages: 2 });
    });

    it("combines with the status filter", async () => {
      const res = await agent.get("/media?sort=rating&status=completed");

      expect(titles(res)).toEqual(["High2", "High1", "Mid", "Low", "Unrated"]);
      expect(res.body).toMatchObject({ totalItems: 5 });
    });
  });
  describe("filtered by type", () => {
    // Created in this order, so "newest first" means the reverse.
    beforeEach(async () => {
      const items = [
        { title: "Dune", type: "book", status: "completed", rating: 4 },
        { title: "Emma", type: "book", status: "planned" },
        { title: "Heat", type: "movie", status: "completed", rating: 5 },
        { title: "Dark", type: "series", status: "in_progress" },
        { title: "Hades", type: "game", status: "completed", rating: 3 },
        { title: "Fargo", type: "series", status: "completed", rating: 2 },
      ];
      for (const item of items) {
        await agent.post("/media").send(item);
      }
    });

    it("returns only items of the requested type", async () => {
      const books = await agent.get("/media?type=book");
      const series = await agent.get("/media?type=series");

      expect(books.status).toBe(200);
      expect(titles(books)).toEqual(["Emma", "Dune"]);
      expect(titles(series)).toEqual(["Fargo", "Dark"]);
    });

    it("returns every type when type is not given", async () => {
      const res = await agent.get("/media");

      expect(res.body).toMatchObject({ totalItems: 6 });
    });

    it("combines with the status filter", async () => {
      const res = await agent.get("/media?type=book&status=completed");

      expect(titles(res)).toEqual(["Dune"]);
      expect(res.body).toMatchObject({ totalItems: 1 });
    });

    it("keeps the rating order inside the filtered items", async () => {
      const res = await agent.get("/media?type=series&sort=rating");

      expect(titles(res)).toEqual(["Fargo", "Dark"]);
    });

    it("counts only the filtered items in the totals", async () => {
      const first = await agent.get("/media?type=series&page=1&perPage=1");
      const second = await agent.get("/media?type=series&page=2&perPage=1");

      expect(titles(first)).toEqual(["Fargo"]);
      expect(titles(second)).toEqual(["Dark"]);
      expect(first.body).toMatchObject({ totalItems: 2, totalPages: 2 });
    });

    it("returns an empty page when no item has the type", async () => {
      await prisma.mediaItem.deleteMany({ where: { type: "movie" } });

      const res = await agent.get("/media?type=movie");

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        items: [],
        totalItems: 0,
        totalPages: 0,
      });
    });

    it("rejects an unknown type", async () => {
      const res = await agent.get("/media?type=music");

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("errors.type");
    });

    it("rejects an empty type", async () => {
      const res = await agent.get("/media?type=");

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("errors.type");
    });
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("does not mix other users' ratings into a sorted list", async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/login")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent
      .post("/media")
      .send({ title: "Theirs", type: "game", status: "completed", rating: 5 });
    await agent
      .post("/media")
      .send({ title: "Mine", type: "book", status: "completed", rating: 2 });

    const res = await agent.get("/media?sort=rating");

    expect(res.body).toMatchObject({
      items: [{ title: "Mine" }],
      totalItems: 1,
    });
  });

  it("does not list or count another user's items of the same type", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media?type=game");

    expect(res.body).toMatchObject({ items: [], totalItems: 0 });
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
