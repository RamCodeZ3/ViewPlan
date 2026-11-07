import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Checkbox } from "../checkbox";
import { MeasureField } from "../measure-field";
import { RangeField } from "../range-field";
import { SearchField } from "../search-field";
import { TextField } from "../text-field";

describe("TextField", () => {
  it("links the label and hint", () => {
    render(<TextField label="Qué mediste" hint="Ej. ancho de la puerta" />);
    const input = screen.getByLabelText("Qué mediste");
    expect(input).toHaveAccessibleDescription("Ej. ancho de la puerta");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("marks errors", () => {
    render(<TextField label="Metros" error="Ingresa un valor mayor que 0." />);
    const input = screen.getByLabelText("Metros");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Ingresa un valor mayor que 0.");
  });
});

describe("MeasureField", () => {
  it("formats meters with two decimals and names the unit", () => {
    render(<MeasureField label="X" unit="m" value={0.1} onCommit={vi.fn()} />);
    expect(screen.getByLabelText("X (metros)")).toHaveValue("0.10");
  });

  it("commits on Enter", async () => {
    const onCommit = vi.fn();
    render(<MeasureField label="Altura" unit="m" value={2.4} onCommit={onCommit} />);
    const input = screen.getByLabelText(/Altura/);
    await userEvent.clear(input);
    await userEvent.type(input, "2.7{Enter}");
    expect(onCommit).toHaveBeenCalledWith(2.7);
  });

  it("commits on blur", async () => {
    const onCommit = vi.fn();
    render(<MeasureField label="Pan" unit="°" value={45} onCommit={onCommit} />);
    const input = screen.getByLabelText(/Pan/);
    await userEvent.clear(input);
    await userEvent.type(input, "-30");
    await userEvent.tab();
    expect(onCommit).toHaveBeenCalledWith(-30);
  });

  it("rejects non-numbers and restores the value", async () => {
    const onCommit = vi.fn();
    render(<MeasureField label="Z" unit="m" value={0.1} onCommit={onCommit} />);
    const input = screen.getByLabelText(/Z/);
    await userEvent.clear(input);
    await userEvent.type(input, "abc{Enter}");
    expect(onCommit).not.toHaveBeenCalled();
    expect(input).toHaveValue("0.10");
  });

  it("clamps to the allowed range", async () => {
    const onCommit = vi.fn();
    render(<MeasureField label="X" unit="m" value={1} min={0} max={5} onCommit={onCommit} />);
    const input = screen.getByLabelText(/X/);
    await userEvent.clear(input);
    await userEvent.type(input, "9{Enter}");
    expect(onCommit).toHaveBeenCalledWith(5);
  });

  it("does not commit an unchanged value", async () => {
    const onCommit = vi.fn();
    render(<MeasureField label="X" unit="m" value={1} onCommit={onCommit} />);
    await userEvent.type(screen.getByLabelText(/X/), "{Enter}");
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("exposes invalid state", () => {
    render(<MeasureField label="Ancho" unit="m" value={1} invalid onCommit={vi.fn()} />);
    expect(screen.getByLabelText(/Ancho/)).toHaveAttribute("aria-invalid", "true");
  });
});

describe("RangeField", () => {
  it("shows the value with its unit", () => {
    render(
      <RangeField
        label="Alcance útil"
        min={1}
        max={15}
        step={0.5}
        unit="m"
        value={12}
        onChange={vi.fn()}
      />,
    );
    const slider = screen.getByRole("slider", { name: "Alcance útil" });
    expect(slider).toHaveAttribute("aria-valuetext", "12.0 m");
  });

  it("attaches degrees", () => {
    render(
      <RangeField
        label="Campo de visión"
        min={30}
        max={100}
        unit="°"
        value={100}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText("100°")).toBeInTheDocument();
  });
});

describe("Checkbox", () => {
  it("toggles from the whole row", async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Revisar la especificación antes de construir" onChange={onChange} />);
    await userEvent.click(screen.getByText("Revisar la especificación antes de construir"));
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe("SearchField", () => {
  it("has a visually hidden label", () => {
    render(<SearchField label="Buscar en el catálogo" placeholder="Buscar modelo" />);
    expect(screen.getByRole("searchbox", { name: "Buscar en el catálogo" })).toHaveAttribute(
      "placeholder",
      "Buscar modelo",
    );
  });
});
