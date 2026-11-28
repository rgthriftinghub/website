"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { MediaImage as Image } from "@/components/ui/media-image";
import { ApiClientError } from "@/lib/api/client";
import { listCategories, uploadAdminProductImage } from "@/lib/api/catalog";
import type { Category } from "@/lib/api/types";
import {
  getAdminHomepageContent,
  HOMEPAGE_FIELDS,
  HOMEPAGE_SECTIONS,
  saveAdminHomepageContent,
  type HomepageContent,
  type HomepageSection,
} from "@/lib/homepage-content";

/** Field errors from the API, keyed by content key, plus a readable summary. */
function readErrors(cause: unknown): { message: string; fields: Record<string, string> } {
  const fields: Record<string, string> = {};
  if (cause instanceof ApiClientError && Array.isArray(cause.detail)) {
    const messages: string[] = [];
    for (const entry of cause.detail) {
      const issue = entry as { msg?: string; loc?: unknown[] };
      if (!issue?.msg) continue;
      const key = Array.isArray(issue.loc) ? String(issue.loc[issue.loc.length - 1]) : "";
      if (key) fields[key] = issue.msg;
      const label = HOMEPAGE_FIELDS[key]?.label;
      messages.push(label ? `${label} (${key}): ${issue.msg}` : issue.msg);
    }
    if (messages.length) return { message: messages.join("; "), fields };
  }
  return { message: cause instanceof Error ? cause.message : "Could not save.", fields };
}

export function AdminHomepageContent() {
  const [values, setValues] = useState<HomepageContent | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [messages, setMessages] = useState<Record<string, { tone: "ok" | "error"; text: string }>>({});

  useEffect(() => {
    getAdminHomepageContent()
      .then((saved) => {
        const initial: HomepageContent = {};
        for (const [key, field] of Object.entries(HOMEPAGE_FIELDS)) initial[key] = saved[key] ?? field.fallback;
        setValues(initial);
      })
      .catch((cause) => setLoadError(cause instanceof Error ? cause.message : "Could not load homepage content."));
    listCategories().then(setCategories).catch(() => undefined);
  }, []);

  const set = (key: string, value: string) => setValues((current) => ({ ...(current ?? {}), [key]: value }));

  async function upload(section: HomepageSection, key: string, file: File | undefined) {
    if (!file) return;
    setBusy(key); setErrors((current) => ({ ...current, [key]: "" }));
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const uploaded = await uploadAdminProductImage(file, (percent) => setBusy(`${key}:${percent}`));
      set(key, uploaded.image_url);
      setMessages((current) => ({ ...current, [section.title]: { tone: "ok", text: "Image uploaded. Press Save to publish it." } }));
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "Could not upload the image.";
      setErrors((current) => ({ ...current, [key]: text }));
      setMessages((current) => ({ ...current, [section.title]: { tone: "error", text: `${HOMEPAGE_FIELDS[key].label} (${key}): ${text}` } }));
    } finally { setBusy(""); }
  }

  async function save(section: HomepageSection) {
    if (!values) return;
    setBusy(section.title);
    setMessages((current) => ({ ...current, [section.title]: { tone: "ok", text: "" } }));
    const keys = section.fields.map((field) => field.key);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !keys.includes(key))));
    try {
      await saveAdminHomepageContent(Object.fromEntries(keys.map((key) => [key, values[key] ?? ""])));
      setMessages((current) => ({ ...current, [section.title]: { tone: "ok", text: `${section.title} saved. The homepage updates within about a minute.` } }));
    } catch (cause) {
      const parsed = readErrors(cause);
      setErrors((current) => ({ ...current, ...parsed.fields }));
      setMessages((current) => ({ ...current, [section.title]: { tone: "error", text: parsed.message } }));
    } finally { setBusy(""); }
  }

  const cardCategory = (title: string) => {
    const match = /^Category card (\d+)$/.exec(title);
    if (!match) return null;
    const category = categories[Number(match[1]) - 1];
    return category ? `Currently shows: ${category.name}` : "No category in this position yet.";
  };

  return (
    <>
      <header>
        <p className="eyebrow">Store settings</p>
        <h1 className="mt-2 text-3xl">Homepage content</h1>
        <p className="mt-2.5 max-w-2xl text-sm text-ink-muted">
          Edit the texts and images on the customer homepage. Clear a field and save to go back to the original text.
        </p>
      </header>

      {loadError ? <p role="alert" className="mt-6 text-sm text-danger">{loadError}</p> : null}
      {!values && !loadError ? <p className="mt-6 text-sm text-stone" role="status">Loading…</p> : null}

      {values ? (
        <div className="mt-7 grid gap-5 lg:grid-cols-2">
          {HOMEPAGE_SECTIONS.map((section) => {
            const message = messages[section.title];
            const note = cardCategory(section.title);
            return (
              <section key={section.title} className="space-y-4 border border-line bg-paper p-5">
                <div>
                  <h2 className="font-display text-xl">{section.title}</h2>
                  {note ? <p className="mt-1 text-xs text-ink-muted">{note}</p> : null}
                </div>
                {section.fields.map((field) => {
                  const error = errors[field.key] ? <span role="alert" className="mt-1 block text-xs text-danger">{errors[field.key]}</span> : null;
                  const hint = field.hint ? <span className="mt-1 block text-xs text-ink-muted">{field.hint}</span> : null;
                  if (field.kind === "image") {
                    const value = values[field.key] ?? "";
                    const uploading = busy.startsWith(`${field.key}:`) || busy === field.key;
                    return (
                      <div key={field.key} className="space-y-2 text-sm">
                        <p>{field.label}</p>
                        {value ? (
                          <div className="relative h-32 w-full max-w-56 overflow-hidden border border-line bg-paper-alt">
                            <Image src={value} alt="" fill sizes="224px" className="object-cover" />
                          </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex cursor-pointer items-center border border-line-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:border-ink">
                            {uploading ? `Uploading ${busy.split(":")[1] ?? 0}%…` : value ? "Replace" : "Upload image"}
                            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={Boolean(busy)} onChange={(event) => { void upload(section, field.key, event.target.files?.[0]); event.currentTarget.value = ""; }} />
                          </label>
                          {value ? <button type="button" className="text-xs text-danger underline" onClick={() => set(field.key, "")}>Remove</button> : null}
                        </div>
                        {hint}{error}
                      </div>
                    );
                  }
                  return (
                    <label key={field.key} className="block text-sm">
                      {field.label}
                      {field.kind === "textarea" ? (
                        <textarea rows={3} value={values[field.key] ?? ""} onChange={(event) => set(field.key, event.target.value)} placeholder={field.fallback} className="mt-1 block w-full border border-line px-3 py-2" />
                      ) : (
                        <input value={values[field.key] ?? ""} onChange={(event) => set(field.key, event.target.value)} placeholder={field.fallback} className="mt-1 block h-11 w-full border border-line px-3" />
                      )}
                      {hint}{error}
                    </label>
                  );
                })}
                {message?.text ? <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm text-danger" : "text-sm text-green-800"}>{message.text}</p> : null}
                <Button type="button" disabled={Boolean(busy)} onClick={() => void save(section)}>{busy === section.title ? "Saving…" : "Save"}</Button>
              </section>
            );
          })}
        </div>
      ) : null}
    </>
  );
}
