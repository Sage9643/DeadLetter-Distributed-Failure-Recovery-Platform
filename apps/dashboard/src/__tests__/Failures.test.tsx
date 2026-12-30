import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Failures from "../components/Failures";

describe("Failures", () => {
  it("explains the chosen failure and shows live health", () => {
    render(<Failures readiness={{ postgres: "ok", rabbitmq: "error" }} />);
    fireEvent.click(screen.getByRole("button", { name: /same message arrives twice/i }));
    expect(screen.getByText("Only one delivery gets to run the job.")).toBeInTheDocument();
    expect(screen.getAllByText("Running now")).toHaveLength(2);
    expect(screen.getByText("Not reachable now")).toBeInTheDocument();
  });
});
