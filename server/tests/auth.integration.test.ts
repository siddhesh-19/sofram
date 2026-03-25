import request from "supertest";

import { createApp } from "../src/app";

const app = createApp();

describe("auth flows", () => {
  test("registers a diner account and returns tokens", async () => {
    const response = await request(app).post("/v1/auth/register").send({
      email: "new.diner@sofram.app",
      password: "NewDinerPass123!",
      displayName: "New Diner",
      locale: "en-GB"
    });

    expect(response.statusCode).toBe(201);
    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.refreshToken).toEqual(expect.any(String));
    expect(response.body.user.roles).toContain("DINER");
  });

  test("logs in a seeded diner and returns role context", async () => {
    const response = await request(app).post("/v1/auth/login").send({
      email: "diner@sofram.app",
      password: "DinerPass123!"
    });

    expect(response.statusCode).toBe(200);
    expect(response.body.user.email).toBe("diner@sofram.app");
    expect(response.body.user.roles).toContain("DINER");
  });
});
