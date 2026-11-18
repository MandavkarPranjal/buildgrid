import { test, expect } from "bun:test";
import { greet } from "./index";
test("greets", () => expect(greet("team")).toBe("Hello, team!"));
