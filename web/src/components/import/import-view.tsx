"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowLeft, Check, FileSpreadsheet, FileUp, Lock, Map } from "lucide-react";
import { usePrefs } from "@/components/providers";
import { Segmented } from "@/components/map/segmented";
import { fmtDay } from "@/components/map/format";
import { newId, useLedger } from "@/components/ledger-store";
import { addImported } from "@/lib/edit";
import { MAX_BYTES, parseCsv, type CsvTable } from "@/lib/csv";
import { buildRows, existingEntries, guessMapping, markDuplicates, type DateFormat, type ImportRow, type Mapping } from "@/lib/import";
import type { Ledger } from "@/lib/ledger";
import { formatMoney, money, sum } from "@/lib/money";
import { sampleCsv } from "@/lib/sample-csv";

const card = "rounded-card bg-surface shadow-card";
const press = "transition-transform duration-150 ease-out active:scale-[0.97]";
const select =
  "h-11 w-full min-w-0 rounded-2xl bg-surface-2 px-3 text-sm font-semibold text-text outline-none focus-visible:ring-2 focus-visible:ring-lime-ink";
const PAGE = 100;

type Step = "file" | "map" | "review" | "done";

export function ImportView() {
  const { ledger } = useLedger();
  if (!ledger) return <div className="min-h-dvh" aria-busy="true" />;
  return <Importer ledger={ledger} />;
}

function Importer({ ledger }: { ledger: Ledger }) {
  const { t } = useTranslation();
  const { currency } = usePrefs();
  const { update } = useLedger();
  const [step, setStep] = useState<Step>("file");
  const [file, setFile] = useState<{ name: string; table: CsvTable } | null>(null);
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [added, setAdded] = useState<ImportRow[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // Move focus to the new step's heading so keyboard and screen reader users land on it.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  function load(name: string, text: string): string | null {
    const table = parseCsv(text);
    if (table.headers.length < 2 || table.rows.length === 0) return t("imp.errEmpty");
    setFile({ name, table });
    setMapping(guessMapping(table, currency));
    setStep("map");
    return null;
  }

  function review() {
    if (!file || !mapping) return;
    const built = markDuplicates(buildRows(file.table, mapping), existingEntries(ledger));
    setRows(built);
    // Readable, non-duplicate rows start ticked; possible duplicates wait for a decision.
    setPicked(new Set(built.filter((r) => !r.issue && !r.duplicateOf).map((r) => r.line)));
    setStep("review");
  }

  function confirm() {
    const chosen = rows.filter((r) => picked.has(r.line) && r.date && r.amount);
    update((l) =>
      addImported(
        l,
        chosen.map((r) => ({ date: r.date!, description: r.description || t("imp.noDescription"), amount: r.amount! })),
        newId,
      ),
    );
    setAdded(chosen);
    setStep("done");
  }

  function restart() {
    setFile(null);
    setMapping(null);
    setRows([]);
    setPicked(new Set());
    setStep("file");
  }

  const stepNo = step === "file" ? 1 : step === "map" ? 2 : 3;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 lg:pt-8">
      <header>
        <h1 className="text-xl font-bold leading-tight tracking-[-0.03em] sm:text-3xl">{t("imp.title")}</h1>
        <p className="mt-0.5 text-sm font-semibold text-text-2">{t("imp.sub")}</p>
      </header>

      {step !== "done" && (
        <ol className="mt-5 flex items-center gap-2 text-xs font-bold" aria-label={t("imp.stepOf", { n: stepNo })}>
          {(["file", "columns", "review"] as const).map((s, i) => {
            const state = i + 1 < stepNo ? "done" : i + 1 === stepNo ? "now" : "next";
            return (
              <li key={s} className="flex items-center gap-2" aria-current={state === "now" ? "step" : undefined}>
                {i > 0 && <span className="h-px w-4 bg-line sm:w-8" aria-hidden />}
                <span
                  className={`grid size-6 place-items-center rounded-full text-[0.7rem] ${
                    state === "now" ? "bg-lime text-on-lime" : state === "done" ? "bg-surface-2 text-lime-ink" : "bg-surface-2 text-text-3"
                  }`}
                  aria-hidden
                >
                  {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={state === "next" ? "text-text-3" : "text-text"}>{t(`imp.steps.${s}`)}</span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-5">
        {step === "file" && <FileStep headingRef={heading} onLoad={load} today={ledger.today} />}
        {step === "map" && file && mapping && (
          <MapStep headingRef={heading} file={file} mapping={mapping} onChange={setMapping} onBack={restart} onNext={review} />
        )}
        {step === "review" && (
          <ReviewStep
            headingRef={heading}
            rows={rows}
            picked={picked}
            onPick={setPicked}
            onBack={() => setStep("map")}
            onConfirm={confirm}
            ledger={ledger}
          />
        )}
        {step === "done" && (
          <DoneStep headingRef={heading} added={added} skipped={rows.length - added.length} ledger={ledger} onAgain={restart} />
        )}
      </div>
    </div>
  );
}

function FileStep({
  headingRef,
  onLoad,
  today,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onLoad: (name: string, text: string) => string | null;
  today: string;
}) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function take(f: File | undefined) {
    if (!f) return;
    setError(null);
    if (f.size > MAX_BYTES) return setError(t("imp.errSize"));
    if (!/\.(csv|txt)$/i.test(f.name) && !/^text\//.test(f.type)) return setError(t("imp.errType"));
    try {
      setError(onLoad(f.name, await f.text()));
    } catch {
      setError(t("imp.errRead"));
    }
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    void take(e.dataTransfer.files[0]);
  }

  return (
    <section aria-labelledby="file-title">
      <h2 id="file-title" ref={headingRef} tabIndex={-1} className="sr-only">
        {t("imp.steps.file")}
      </h2>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`${card} flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed px-6 py-10 text-center transition-colors duration-150 focus-within:ring-2 focus-within:ring-lime-ink ${
          over ? "border-lime-ink bg-surface-2" : "border-line hover:bg-surface-2"
        }`}
      >
        <span className="hue-lime icon-dot grid size-14 place-items-center rounded-full" aria-hidden>
          <FileUp className="size-6" strokeWidth={1.9} />
        </span>
        <span className="text-base font-bold">{t("imp.choose")}</span>
        <span className="text-sm text-text-2">{t("imp.dropHint")}</span>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          className="sr-only"
          aria-describedby={error ? "file-error" : "file-private"}
          onChange={(e) => {
            void take(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <p id="file-error" role="alert" className="mt-3 flex items-start gap-2 text-sm font-semibold text-coral">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p id="file-private" className="flex items-center gap-2 text-xs font-medium text-text-2">
          <Lock className="size-3.5 shrink-0" aria-hidden /> {t("imp.private")}
        </p>
        <button
          type="button"
          onClick={() => setError(onLoad(t("imp.sampleName"), sampleCsv(today)))}
          className={`flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-xs font-bold shadow-card hover:bg-surface-2 ${press}`}
        >
          <FileSpreadsheet className="size-4" aria-hidden /> {t("imp.sample")}
        </button>
      </div>
    </section>
  );
}

function MapStep({
  headingRef,
  file,
  mapping,
  onChange,
  onBack,
  onNext,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  file: { name: string; table: CsvTable };
  mapping: Mapping;
  onChange: (m: Mapping) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const [tried, setTried] = useState(false);
  const { headers } = file.table;
  const set = (patch: Partial<Mapping>) => onChange({ ...mapping, ...patch });
  const preview = buildRows({ ...file.table, rows: file.table.rows.slice(0, 5) }, mapping);

  const problem =
    mapping.date === null
      ? t("imp.needDate")
      : mapping.mode === "single" && mapping.amount === null
        ? t("imp.needAmount")
        : mapping.mode === "split" && (mapping.moneyIn === null || mapping.moneyOut === null)
          ? t("imp.needInOut")
          : null;

  const column = (key: "date" | "description" | "amount" | "moneyIn" | "moneyOut") => (
    <label className="grid gap-1.5">
      <span className="text-xs font-bold text-text-2">{t(`imp.col.${key}`)}</span>
      <select
        className={select}
        value={mapping[key] ?? ""}
        onChange={(e) => set({ [key]: e.target.value === "" ? null : Number(e.target.value) })}
        aria-invalid={tried && problem !== null && mapping[key] === null && key !== "description"}
      >
        <option value="">{t("imp.none")}</option>
        {headers.map((h, i) => (
          <option key={i} value={i}>
            {h}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section aria-labelledby="map-title" className="grid gap-4">
      <div className={`${card} p-5`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="map-title" ref={headingRef} tabIndex={-1} className="text-base font-bold tracking-tight outline-none">
            {t("imp.mapTitle")}
          </h2>
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-text-2">
            <FileSpreadsheet className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{t("imp.fileRows", { name: file.name, count: file.table.rows.length })}</span>
          </span>
        </div>
        <p className="mt-1 text-sm text-text-2">{t("imp.mapHint")}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {column("date")}
          {column("description")}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="text-xs font-bold text-text-2">{t("imp.amountMode")}</span>
          <Segmented
            size="sm"
            label={t("imp.amountMode")}
            value={mapping.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { value: "single", label: t("imp.mode.single") },
              { value: "split", label: t("imp.mode.split") },
            ]}
          />
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {mapping.mode === "single" ? (
            column("amount")
          ) : (
            <>
              {column("moneyIn")}
              {column("moneyOut")}
            </>
          )}
        </div>
        {mapping.mode === "single" && (
          <label className="mt-4 flex items-start gap-3">
            <input
              type="checkbox"
              checked={mapping.flip}
              onChange={(e) => set({ flip: e.target.checked })}
              className="mt-0.5 size-5 shrink-0 accent-[var(--lime-ink)]"
            />
            <span>
              <span className="block text-sm font-bold">{t("imp.flip")}</span>
              <span className="block text-xs text-text-2">{t("imp.flipHint")}</span>
            </span>
          </label>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="text-xs font-bold text-text-2">{t("imp.dateFormat")}</span>
            <select className={select} value={mapping.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as DateFormat })}>
              {(["DMY", "YMD", "MDY"] as const).map((f) => (
                <option key={f} value={f}>
                  {t(`imp.fmt.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-1.5">
            <span className="text-xs font-bold text-text-2" aria-hidden>
              {t("imp.currency")}
            </span>
            <Segmented
              label={t("imp.currency")}
              value={mapping.currency}
              onChange={(currency) => set({ currency })}
              options={[
                { value: "ALL", label: "ALL (L)" },
                { value: "EUR", label: "EUR (€)" },
              ]}
            />
          </div>
        </div>
      </div>

      <div className={`${card} overflow-hidden`}>
        <h3 className="px-5 pt-4 text-sm font-bold">{t("imp.preview")}</h3>
        <ul className="mt-2 divide-y divide-line">
          {preview.map((r) => (
            <li key={r.line} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-baseline gap-3 px-5 py-2.5 text-sm">
              <span className={r.date ? "text-text-2" : "font-bold text-coral"}>
                {r.date ? fmtDay(r.date, lang, { day: "numeric", month: "short", year: "2-digit" }) : t("imp.cantRead")}
              </span>
              <span className="truncate font-semibold">
                {r.description || <span className="text-text-3">{t("imp.noDescription")}</span>}
              </span>
              <span className={`num text-right font-bold ${r.amount ? "" : "text-coral"}`}>
                {r.amount ? formatMoney(r.amount, lang, { signed: true }) : t("imp.cantRead")}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {tried && problem && (
        <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-coral">
          <AlertCircle className="size-4 shrink-0" aria-hidden /> {problem}
        </p>
      )}
      <div className="flex items-center justify-between gap-3 pb-6">
        <button
          type="button"
          onClick={onBack}
          className={`flex h-11 items-center gap-2 rounded-full px-4 text-sm font-bold text-text-2 hover:bg-surface hover:text-text ${press}`}
        >
          <ArrowLeft className="size-4" aria-hidden /> {t("imp.change")}
        </button>
        <button
          type="button"
          onClick={() => {
            setTried(true);
            if (!problem) onNext();
          }}
          className={`h-11 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}
        >
          {t("imp.next")}
        </button>
      </div>
    </section>
  );
}

function ReviewStep({
  headingRef,
  rows,
  picked,
  onPick,
  onBack,
  onConfirm,
  ledger,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  rows: ImportRow[];
  picked: Set<number>;
  onPick: (s: Set<number>) => void;
  onBack: () => void;
  onConfirm: () => void;
  ledger: Ledger;
}) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const [all, setAll] = useState(false);
  const readable = rows.filter((r) => !r.issue);
  const dupes = readable.filter((r) => r.duplicateOf).length;
  const bad = rows.length - readable.length;
  const ready = readable.length - dupes;
  const shown = all ? rows : rows.slice(0, PAGE);
  const chosen = rows.filter((r) => picked.has(r.line));
  const allOn = readable.length > 0 && readable.every((r) => picked.has(r.line));

  function toggle(line: number) {
    const next = new Set(picked);
    if (next.has(line)) next.delete(line);
    else next.add(line);
    onPick(next);
  }

  return (
    <section aria-labelledby="review-title" className="grid gap-4">
      <div className={`${card} p-5`}>
        <h2 id="review-title" ref={headingRef} tabIndex={-1} className="text-base font-bold tracking-tight outline-none">
          {t("imp.reviewTitle")}
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
          <li className="rounded-full bg-surface-2 px-3 py-1.5">{t("imp.ready", { count: ready })}</li>
          {dupes > 0 && <li className="rounded-full bg-surface-2 px-3 py-1.5 text-apricot">{t("imp.dupes", { count: dupes })}</li>}
          {bad > 0 && <li className="rounded-full bg-surface-2 px-3 py-1.5 text-coral">{t("imp.bad", { count: bad })}</li>}
        </ul>
        {dupes > 0 && <p className="mt-3 text-sm text-text-2">{t("imp.dupHint")}</p>}
      </div>

      <div className={`${card} overflow-hidden`}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <button
            type="button"
            onClick={() => onPick(allOn ? new Set() : new Set(readable.map((r) => r.line)))}
            className="h-9 rounded-full px-3 text-xs font-bold text-text-2 hover:bg-surface-2 hover:text-text"
          >
            {allOn ? t("imp.selectNone") : t("imp.selectAll")}
          </button>
          <span className="num text-xs font-bold text-text-2">
            {chosen.length} / {readable.length}
          </span>
        </div>
        <ul className="divide-y divide-line">
          {shown.map((r) => {
            const on = picked.has(r.line);
            const amount = r.amount ? formatMoney(r.amount, lang, { signed: true }) : "";
            const desc = r.description || t("imp.noDescription");
            return (
              <li key={r.line}>
                <label className={`flex items-start gap-3 px-4 py-3 ${r.issue ? "cursor-default" : "cursor-pointer hover:bg-surface-2"}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={!!r.issue}
                    onChange={() => toggle(r.line)}
                    aria-label={t("imp.include", { line: r.line, description: desc, amount })}
                    className="mt-0.5 size-5 shrink-0 accent-[var(--lime-ink)] disabled:opacity-40"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-bold ${r.issue ? "text-text-2" : ""}`}>{desc}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-2">
                      <span>
                        {r.date ? fmtDay(r.date, lang, { weekday: "short", day: "numeric", month: "short" }) : t("imp.line", { n: r.line })}
                      </span>
                      {r.issue && <span className="font-bold text-coral">{t(`imp.issue.${r.issue}`)}</span>}
                      {r.duplicateOf && (
                        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[0.65rem] font-bold text-apricot">
                          {t(r.duplicateOf === "ledger" ? "imp.dupLedger" : "imp.dupFile")}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className={`num shrink-0 text-sm font-bold ${on ? "" : "text-text-2"}`}>{amount}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {!all && rows.length > PAGE && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="w-full border-t border-line px-4 py-3 text-xs font-bold text-text-2 hover:bg-surface-2"
          >
            {t("imp.showAll", { count: rows.length })}
          </button>
        )}
      </div>

      <div className="sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-10 lg:bottom-4">
        <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-3 pl-4`}>
          <button
            type="button"
            onClick={onBack}
            className={`flex h-11 items-center gap-2 rounded-full px-3 text-sm font-bold text-text-2 hover:bg-surface-2 hover:text-text ${press}`}
          >
            <ArrowLeft className="size-4" aria-hidden /> {t("imp.back")}
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-text-2 sm:inline">
              {chosen.length > 0 ? t("imp.confirmNote") : t("imp.nothingSelected")}
            </span>
            <button
              type="button"
              onClick={onConfirm}
              disabled={chosen.length === 0}
              aria-describedby="confirm-note"
              className={`h-11 rounded-full bg-lime px-5 text-sm font-bold text-on-lime disabled:cursor-not-allowed disabled:opacity-40 ${press}`}
            >
              {t("imp.confirm", { count: chosen.length })}
            </button>
          </div>
          <span id="confirm-note" className="sr-only">
            {chosen.length > 0
              ? `${t("imp.confirmNote")} ${formatMoney(
                  sum(
                    chosen.map((r) => r.amount!),
                    chosen[0].amount!.currency,
                    ledger.rates,
                  ),
                  lang,
                  { signed: true },
                )}`
              : t("imp.nothingSelected")}
          </span>
        </div>
      </div>
    </section>
  );
}

function DoneStep({
  headingRef,
  added,
  skipped,
  ledger,
  onAgain,
}: {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  added: ImportRow[];
  skipped: number;
  ledger: Ledger;
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const cur = added[0]?.amount?.currency ?? "ALL";
  const inSum = sum(
    added.filter((r) => r.amount!.minor > 0).map((r) => r.amount!),
    cur,
    ledger.rates,
  );
  const outSum = sum(
    added.filter((r) => r.amount!.minor < 0).map((r) => money(-r.amount!.minor, r.amount!.currency)),
    cur,
    ledger.rates,
  );
  return (
    <section aria-labelledby="done-title" className={`${card} p-6 text-center sm:p-8`}>
      <span className="hue-lime icon-dot mx-auto grid size-14 place-items-center rounded-full" aria-hidden>
        <Check className="size-7" strokeWidth={2.4} />
      </span>
      <h2 id="done-title" ref={headingRef} tabIndex={-1} className="mt-4 text-2xl font-bold tracking-[-0.03em] outline-none">
        {t("imp.doneTitle", { count: added.length })}
      </h2>
      <p className="num mt-1.5 text-sm font-semibold text-text-2">
        {t("imp.doneBody", { in: formatMoney(inSum, lang), out: formatMoney(outSum, lang) })}
      </p>
      {skipped > 0 && <p className="mt-1 text-sm text-text-2">{t("imp.skipped", { count: skipped })}</p>}
      <p className="mt-4 text-xs font-medium text-text-2">{t("imp.doneWhere")}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onAgain}
          className={`h-11 rounded-full bg-surface-2 px-5 text-sm font-bold hover:bg-surface-3 ${press}`}
        >
          {t("imp.another")}
        </button>
        <Link href="/" className={`flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime ${press}`}>
          <Map className="size-4" aria-hidden /> {t("imp.toMap")}
        </Link>
      </div>
    </section>
  );
}
