import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Alert } from "../alert";
import { DataTable } from "../data-table";
import { StatCard } from "../stat-card";
import { StatusBadge } from "../status-badge";

describe("StatusBadge", () => {
  it.each(["neutral", "info", "progress", "danger"] as const)("renders the %s tone", (tone) => {
    render(<StatusBadge tone={tone} label="Sala lista" />);
    expect(screen.getByText("Sala lista")).toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("renders label, value and detail", () => {
    render(<StatCard label="Dispositivos" value="2 cámaras" detail="1 rack · 0 conductos" />);
    expect(screen.getByText("Dispositivos")).toBeInTheDocument();
    expect(screen.getByText("2 cámaras")).toBeInTheDocument();
    expect(screen.getByText("1 rack · 0 conductos")).toBeInTheDocument();
  });
});

describe("Alert", () => {
  it("announces danger alerts", () => {
    render(
      <Alert tone="danger" title="Hay una versión más nueva">
        Otra sesión guardó cambios.
      </Alert>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Hay una versión más nueva");
  });

  it.each(["warn", "info"] as const)("does not use role alert for %s", (tone) => {
    render(<Alert tone={tone} title="Aviso" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders an action", () => {
    render(<Alert tone="danger" title="Error" action={<button type="button">Recargar</button>} />);
    expect(screen.getByRole("button", { name: "Recargar" })).toBeInTheDocument();
  });
});

describe("DataTable", () => {
  const rows = [
    { id: "w1", length: 5 },
    { id: "w2", length: 4 },
  ];

  it("renders rows and marks invalid rows and cells", () => {
    render(
      <DataTable
        caption="Muros"
        columns={[
          { key: "id", header: "id", render: (row) => row.id },
          { key: "length", header: "largo", align: "end", render: (row) => row.length },
        ]}
        rows={rows}
        invalidRows={new Set(["w2"])}
        isCellInvalid={(row, key) => row.id === "w2" && key === "length"}
      />,
    );
    const table = screen.getByRole("table", { name: "Muros" });
    const [, first, second] = within(table).getAllByRole("row");
    expect(first).not.toHaveAttribute("data-invalid");
    expect(second).toHaveAttribute("data-invalid", "true");
    expect(within(second!).getByText("4")).toHaveAttribute("data-invalid", "true");
  });
});
