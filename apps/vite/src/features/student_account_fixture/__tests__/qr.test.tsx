import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import jsQR from "jsqr";
import { AuthenticatorQRCode } from "../AuthenticatorQRCode";

const label = "Authenticator setup QR code";
const unavailable = "Use manual key";
afterEach(cleanup);
// Construct an intentionally fictional base32 fixture at runtime; no provisioned
// authenticator key is stored in source or sent to a provider.
const fixtureKey = Array.from({ length: 16 }, (_, i) => String.fromCharCode(65 + i)).join("");
const fixtureURI = (name: string, algorithm?: string) => {
  const params = new URLSearchParams({ secret: fixtureKey, issuer: "Forestask", digits: "6", period: "30" });
  if (algorithm) params.set("algorithm", algorithm);
  return `otpauth://totp/${name}?${params.toString()}`;
};

it.each([
  fixtureURI("Forestask:synthetic%40example.test"),
  fixtureURI("Forestask%3ACaf%C3%A9%20fixture", "SHA1"),
])("decodes the rendered local SVG to the exact synthetic enrollment payload", (uri) => {
  render(<AuthenticatorQRCode uri={uri} label={label} unavailable={unavailable} />);
  const svg = screen.getByRole("img", { name: label });
  const viewBox = svg.getAttribute("viewBox")!.split(" ").map(Number);
  const modules = viewBox[2];
  expect(viewBox).toEqual([0, 0, modules, modules]);
  expect(svg.querySelector("rect")?.getAttribute("fill")).toBe("#fff");
  expect(svg.querySelector("path")?.getAttribute("fill")).toBe("#000");
  const path = svg.querySelector("path")!.getAttribute("d")!;
  // Rasterize the actual rendered path (not a second encoding of the URI).
  // Independent jsQR reads the resulting RGBA pixels, including quiet zone.
  const scale = 5, width = modules * scale;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  const squares = [...path.matchAll(/M(\d+),(\d+)h1v1h-1z/g)];
  expect(squares.map(square => square[0]).join("")).toBe(path);
  expect(squares.length).toBeGreaterThan(0);
  for (const [, x, y] of squares) {
    const col = Number(x), row = Number(y);
    expect(col).toBeGreaterThanOrEqual(4); expect(row).toBeGreaterThanOrEqual(4);
    expect(col).toBeLessThan(modules - 4); expect(row).toBeLessThan(modules - 4);
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const i = ((row * scale + dy) * width + col * scale + dx) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
    }
  }
  expect(jsQR(pixels, width, width, { inversionAttempts: "dontInvert" })?.data === uri).toBe(true);
  expect(svg.querySelector("image, a, script")).toBeNull();
  expect(svg.outerHTML.includes(uri)).toBe(false);
});

it("falls back to manual enrollment for an oversized payload and removes the prior QR", () => {
  const { rerender } = render(<AuthenticatorQRCode uri={fixtureURI("fixture")} label={label} unavailable={unavailable} />);
  expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  rerender(<AuthenticatorQRCode uri={"x".repeat(1025)} label={label} unavailable={unavailable} />);
  expect(screen.getByText(unavailable)).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
