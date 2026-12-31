import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { DogWheel } from "../components/dog-controls";

describe("DogWheel", () => {
  it("offers four buttons and marks what the dog is doing", () => {
    render(<DogWheel action="sit" onAction={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getAllByRole("button")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Sentar" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Parar" })).toHaveAttribute("aria-pressed", "false");
  });

  it("changes the action and removes the dog", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onRemove = vi.fn();
    render(<DogWheel action="sit" onAction={onAction} onRemove={onRemove} />);
    await user.click(screen.getByRole("button", { name: "Pasear" }));
    await user.click(screen.getByRole("button", { name: "Parar" }));
    await user.click(screen.getByRole("button", { name: "Sentar" }));
    expect(onAction.mock.calls).toEqual([["walk"], ["stand"], ["sit"]]);
    await user.click(screen.getByRole("button", { name: "Quitar perro" }));
    expect(onRemove).toHaveBeenCalledOnce();
  });
});
