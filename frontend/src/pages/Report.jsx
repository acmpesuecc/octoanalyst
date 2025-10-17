import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { Canvas } from "@/components/canvas";
import { MarkdownBox } from "@/components/ui/markdownbox";

export default function Report() {
  const { id } = useParams();
  const { session } = useAuth();
  const [item, setItem] = useState(null);
  const [error, setError] = useState(null);
  const [activeSummary, setActiveSummary] = useState(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000'}/api/contents/${id}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        setItem(data);
      } catch (e) {
        setError(e.message);
      }
    })();
  }, [id, session]);

  if (error) return <div className="p-6 text-red-600">{error}</div>;
  if (!item) return <div className="p-6">Loading...</div>;

  return (
    <div className="h-screen w-screen relative">
      <div className="absolute bottom-0 right-0 z-10 bg-white p-3 m-5 gap-5 flex flex-col w-[380px] border rounded-lg">
        {activeSummary !== null && <MarkdownBox>{activeSummary}</MarkdownBox>}
      </div>
      <Canvas
        selected={item.company}
        mapcontent={item.map || {}}
        onSelectNode={(node) => {
          if (!node || node.id === "root") return;
          setActiveSummary(node?.data?.summary ?? "");
        }}
      />
    </div>
  );
}
