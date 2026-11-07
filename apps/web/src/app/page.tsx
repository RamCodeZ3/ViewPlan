import { PageTitle, TopBar } from "@/shared/ui";

export default function HomePage() {
  return (
    <>
      <TopBar />
      <main className="mx-auto flex max-w-[1320px] flex-col gap-3 px-5 py-10">
        <PageTitle>Proyectos</PageTitle>
        <p className="m-0 text-text-muted">Aún no hay proyectos.</p>
      </main>
    </>
  );
}
