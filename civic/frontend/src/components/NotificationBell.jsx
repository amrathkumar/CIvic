import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

export default function NotificationBell() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => api.unreadCount().then((r) => live && setCount(r.count)).catch(() => {});
    load();
    const t = setInterval(load, 30000); // simple polling; swap for realtime later
    return () => { live = false; clearInterval(t); };
  }, []);
  return (
    <Link to="/notifications" className="relative rounded px-2 py-1 hover:bg-white/10" aria-label={`Notifications, ${count} unread`}>
      <span aria-hidden>🔔</span>
      {count > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-marking px-1.5 text-[11px] font-bold text-asphalt">{count}</span>}
    </Link>
  );
}
