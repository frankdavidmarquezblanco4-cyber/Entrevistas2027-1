import { describe, expect, it } from "vitest";
import { isPublicAuthSignup } from "./adminAuth";

describe("rutas de autenticación administrativa", () => {
  it("bloquea el alta pública, pero deja disponibles los flujos de inicio y cierre de sesión", () => {
    expect(isPublicAuthSignup("POST", "/sign-up/email")).toBe(true);
    expect(isPublicAuthSignup("POST", "/sign-in/username")).toBe(false);
    expect(isPublicAuthSignup("POST", "/sign-out")).toBe(false);
    expect(isPublicAuthSignup("GET", "/sign-up/email")).toBe(false);
  });
});
