import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Lock, Unlock, Pencil, Trash2, Maximize2, Minimize2 } from "lucide-react";
import "./TestsTable.css";

type TestGroup = { id: number; name: string; description: string | null; position: number };
type TestCase = { id: number; assignment_id: number; group_id?: number | null; input_data: string; expected_output: string; points: number; is_hidden: boolean };
type ExportFormat = "yaml" | "json" | "csv" | "xlsx";
type Props = {
    onExport: (format: ExportFormat, ids?: number[]) => Promise<void>;
    tests: TestCase[]; groups: TestGroup[];
    onSave: (updates: TestCase[], deleteIds: number[]) => Promise<void>;
    onDelete: (id: number) => void | Promise<void>;
    onRenameGroup: (group: TestGroup) => void | Promise<void>;
    onDeleteGroup: (id: number) => void | Promise<void>;
};

function CodeCell({ value }: { value: string }) {
    const ref = useRef<HTMLPreElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflow, setOverflow] = useState(false);
    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        const measure = () => setOverflow(node.scrollHeight > 120);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(node);
        return () => observer.disconnect();
    }, [value, expanded]);
    return <div>
        <pre ref={ref} className={`ct-code${expanded ? " ct-expanded" : ""}`}>{value || "(prázdne)"}</pre>
        {(overflow || expanded) && <button type="button" className="ct-link" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>{expanded ? "Zbaliť" : "… Rozbaliť"}</button>}
    </div>;
}

export default function TestsTable({ tests, groups, onExport, onSave, onDelete, onRenameGroup, onDeleteGroup }: Props) {
    const [drafts, setDrafts] = useState<Record<number, TestCase>>({});
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [editing, setEditing] = useState<Set<number>>(new Set());
    const [exportFormat, setExportFormat] = useState<ExportFormat>("yaml");
    const [exporting, setExporting] = useState(false);
    async function download(ids?: number[]) {
        setExporting(true); setError("");
        try { await onExport(exportFormat, ids); }
        catch (e) { setError(e instanceof Error ? e.message : "Export sa nepodaril."); }
        finally { setExporting(false); }
    }
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const current = tests.map(t => drafts[t.id] ?? t);
    const chosen = tests.filter(t => selected.has(t.id));
    const dirty = Object.values(drafts).filter(t => tests.some(old => old.id === t.id && JSON.stringify(old) !== JSON.stringify(t)));
    function change(test: TestCase, patch: Partial<TestCase>) {
        setDrafts(prev => ({ ...prev, [test.id]: { ...(prev[test.id] ?? test), ...patch } }));
    }
    function selectRows(ids: number[], checked: boolean) {
        setSelected(prev => { const next = new Set(prev); ids.forEach(id => checked ? next.add(id) : next.delete(id)); return next; });
    }
    function bulkChange(patch: Partial<TestCase>) {
        chosen.forEach(t => change(t, patch));
        setEditing(prev => new Set([...prev, ...chosen.map(t => t.id)]));
    }
    async function save(remove: number[] = []) {
        if (busy) return;
        if (remove.length && !window.confirm(`Odstrániť vybrané testy (${remove.length})?`)) return;
        const updates = dirty.filter(t => !remove.includes(t.id));
        if (updates.some(t => !Number.isInteger(t.points) || t.points < 0)) { setError("Body musia byť nezáporné celé čísla."); return; }
        if (!updates.length && !remove.length) return;
        setBusy(true); setError("");
        try { await onSave(updates, remove); setDrafts({}); setEditing(new Set()); setSelected(new Set()); }
        catch (e) { const detail = (e as {response?: {data?: {detail?: unknown}}}).response?.data?.detail; setError(typeof detail === "string" ? detail : "Zmeny sa nepodarilo uložiť."); }
        finally { setBusy(false); }
    }
    const [fullscreen, setFullscreen] = useState(false);
    const [collapsed, setCollapsed] = useState<Set<number | null>>(new Set());
    useEffect(() => {
        if (!fullscreen) return;
        const escape = (e: KeyboardEvent) => { if (e.key === "Escape" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) setFullscreen(false); };
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        window.addEventListener("keydown", escape);
        return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", escape); };
    }, [fullscreen]);
    const sections = [...groups].sort((a,b) => a.position-b.position || a.id-b.id).map(group => ({ id: group.id as number | null, name: group.name, group }));
    const known = new Set(groups.map(g => g.id));
    const ungrouped = current.filter(t => t.group_id == null || !known.has(t.group_id));
    const rows = [...sections.map(s => ({ ...s, items: current.filter(t => t.group_id === s.id) })), ...(ungrouped.length ? [{ id: null, name: "Nezaradené testy", group: null, items: ungrouped }] : [])];
    function toggle(id: number | null) { setCollapsed(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
    return <div className={`ct-panel${fullscreen ? " ct-fullscreen" : ""}`}>
        <div className="ct-toolbar"><strong>{tests.length} testov / {current.reduce((sum,t) => sum+t.points,0)} bodov</strong><button type="button" className="ca-button ca-button-secondary" onClick={() => setFullscreen(v => !v)}>{fullscreen ? <Minimize2 size={16}/> : <Maximize2 size={16}/>} {fullscreen ? "ZMENŠIŤ" : "CELÁ OBRAZOVKA"}</button></div>
        <div className="ct-toolbar ct-edit-toolbar">
            <button disabled={busy} className="ca-button ca-button-secondary" onClick={() => setEditing(new Set(tests.map(t => t.id)))}>UPRAVIŤ VŠETKY TESTY</button>
            <button disabled={busy || !dirty.length} className="ca-button" onClick={() => void save()}>ULOŽIŤ ZMENY ({dirty.length})</button>
            <button disabled={busy} className="ca-button ca-button-secondary" onClick={() => {setDrafts({}); setEditing(new Set()); setError("");}}>ZRUŠIŤ ZMENY</button>
        </div>
        <div className="ct-toolbar ct-edit-toolbar">
            <label htmlFor="ct-export-format">Export testov:</label>
            <select id="ct-export-format" className="ct-export-select" value={exportFormat} disabled={exporting} onChange={e => setExportFormat(e.target.value as ExportFormat)}>
                <option value="yaml">YAML</option><option value="json">JSON</option><option value="csv">CSV</option><option value="xlsx">Excel (XLSX)</option>
            </select>
            <button type="button" className="ca-button ca-button-secondary" disabled={busy || exporting || !!dirty.length || !tests.length} onClick={() => void download()}>EXPORT VŠETKÝCH</button>
            <button type="button" className="ca-button ca-button-secondary" disabled={busy || exporting || !!dirty.length || !chosen.length} onClick={() => void download(chosen.map(t => t.id))}>EXPORT VYBRANÝCH ({chosen.length})</button>
            {dirty.length > 0 && <span>Pred exportom uložte alebo zrušte zmeny.</span>}
        </div>
        {chosen.length > 0 && <div className="ct-toolbar ct-edit-toolbar"><strong>Vybrané: {chosen.length}</strong>
            <button disabled={busy} className="ct-link" onClick={() => {const v = window.prompt("Počet bodov"); if(v !== null && v.trim() && Number.isInteger(Number(v)) && Number(v)>=0) bulkChange({points:Number(v)});}}>Zmeniť body</button>
            <button disabled={busy} className="ct-link" onClick={() => bulkChange({is_hidden:true})}>Skryť</button>
            <button disabled={busy} className="ct-link" onClick={() => bulkChange({is_hidden:false})}>Zverejniť</button>
            <select disabled={busy} aria-label="Presunúť vybrané" value="" onChange={e => bulkChange({group_id:e.target.value === "none" ? null : Number(e.target.value)})}><option value="" disabled>Presunúť do skupiny</option><option value="none">Nezaradené</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <button disabled={busy || dirty.length > 0} className="ct-link ct-danger" onClick={() => void save(chosen.map(t => t.id))}>Odstrániť vybrané</button>
        </div>}
        {error && <p className="ca-error" role="alert">{error}</p>}
        <div className="ct-scroll"><table className="ct-table">
            <colgroup><col style={{width:"4%"}}/><col style={{width:"15%"}}/><col style={{width:"28%"}}/><col style={{width:"28%"}}/><col style={{width:"7%"}}/><col style={{width:"10%"}}/><col style={{width:"8%"}}/></colgroup>
            <thead><tr><th><input type="checkbox" aria-label="Vybrať všetky" checked={tests.length > 0 && chosen.length === tests.length} onChange={e => selectRows(tests.map(t => t.id),e.target.checked)}/></th>{["Skupina", "Vstup / STDIN", "Očakávaný výstup / STDOUT", "Body", "Viditeľnosť", "Akcie"].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
            {rows.map(({id,name,group,items}) => <tbody key={id ?? "none"}>
                <tr className="ct-group"><td colSpan={7}><div className="ct-group-bar"><input type="checkbox" aria-label="Vybrať skupinu" checked={items.length > 0 && items.every(t => selected.has(t.id))} onChange={e => selectRows(items.map(t => t.id),e.target.checked)}/><button type="button" className="ct-link" aria-expanded={!collapsed.has(id)} onClick={() => toggle(id)}>{collapsed.has(id) ? <ChevronRight size={16}/> : <ChevronDown size={16}/>} {name} ({items.length} testov / {items.reduce((sum,t)=>sum+t.points,0)} bodov)</button>{group && <div className="ct-actions"><button type="button" className="ct-link" disabled={busy || dirty.length > 0} onClick={() => void onRenameGroup(group)}>Premenovať</button><button type="button" className="ct-link ct-danger" disabled={busy || dirty.length > 0} onClick={() => void onDeleteGroup(group.id)}>Odstrániť skupinu</button></div>}</div></td></tr>
                {!collapsed.has(id) && (items.length ? items.map(test => <tr key={test.id} className={dirty.some(t => t.id === test.id) ? "ct-dirty" : ""}>
                    <td><input type="checkbox" aria-label="Vybrať test" checked={selected.has(test.id)} onChange={e => selectRows([test.id],e.target.checked)}/></td>
                    <td><select disabled={busy} className="ct-select" aria-label="Skupina testu" value={test.group_id ?? ""} onChange={e => change(test,{group_id:e.target.value ? Number(e.target.value) : null})}><option value="">Nezaradené</option>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></td>
                    {(["input_data", "expected_output"] as const).map(field => <td key={field} onDoubleClick={() => setEditing(prev => new Set([...prev,test.id]))}>{editing.has(test.id) ? <textarea disabled={busy} className="ct-editor" aria-label={field} rows={4} value={test[field]} onChange={e => change(test,{[field]:e.target.value})}/> : <CodeCell value={test[field]}/>}</td>)}
                    <td onDoubleClick={() => setEditing(prev => new Set([...prev,test.id]))}>{editing.has(test.id) ? <input disabled={busy} className="ct-editor" aria-label="Body" type="number" min={0} step={1} value={Number.isNaN(test.points) ? "" : test.points} onChange={e => change(test,{points:e.target.valueAsNumber})}/> : test.points}</td>
                    <td>{editing.has(test.id) ? <select disabled={busy} className="ct-select" aria-label="Viditeľnosť" value={String(test.is_hidden)} onChange={e => change(test,{is_hidden:e.target.value === "true"})}><option value="false">Verejný</option><option value="true">Skrytý</option></select> : <span className="ct-visibility">{test.is_hidden ? <><Lock size={14}/> Skrytý</> : <><Unlock size={14}/> Verejný</>}</span>}</td>
                    <td><div className="ct-actions"><button disabled={busy} type="button" className="ct-link" aria-label="Upraviť test" onClick={() => setEditing(prev => new Set([...prev,test.id]))}><Pencil size={16}/></button><button disabled={busy || dirty.length > 0} type="button" className="ct-link ct-danger" aria-label="Odstrániť test" onClick={() => void onDelete(test.id)}><Trash2 size={16}/></button></div></td>
                </tr>) : <tr><td colSpan={7}>Skupina zatiaľ neobsahuje testy.</td></tr>)}
            </tbody>)}
            {!rows.length && <tbody><tr><td colSpan={7}>Zatiaľ žiadne testy.</td></tr></tbody>}
        </table></div>
    </div>;
}
