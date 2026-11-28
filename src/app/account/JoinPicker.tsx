"use client";
import { useState } from "react";
import { MapPin, Church, PenLine } from "lucide-react";

export function JoinPicker({ dioceses }: { dioceses: { id: string; name: string }[] }) {
  const [dioceseId, setD] = useState("");
  const [list, setList] = useState<{ id: string; name: string; level: string }[]>([]);
  return (
    <>
      <div><label className="label icon-label" htmlFor="jd"><span className="icon-chip" aria-hidden="true"><MapPin /></span>Diocese</label>
        <select id="jd" name="dioceseId" className="input" value={dioceseId} onChange={async (e) => { setD(e.target.value); const r = await fetch(`/api/units/parishes?diocese=${e.target.value}`); setList(r.ok ? await r.json() : []); }}>
          <option value="">Choose…</option>{dioceses.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></div>
      {dioceseId && (
        <div className="fade-up contents">
          <div><label className="label icon-label" htmlFor="jp"><span className="icon-chip" aria-hidden="true"><Church /></span>Parish or station</label>
            <select id="jp" name="unitId" className="input" defaultValue=""><option value="">Not listed</option>{list.map((p) => <option key={p.id} value={p.id}>{p.name}{p.level === "station" ? " (station)" : ""}</option>)}</select></div>
          <div><label className="label icon-label" htmlFor="jn"><span className="icon-chip" aria-hidden="true"><PenLine /></span>If not listed, type the parish name</label><input id="jn" name="parishName" className="input" /></div>
        </div>
      )}
    </>
  );
}
