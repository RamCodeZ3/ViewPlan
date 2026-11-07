import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button, ButtonLink } from "../button";
import { IconButton } from "../icon-button";
import { SaveIcon } from "../icons";
import { ToggleButton } from "../toggle-button";

describe("Button", () => {
  it.each([
    "primary",
    "secondary",
    "ghost",
    "accent",
    "danger",
    "dashed",
    "dashed-accent",
    "dashed-warn",
  ] as const)("renders the %s variant as a button", (variant) => {
    render(<Button variant={variant}>Guardar</Button>);
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveAttribute("type", "button");
  });

  it("renders the icon and handles clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" icon={<SaveIcon />} onClick={onClick}>
        Guardar escena
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Guardar escena" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not fire when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" disabled onClick={onClick}>
        Generar
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Generar" }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("renders as a link", () => {
    render(<ButtonLink href="/generate">Regenerar sala</ButtonLink>);
    expect(screen.getByRole("link", { name: "Regenerar sala" })).toHaveAttribute(
      "href",
      "/generate",
    );
  });
});

describe("IconButton", () => {
  it("uses the label as accessible name", () => {
    render(<IconButton label="Cerrar la vista" icon={<SaveIcon />} />);
    expect(screen.getByRole("button", { name: "Cerrar la vista" })).toBeInTheDocument();
  });
});

describe("ToggleButton", () => {
  it("exposes the pressed state", () => {
    render(
      <>
        <ToggleButton pressed icon={<SaveIcon />} label="Orbitar" />
        <ToggleButton pressed={false} icon={<SaveIcon />} label="Ampliar" />
      </>,
    );
    expect(screen.getByRole("button", { name: "Orbitar" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Ampliar" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
