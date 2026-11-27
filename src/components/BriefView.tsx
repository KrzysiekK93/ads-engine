import type { WeeklyBrief } from "@/lib/schemas";

export function BriefView({ brief }: { brief: WeeklyBrief }) {
  return (
    <div className="grid gap-4 text-sm">
      <p className="text-base font-medium">{brief.headline}</p>
      <List title="🏆 Winners by market" items={brief.winners} />
      <List title="💡 Learnings" items={brief.learnings} />
      <List title="🧪 Next week's experiments" items={brief.nextExperiments} ordered />
    </div>
  );
}

function List({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  const Tag = ordered ? "ol" : "ul";
  return (
    <div>
      <h3 className="mb-1 font-semibold">{title}</h3>
      <Tag className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5 text-zinc-700 dark:text-zinc-300`}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </Tag>
    </div>
  );
}
