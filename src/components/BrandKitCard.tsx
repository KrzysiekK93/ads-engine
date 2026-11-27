import type { BrandKit } from "@/lib/schemas";
import { Chip } from "./ui";

export function BrandKitCard({ brand }: { brand: BrandKit }) {
  return (
    <div className="mt-5 grid gap-4 rounded-xl bg-zinc-50 p-5 text-sm sm:grid-cols-2 dark:bg-zinc-950">
      <div className="sm:col-span-2">
        <div className="text-xl font-semibold">{brand.brandName}</div>
        <p className="text-zinc-600 dark:text-zinc-400">{brand.product}</p>
      </div>
      <Field label="Audience">{brand.audience}</Field>
      <Field label="Tone">
        <div className="flex flex-wrap gap-1">
          {brand.tone.map((t) => (
            <Chip key={t}>{t}</Chip>
          ))}
        </div>
      </Field>
      <Field label="Value props">
        <ul className="list-disc pl-4">
          {brand.valueProps.map((v) => (
            <li key={v}>{v}</li>
          ))}
        </ul>
      </Field>
      <div className="grid gap-4">
        <Field label="Do say">
          <div className="flex flex-wrap gap-1">
            {brand.doSay.map((t) => (
              <Chip key={t} tone="good">
                {t}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Don't say">
          <div className="flex flex-wrap gap-1">
            {brand.dontSay.map((t) => (
              <Chip key={t} tone="bad">
                {t}
              </Chip>
            ))}
          </div>
        </Field>
      </div>
      <Field label="🎙 Voice brief">{brand.voiceBrief}</Field>
      <Field label="🎵 Music brief">{brand.musicBrief}</Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</div>
      {children}
    </div>
  );
}
