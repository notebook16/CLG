import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("App", () => {
  it("renders CLG heading", () => {
    render(<App />);
    expect(screen.getByText("CLG")).toBeTruthy();
  });
});
