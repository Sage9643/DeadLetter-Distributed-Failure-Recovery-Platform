import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import JobTable from "../components/JobTable";
import { makeJob } from "./fixtures";

const jobs = [makeJob(), makeJob({ id: "2", type: "demo.send-receipt", status: "COMPLETED" })];

describe("JobTable", () => {
  it("invites the visitor to act when there are no jobs", () => {
    render(<JobTable jobs={[]} filter="all" onFilter={() => {}} onSelect={() => {}} />);
    expect(screen.getByText(/No jobs yet/)).toBeInTheDocument();
  });

  it("filters by lane and opens a job once per click", () => {
    const onSelect = vi.fn();
    render(<JobTable jobs={jobs} filter="completed" onFilter={() => {}} onSelect={onSelect} />);
    expect(screen.queryByText("Send email")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Send receipt"));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSelect).toHaveBeenCalledWith("2");
  });
});
