import { useEffect, useMemo, useState } from "react";
import { format, parseISO, subDays } from "date-fns";
import {
  DndContext, DragOverlay, PointerSensor, KeyboardSensor, closestCorners, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarDays, Check, Flag, Plus, Search, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DeleteButton, RowMenu, Field, FilterSelect, PageHeader, StatCard, useQuickAdd, useBusy } from "@/components/common";
import { ChipGroup, FilterGroup, FilterSheet, MobileFilterBar } from "@/components/FilterSheet";
import { GoalStrip, PERIOD_LABEL } from "@/components/goals";
import { useData } from "@/lib/data";
import { iso, periodRange, periodStart, today } from "@/lib/period";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const COLUMNS: { id: TaskStatus; title: string; dot: string }[] = [
  { id: "backlog", title: "Backlog", dot: "bg-muted-foreground/50" },
  { id: "todo", title: "To do", dot: "bg-[var(--series-1)]" },
  { id: "in_progress", title: "In progress", dot: "bg-[var(--series-4)]" },
  { id: "review", title: "Review", dot: "bg-[var(--series-7)]" },
  { id: "done", title: "Done", dot: "bg-[var(--series-3)]" },
];
const PRIORITY: Record<Priority, { label: string; cls: string; rank: number }> = {
  urgent: { label: "Urgent", cls: "text-red-600 dark:text-red-400", rank: 0 },
  high: { label: "High", cls: "text-orange-600 dark:text-orange-400", rank: 1 },
  medium: { label: "Medium", cls: "text-sky-600 dark:text-sky-400", rank: 2 },
  low: { label: "Low", cls: "text-muted-foreground", rank: 3 },
};

const blank = (status: TaskStatus = "todo"): Partial<Task> => ({ title: "", description: "", status, priority: "medium", due_date: null, tags: [], goal_id: null });

function TaskDialog({ open, onOpenChange, initial, defaultStatus, nextPosition }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial?: Task | null; defaultStatus: TaskStatus; nextPosition: (s: TaskStatus) => number;
}) {
  const { tasks, goals } = useData();
  const [t, setT] = useState<Partial<Task>>(blank());
  const [tagText, setTagText] = useState("");
  useEffect(() => {
    if (!open) return;
    const v = initial ?? blank(defaultStatus);
    setT(v); setTagText((v.tags ?? []).join(", "));
  }, [open, initial, defaultStatus]);
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }));
  const { busy, run } = useBusy();
  const save = (...a: Parameters<typeof saveRaw>) => run(() => saveRaw(...a));
  const saveRaw = async () => {
    if (!t.title?.trim()) return;
    const row = { ...t, title: t.title.trim(), tags: tagText.split(",").map((s) => s.trim()).filter(Boolean) };
    if (initial) {
      if (row.status !== initial.status) row.position = nextPosition(row.status as TaskStatus);
      await tasks.update(initial.id, row);
    } else await tasks.insert({ ...row, position: nextPosition(row.status as TaskStatus) });
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Edit task" : "New task"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <Field label="Title"><Input autoFocus value={t.title ?? ""} onChange={(e) => set({ title: e.target.value })} onKeyDown={(k) => k.key === "Enter" && save()} /></Field>
          <Field label="Description"><Textarea rows={3} value={t.description ?? ""} onChange={(e) => set({ description: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Status">
              <Select value={t.status} onValueChange={(v) => set({ status: v as TaskStatus })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{COLUMNS.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={t.priority} onValueChange={(v) => set({ priority: v as Priority })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(PRIORITY).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Due date"><Input type="date" value={t.due_date ?? ""} onChange={(e) => set({ due_date: e.target.value || null })} /></Field>
          </div>
          <Field label="Tags (comma separated)"><Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="work, home, wxcc" /></Field>
          <Field label="Contributes to goal">
            <Select value={t.goal_id ?? "none"} onValueChange={(v) => set({ goal_id: v === "none" ? null : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No goal</SelectItem>
                {goals.rows.map((g) => <SelectItem key={g.id} value={g.id}>{g.title} · {PERIOD_LABEL[g.period]}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter className="items-center gap-2">
          {initial && <div className="mr-auto"><DeleteButton onConfirm={async () => { await tasks.remove(initial.id); onOpenChange(false); }} /></div>}
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy || (!t.title?.trim())}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TaskCard({ task, goalName, onOpen, overlay }: { task: Task; goalName?: string; onOpen?: () => void; overlay?: boolean }) {
  const overdue = task.due_date && task.status !== "done" && task.due_date < today();
  return (
    <div
      onClick={onOpen}
      className={cn(
        "cursor-grab rounded-xl border border-border/70 bg-card p-3 text-sm shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lift active:cursor-grabbing",
        overlay && "rotate-2 shadow-lift ring-2 ring-brand/30",
        task.status === "done" && "opacity-70"
      )}
    >
      <div className="flex items-start gap-2">
        <Flag className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", PRIORITY[task.priority].cls)} aria-label={PRIORITY[task.priority].label} />
        <span className={cn("font-medium leading-snug", task.status === "done" && "line-through")}>{task.title}</span>
      </div>
      {task.description && <p className="mt-1 line-clamp-2 pl-5 text-xs text-muted-foreground">{task.description}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5">
        {task.due_date && (
          <Badge variant={overdue ? "destructive" : "outline"} className="gap-1 font-normal">
            <CalendarDays className="h-3 w-3" />{format(parseISO(task.due_date), "d MMM")}
          </Badge>
        )}
        {task.tags.map((t) => <Badge key={t} variant="secondary" className="font-normal">{t}</Badge>)}
        {goalName && <Badge variant="outline" className="gap-1 font-normal"><Target className="h-3 w-3" />{goalName}</Badge>}
      </div>
    </div>
  );
}

function SortableTask(props: { task: Task; goalName?: string; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.task.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn(isDragging && "opacity-30")} {...attributes} {...listeners}>
      <TaskCard {...props} />
    </div>
  );
}

function Column({ id, title, dot, items, goalNames, onOpen, onAdd }: {
  id: TaskStatus; title: string; dot: string; items: Task[]; goalNames: Record<string, string>; onOpen: (t: Task) => void; onAdd: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${id}` });
  return (
    <div className="flex w-72 shrink-0 flex-col rounded-2xl border border-border/60 bg-muted/40 lg:w-auto lg:flex-1">
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold"><span className={cn("h-2 w-2 rounded-full", dot)} />{title}<span className="rounded-full bg-card px-1.5 text-[11px] font-medium text-muted-foreground ring-1 ring-border/70">{items.length}</span></div>
        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onAdd} aria-label={`Add to ${title}`}><Plus /></Button>
      </div>
      <SortableContext id={id} items={items.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={cn("flex min-h-[160px] flex-1 flex-col gap-2 rounded-b-2xl p-2 transition-colors", isOver && "bg-brand/5 ring-2 ring-inset ring-brand/30")}>
          {items.map((t) => <SortableTask key={t.id} task={t} goalName={t.goal_id ? goalNames[t.goal_id] : undefined} onOpen={() => onOpen(t)} />)}
        </div>
      </SortableContext>
    </div>
  );
}

/** Phones: one status at a time (chips on top), a plain list you can tick off, and a menu to move a task. */
function MobileTasks({ byCol, goalNames, onOpen, onAdd, onMove }: {
  byCol: Record<TaskStatus, Task[]>; goalNames: Record<string, string>; onOpen: (t: Task) => void; onAdd: (s: TaskStatus) => void; onMove: (t: Task, s: TaskStatus) => void;
}) {
  const [tab, setTab] = useState<TaskStatus>(() => (byCol.in_progress.length ? "in_progress" : "todo"));
  const col = COLUMNS.find((c) => c.id === tab)!;
  const items = byCol[tab];
  return (
    <div className="md:hidden">
      <div className="scroll-row mb-3 gap-2" role="tablist" aria-label="Task status">
        {COLUMNS.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={tab === c.id} onClick={() => setTab(c.id)}
            className={cn("flex snap-start items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition",
              tab === c.id ? "border-transparent bg-foreground text-background" : "bg-card/70 text-muted-foreground")}>
            <span className={cn("h-2 w-2 rounded-full", c.dot)} />{c.title}
            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", tab === c.id ? "bg-background/20" : "bg-muted")}>{byCol[c.id].length}</span>
          </button>
        ))}
      </div>
      <div className="overflow-hidden rounded-2xl border bg-card/75 shadow-soft backdrop-blur-xl">
        {items.map((t) => {
          const overdue = t.due_date && t.status !== "done" && t.due_date < today();
          const done = t.status === "done";
          return (
            <div key={t.id} className="flex items-start gap-3 border-b px-3.5 py-3 last:border-b-0">
              <button type="button" aria-label={done ? "Mark as not done" : "Mark as done"} onClick={() => onMove(t, done ? "todo" : "done")}
                className={cn("mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition", done ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40 active:scale-90")}>
                {done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              </button>
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(t)}>
                <div className={cn("text-[15px] font-medium leading-snug", done && "text-muted-foreground line-through")}>{t.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                  <span className={cn("inline-flex items-center gap-1", PRIORITY[t.priority].cls)}><Flag className="h-3 w-3" />{PRIORITY[t.priority].label}</span>
                  {t.due_date && <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-red-600 dark:text-red-400")}><CalendarDays className="h-3 w-3" />{t.due_date === today() ? "Today" : format(parseISO(t.due_date), "d MMM")}</span>}
                  {t.tags.map((x) => <span key={x}>#{x}</span>)}
                  {t.goal_id && goalNames[t.goal_id] && <span className="inline-flex items-center gap-1"><Target className="h-3 w-3" />{goalNames[t.goal_id]}</span>}
                </div>
              </button>
              <RowMenu onEdit={() => onOpen(t)} extra={COLUMNS.filter((c) => c.id !== t.status).map((c) => ({ label: `Move to ${c.title}`, onSelect: () => onMove(t, c.id) }))} />
            </div>
          );
        })}
        <button type="button" onClick={() => onAdd(tab)} className="flex w-full items-center gap-2 px-3.5 py-3 text-sm text-muted-foreground active:bg-muted/50">
          <Plus className="h-4 w-4" /> Add to {col.title.toLowerCase()}
        </button>
      </div>
      {!items.length && <p className="mt-3 text-center text-xs text-muted-foreground">Nothing in {col.title.toLowerCase()}.</p>}
    </div>
  );
}

export default function KanbanPage() {
  const { tasks, goals } = useData();
  const [q, setQ] = useState("");
  const [priority, setPriority] = useState("all");
  const [tag, setTag] = useState("all");
  const [goal, setGoal] = useState("all");
  const [due, setDue] = useState("all");
  const [doneWindow, setDoneWindow] = useState("14");
  const [filterOpen, setFilterOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [newStatus, setNewStatus] = useState<TaskStatus>("todo");
  const [activeId, setActiveId] = useState<string | null>(null);
  useQuickAdd(() => { setEditing(null); setNewStatus("todo"); setOpen(true); });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const goalNames = useMemo(() => Object.fromEntries(goals.rows.map((g) => [g.id, g.title])), [goals.rows]);
  const allTags = useMemo(() => [...new Set(tasks.rows.flatMap((t) => t.tags))].sort(), [tasks.rows]);
  const weekEnd = periodRange("week", periodStart("week")).to;

  const visible = useMemo(() => {
    const doneCutoff = doneWindow === "all" ? "" : iso(subDays(new Date(), Number(doneWindow)));
    return tasks.rows.filter((t) => {
      if (q && !`${t.title} ${t.description ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (priority !== "all" && t.priority !== priority) return false;
      if (tag !== "all" && !t.tags.includes(tag)) return false;
      if (goal !== "all" && t.goal_id !== goal) return false;
      if (due === "overdue" && !(t.due_date && t.due_date < today() && t.status !== "done")) return false;
      if (due === "today" && t.due_date !== today()) return false;
      if (due === "week" && !(t.due_date && t.due_date <= weekEnd)) return false;
      if (due === "none" && t.due_date) return false;
      if (t.status === "done" && doneCutoff && (t.completed_at ?? "").slice(0, 10) < doneCutoff) return false;
      return true;
    });
  }, [tasks.rows, q, priority, tag, goal, due, doneWindow, weekEnd]);

  const byCol = useMemo(() => {
    const m = Object.fromEntries(COLUMNS.map((c) => [c.id, [] as Task[]])) as Record<TaskStatus, Task[]>;
    visible.forEach((t) => m[t.status].push(t));
    Object.values(m).forEach((l) => l.sort((a, b) => a.position - b.position));
    return m;
  }, [visible]);

  const nextPosition = (s: TaskStatus) => {
    const ps = tasks.rows.filter((t) => t.status === s).map((t) => t.position);
    return ps.length ? Math.max(...ps) + 1000 : 1000;
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    if (!over) return;
    const task = tasks.rows.find((t) => t.id === active.id);
    if (!task) return;
    const overId = String(over.id);
    const overTask = tasks.rows.find((t) => t.id === overId);
    const target: TaskStatus = overId.startsWith("col:") ? (overId.slice(4) as TaskStatus) : overTask?.status ?? task.status;
    let list = byCol[target].filter((t) => t.id !== task.id);
    if (target === task.status && overTask) {
      const full = byCol[target];
      list = arrayMove(full, full.findIndex((t) => t.id === task.id), full.findIndex((t) => t.id === overId));
    } else {
      const idx = overTask ? list.findIndex((t) => t.id === overId) : list.length;
      list.splice(idx < 0 ? list.length : idx, 0, task);
    }
    const i = list.findIndex((t) => t.id === task.id);
    const prev = list[i - 1]?.position, next = list[i + 1]?.position;
    const position = prev == null && next == null ? 1000 : prev == null ? next! - 1000 : next == null ? prev + 1000 : (prev + next) / 2;
    if (target === task.status && position === task.position) return;
    void tasks.update(task.id, { status: target, position });
  };

  const open_ = tasks.rows.filter((t) => t.status !== "done");
  const overdue = open_.filter((t) => t.due_date && t.due_date < today()).length;
  const wk = periodRange("week", periodStart("week"));
  const doneWeek = tasks.rows.filter((t) => t.completed_at && t.completed_at.slice(0, 10) >= wk.from).length;
  const dueWeek = open_.filter((t) => t.due_date && t.due_date >= today() && t.due_date <= wk.to).length;
  const active = activeId ? tasks.rows.find((t) => t.id === activeId) : null;

  return (
    <>
      <PageHeader title="Tasks" description="Drag cards between columns. Link tasks to goals to track progress automatically.">
        <Button onClick={() => { setEditing(null); setNewStatus("todo"); setOpen(true); }}><Plus /> New task</Button>
      </PageHeader>
      <GoalStrip domain="task" />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open tasks" value={open_.length} hint={`${byCol.in_progress.length} in progress`} />
        <StatCard label="Overdue" value={overdue} tone={overdue ? "bad" : "good"} hint={overdue ? "Needs attention" : "All clear"} />
        <StatCard label="Due this week" value={dueWeek} />
        <StatCard label="Done this week" value={doneWeek} tone="good" />
      </div>
      {(() => {
        const dueOpts = [{ value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "week", label: "Due by this week" }, { value: "none", label: "No due date" }];
        const doneOpts = [{ value: "7", label: "Last 7 days" }, { value: "14", label: "Last 14 days" }, { value: "30", label: "Last 30 days" }, { value: "all", label: "All" }];
        const chips = [
          ...(priority !== "all" ? [{ label: PRIORITY[priority as Priority].label, onRemove: () => setPriority("all") }] : []),
          ...(tag !== "all" ? [{ label: `#${tag}`, onRemove: () => setTag("all") }] : []),
          ...(goal !== "all" ? [{ label: goalNames[goal] ?? "Goal", onRemove: () => setGoal("all") }] : []),
          ...(due !== "all" ? [{ label: dueOpts.find((d) => d.value === due)!.label, onRemove: () => setDue("all") }] : []),
          ...(doneWindow !== "14" ? [{ label: `Done: ${doneOpts.find((d) => d.value === doneWindow)!.label.toLowerCase()}`, onRemove: () => setDoneWindow("14") }] : []),
        ];
        return (<>
          <MobileFilterBar search={q} onSearch={setQ} placeholder="Search tasks" count={chips.length} chips={chips} onOpen={() => setFilterOpen(true)} />
          <FilterSheet open={filterOpen} onOpenChange={setFilterOpen} resultLabel={`Show ${visible.length} task${visible.length === 1 ? "" : "s"}`}
            onClear={() => { setPriority("all"); setTag("all"); setGoal("all"); setDue("all"); setDoneWindow("14"); }}>
            <FilterGroup title="Due"><ChipGroup value={due} onChange={setDue} allLabel="Any time" options={dueOpts} /></FilterGroup>
            <FilterGroup title="Priority"><ChipGroup value={priority} onChange={setPriority} allLabel="All" options={Object.entries(PRIORITY).map(([value, v]) => ({ value, label: v.label }))} /></FilterGroup>
            {allTags.length > 0 && <FilterGroup title="Tag"><ChipGroup value={tag} onChange={setTag} allLabel="All" options={allTags.map((t) => ({ value: t, label: `#${t}` }))} /></FilterGroup>}
            {goals.rows.length > 0 && <FilterGroup title="Goal"><ChipGroup value={goal} onChange={setGoal} allLabel="All" options={goals.rows.map((g) => ({ value: g.id, label: g.title }))} /></FilterGroup>}
            <FilterGroup title="Show finished tasks from"><ChipGroup value={doneWindow} onChange={setDoneWindow} allLabel={null} options={doneOpts} /></FilterGroup>
          </FilterSheet>
        </>);
      })()}
      <div className="mb-4 hidden flex-wrap items-center gap-2 md:flex">
        <div className="relative">
          <Search className="absolute left-2 top-2 h-4 w-4 text-muted-foreground" />
          <Input className="h-8 w-[150px] pl-8 sm:w-[200px]" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <FilterSelect value={priority} onChange={setPriority} placeholder="All priorities" options={Object.entries(PRIORITY).map(([value, v]) => ({ value, label: v.label }))} />
        <FilterSelect value={tag} onChange={setTag} placeholder="All tags" options={allTags} />
        <FilterSelect value={goal} onChange={setGoal} placeholder="All goals" options={goals.rows.map((g) => ({ value: g.id, label: g.title }))} className="w-[180px]" />
        <FilterSelect value={due} onChange={setDue} placeholder="Any due date"
          options={[{ value: "overdue", label: "Overdue" }, { value: "today", label: "Due today" }, { value: "week", label: "Due by this week" }, { value: "none", label: "No due date" }]} />
        <Select value={doneWindow} onValueChange={setDoneWindow}>
          <SelectTrigger className="h-8 w-[170px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Done: last 7 days</SelectItem>
            <SelectItem value="14">Done: last 14 days</SelectItem>
            <SelectItem value="30">Done: last 30 days</SelectItem>
            <SelectItem value="all">Done: all</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <MobileTasks byCol={byCol} goalNames={goalNames}
        onOpen={(t) => { setEditing(t); setOpen(true); }}
        onAdd={(st) => { setEditing(null); setNewStatus(st); setOpen(true); }}
        onMove={(t, st) => { void tasks.update(t.id, { status: st, position: nextPosition(st) }); }} />
      <div className="hidden md:block">
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActiveId(null)}>
        <div className="flex gap-3 overflow-x-auto pb-4">
          {COLUMNS.map((c) => (
            <Column key={c.id} id={c.id} title={c.title} dot={c.dot} items={byCol[c.id]} goalNames={goalNames}
              onOpen={(t) => { setEditing(t); setOpen(true); }}
              onAdd={() => { setEditing(null); setNewStatus(c.id); setOpen(true); }} />
          ))}
        </div>
        <DragOverlay>{active && <TaskCard task={active} goalName={active.goal_id ? goalNames[active.goal_id] : undefined} overlay />}</DragOverlay>
      </DndContext>
      </div>
      <TaskDialog open={open} onOpenChange={setOpen} initial={editing} defaultStatus={newStatus} nextPosition={nextPosition} />
    </>
  );
}

