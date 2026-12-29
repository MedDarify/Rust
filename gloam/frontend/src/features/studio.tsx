"use client";

import { Download, FolderPlus, Loader2, RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { PageHead, Panel } from "@/components/shared/bits";
import { Picture, savePicture } from "@/components/three/picture";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { PictureForm, Recipe } from "@/gen/views";
import { act } from "@/lib/act";
import { messageOf } from "@/lib/problem";
import { api } from "@/store/api";

const FORMS: { value: PictureForm; name: string }[] = [{ value: "BLOOM", name: "Flower" }, { value: "DUNES", name: "Dunes" }, { value: "ORB", name: "Spheres" }, { value: "RIBBON", name: "Silk" }, { value: "FACETS", name: "Glass" }, { value: "HORIZON", name: "Horizon" }];
const RATIOS: Recipe["ratio"][] = ["1:1", "4:3", "16:9", "3:4"];
const IDEAS = ["A warm lamp behind fog in the evening", "Orange poppies in the morning", "Silk in lilac and peach", "Quiet winter sky over the sea"];
const WISHES = ["Make it darker", "Warmer colours", "Softer", "Add one more", "Another version"];
const DIALS = [["light", "Light"], ["soft", "Softness"], ["grain", "Film grain"]] as const;

function Pills<T extends string>({ label, value, options, onChange }: { label: string; value?: T; options: { value: T; name: string }[]; onChange: (v?: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(value === o.value ? undefined : o.value)} className={cn("ring-focus h-8 rounded-full px-3 text-[0.8125rem] transition-colors", value === o.value ? "bg-brand font-medium text-brand-on" : "text-soft hover:bg-well hover:text-ink")}>{o.name}</button>)}
    </div>
  );
}

/** Changes that need no server: the picture is drawn again while the slider moves. */
function Dials({ recipe, onChange }: { recipe: Recipe; onChange: (r: Recipe) => void }) {
  const id = useId();
  return (
    <div className="grid gap-4">
      {DIALS.map(([key, name]) => (
        <div key={key} className="grid gap-2">
          <div className="flex justify-between text-[0.8125rem]"><span id={id + key}>{name}</span><span className="figure text-soft">{Math.round(recipe[key] * 100)}</span></div>
          <Slider aria-labelledby={id + key} value={[recipe[key] * 100]} onValueChange={(v) => onChange({ ...recipe, [key]: (Array.isArray(v) ? v[0] : v) / 100 })} />
        </div>
      ))}
      <div className="grid gap-2">
        <div className="flex justify-between text-[0.8125rem]"><span id={`${id}n`}>How many parts</span><span className="figure text-soft">{recipe.count}</span></div>
        <Slider aria-labelledby={`${id}n`} min={1} max={12} value={[recipe.count]} onValueChange={(v) => onChange({ ...recipe, count: Array.isArray(v) ? v[0] : v })} />
      </div>
      <div className="grid gap-2">
        <span className="text-[0.8125rem]">Colours</span>
        <div className="flex gap-2">
          {recipe.colors.map((c, i) => (
            <label key={i} className="relative size-9 rounded-full border-2 border-sheet shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50" style={{ background: c }}>
              <span className="sr-only">Colour {i + 1}</span>
              <input type="color" value={c} onChange={(e) => onChange({ ...recipe, colors: recipe.colors.map((x, j) => (j === i ? e.target.value : x)) })} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Studio() {
  const asked = useSearchParams().get("draw");
  const router = useRouter();
  const [prompt, setPrompt] = useState(asked ?? "");
  const [form, setForm] = useState<PictureForm>();
  const [ratio, setRatio] = useState<Recipe["ratio"]>("1:1");
  const [four, setFour] = useState<Recipe[]>([]);
  const [at, setAt] = useState(0);
  const [past, setPast] = useState<{ at: number; recipe: Recipe }[]>([]);
  const [wish, setWish] = useState("");
  const [draw, { isLoading: drawing }] = api.useDrawMutation();
  const [change, { isLoading: changing }] = api.useChangePictureMutation();
  const [keep, { isLoading: keeping }] = api.useKeepPictureMutation();
  const { data: kept } = api.useFilesQuery({ kind: "IMAGE" });
  const picture = four[at];
  const old = kept?.files.filter((f) => f.recipe) ?? [];

  const go = async (text = prompt) => {
    if (!text.trim()) return toast("Say what to draw first.");
    try {
      setFour(await draw({ prompt: text, seed: Math.floor(Math.random() * 1e6), form, ratio }).unwrap());
      setAt(0);
      setPast([]);
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  // Coming from a chat with words to draw. Only once, also when React runs effects twice.
  const first = useRef(asked);
  useEffect(() => {
    if (!first.current) return;
    const text = first.current;
    first.current = null;
    router.replace("/app/studio", { scroll: false });
    setTimeout(() => void go(text));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const put = (recipe: Recipe) => setFour(four.map((r, i) => (i === at ? recipe : r)));
  const ask = async (text: string) => {
    if (!text.trim() || !picture) return;
    try {
      const next = await change({ recipe: picture, wish: text }).unwrap();
      setPast([...past, { at, recipe: picture }]);
      put(next);
      setWish("");
    } catch (e) {
      toast.error(messageOf(e));
    }
  };
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setFour(four.map((r, i) => (i === last.at ? last.recipe : r)));
    setAt(last.at);
    setPast(past.slice(0, -1));
  };

  return (
    <>
      <PageHead title="Studio" note="Say what you see. A small program draws it here in your browser, so you can change every part and save it in any size." />
      <form onSubmit={(e) => (e.preventDefault(), void go())} className="glass-strong mb-4 rounded-3xl p-2.5">
        <div className="flex gap-2">
          <input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={300} aria-label="What to draw" placeholder="A warm lamp behind fog in the evening" className="h-11 min-w-0 flex-1 bg-transparent px-3 outline-none placeholder:text-soft" />
          <Button type="submit" size="lg" disabled={drawing}>{drawing ? <Loader2 className="animate-spin" /> : <Sparkles />}Draw four</Button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 px-1"><Pills label="Shape" value={form} options={FORMS} onChange={setForm} /><span aria-hidden className="h-4 w-px bg-line max-sm:hidden" /><Pills label="Sides" value={ratio} options={RATIOS.map((r) => ({ value: r, name: r }))} onChange={(r) => setRatio(r ?? "1:1")} /></div>
      </form>

      {picture ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label="Your picture" className="glass flex min-w-0 flex-col self-start rounded-3xl p-3">
            <div className="relative grid min-h-0 flex-1 place-items-center">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={at + four[0].prompt + four[0].seed} initial={{ opacity: 0, scale: 0.97, filter: "blur(8px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} className="w-full overflow-hidden rounded-2xl" style={{ maxWidth: `calc(66dvh * ${picture.ratio.split(":").map(Number).reduce((a, b) => a / b)})` }}>
                  <Picture recipe={picture} size={1200} />
                </motion.div>
              </AnimatePresence>
              {(changing || drawing) && <span className="absolute inset-0 grid place-items-center"><span className="glass-strong flex items-center gap-2 rounded-full px-4 py-2 text-sm"><Loader2 className="size-4 animate-spin" />Drawing</span></span>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 px-1">
              {WISHES.map((w) => <button key={w} type="button" disabled={changing} onClick={() => ask(w)} className="ring-focus h-8 rounded-full border bg-sheet/60 px-3 text-[0.8125rem] hover:bg-sheet disabled:opacity-50">{w}</button>)}
              <form onSubmit={(e) => (e.preventDefault(), void ask(wish))} className="min-w-40 flex-1"><input aria-label="Ask for another change" placeholder="Or say it: more blue" value={wish} onChange={(e) => setWish(e.target.value)} maxLength={200} className="ring-focus h-8 w-full rounded-full border bg-sheet/60 px-3.5 text-[0.8125rem] placeholder:text-soft" /></form>
            </div>
          </section>
          <div className="grid content-start gap-4">
            <div role="radiogroup" aria-label="The four versions" className="glass grid grid-cols-4 gap-2 rounded-2xl p-2.5 lg:grid-cols-2">
              {four.map((r, i) => (
                <motion.button key={i} type="button" role="radio" aria-checked={i === at} aria-label={`Version ${i + 1}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.07, type: "spring", stiffness: 300, damping: 24 }} onClick={() => setAt(i)} className={cn("ring-focus relative aspect-square overflow-hidden rounded-xl outline-2 outline-offset-2", i === at ? "outline-brand" : "outline-transparent")}>
                  <Picture recipe={r} size={300} fill />
                </motion.button>
              ))}
            </div>
            <Panel title="Fine-tune" action={<Button variant="ghost" size="sm" disabled={!past.length} onClick={undo}><Undo2 />Undo</Button>}><Dials recipe={picture} onChange={put} /></Panel>
            <div className="grid grid-cols-2 gap-2">
              <Button size="lg" disabled={keeping} onClick={() => act(keep({ recipe: picture }), "Kept in your library")}><FolderPlus />Keep</Button>
              <Button size="lg" variant="outline" onClick={() => savePicture(picture).catch(() => toast.error("This browser can’t save the picture."))}><Download />Save PNG</Button>
              <Button size="lg" variant="ghost" className="col-span-2" disabled={drawing} onClick={() => go(picture.prompt)}><RefreshCw />Four new ones</Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-8 flex flex-wrap gap-1.5">{IDEAS.map((i) => <button key={i} type="button" disabled={drawing} onClick={() => (setPrompt(i), void go(i))} className="glass-strong ring-focus h-9 rounded-full px-4 text-[0.8125rem] transition-transform hover:-translate-y-0.5 disabled:opacity-60">{i}</button>)}</div>
          {old.length > 0 && (
            <section>
              <h2 className="mb-4 text-lg font-medium tracking-tight">Kept in your library</h2>
              <ul className="columns-2 gap-3 lg:columns-3">
                {old.map((f, i) => (
                  <motion.li key={f.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }} className="group relative mb-3 break-inside-avoid overflow-hidden rounded-2xl">
                    <Picture recipe={f.recipe!} size={640} />
                    <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 bg-gradient-to-t sm:flex-row sm:items-end sm:justify-between from-black/65 to-transparent p-3 pt-12 text-white">
                      <Link href={`/app/library?file=${f.id}`} className="ring-focus min-w-0 rounded-sm text-sm font-medium after:absolute after:inset-0">{f.recipe!.prompt}</Link>
                      <Button variant="outline" size="sm" className="relative shrink-0 text-ink" onClick={() => (setFour([f.recipe!]), setAt(0), setPast([]), setPrompt(f.recipe!.prompt), window.scrollTo({ top: 0 }))}>Change it</Button>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
