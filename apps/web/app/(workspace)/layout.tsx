import Sidebar from "../components/Sidebar";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full bg-[#0B1426] text-[#E8EDF5]">
      <Sidebar />
      <main className="min-w-0 flex-1 bg-[#0B1426]">
        {children}
      </main>
    </div>
  );
}