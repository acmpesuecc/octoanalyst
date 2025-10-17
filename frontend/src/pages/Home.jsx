import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";

export default function Home() {
  const { session } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000'}/api/contents`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        setItems(data);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [session]);

  if (loading) return <div className="p-6">Loading...</div>;
  if (error) return <div className="p-6 text-red-600">{error}</div>;

  return (
    <div className="p-6 grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((it) => (
        <div key={it.id} className="border rounded-lg p-4 space-y-2 bg-white shadow-sm">
          <div className="text-sm text-gray-500">{new Date(it.updated_at).toLocaleString()}</div>
          <h3 className="text-lg font-semibold">{it.title || it.company}</h3>
          <div className="flex gap-2">
            <Button onClick={() => (window.location.href = `/report/${it.id}`)}>Open analysis</Button>
          </div>
        </div>
      ))}
      {items.length === 0 && <div className="col-span-full text-gray-500">No reports yet. Generate one from the sidebar.</div>}
    </div>
  );
}
