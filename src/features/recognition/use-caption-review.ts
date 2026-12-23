import { useRef, useEffect, useMemo, useState } from "react";
import {
  buildRegions,
  type OcrChoice,
  type OcrRegion,
  type OcrRule,
  type OcrStudent,
} from "./domain/matching.ts";
import { choiceFromValue, valueForRegion, IGNORE, REVIEW } from "./domain/review.ts";
import type { useScreenshotScan } from "./browser/use-screenshot-scan.ts";

export type RuleActions = {
  saveRule: (value: {
    text: string;
    type: "ignore" | "alias";
    studentId?: string;
  }) => Promise<OcrRule[]>;
  deleteRule: (id: string) => Promise<OcrRule[]>;
};
type ReviewOptions = RuleActions & {
  scanner: ReturnType<typeof useScreenshotScan>;
  students: OcrStudent[];
  rules: OcrRule[];
  setRules: (rules: OcrRule[]) => void;
  setStatus: (message: string) => void;
  setError: (message: string) => void;
};
export function useCaptionReview({
  scanner,
  students,
  rules,
  setRules,
  setError,
  setStatus,
  saveRule,
  deleteRule,
}: ReviewOptions) {
  const { photos, photoId, setPhotoId, working } = scanner;
  const [choices, setChoices] = useState<Record<string, OcrChoice>>({});
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [editingRule, setEditingRule] = useState("");
  const [text, setText] = useState("");
  const [decision, setDecision] = useState(REVIEW);
  const editor = useRef<HTMLElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const analyzed = useMemo(
    () =>
      photos.map((photo) => ({
        ...photo,
        regions: buildRegions(photo.captions, students, rules, choices),
      })),
    [photos, students, rules, choices],
  );
  const photo = analyzed.find((p) => p.id === photoId) || analyzed[0];
  const selected = photo?.regions.find((r) => r.id === selectedId);

  function clearSelection() {
    setSelectedId("");
    setEditingRule("");
  }
  function selectPhoto(id: string) {
    setPhotoId(id);
    clearSelection();
  }
  function removePhoto(id: string) {
    const removed = scanner.removePhoto(id);
    if (!removed) return;
    clearSelection();
    const removedIds = new Set(removed.captions.map((c) => c.id));
    setChoices((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([key]) => !removedIds.has(key))),
    );
  }
  function editRule(rule: OcrRule) {
    setSelectedId("");
    setEditingRule(rule.id);
    setText(rule.text);
    setDecision(rule.type === "ignore" ? IGNORE : (rule.studentId ?? REVIEW));
    requestAnimationFrame(() => editor.current?.scrollIntoView({ block: "center" }));
  }
  function selectRegion(region: OcrRegion, at = photo?.id) {
    setPhotoId(at || "");
    setSelectedId(region.id);
    setEditingRule("");
    setText(region.text.slice(0, 120));
    setDecision(valueForRegion(region));
    setError("");
    requestAnimationFrame(() =>
      editor.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }

  async function applyRegion(remember: boolean) {
    if (!selected && !editingRule) return;
    const choice = choiceFromValue(decision);
    setError("");
    try {
      if (remember) {
        if (choice.type === "review") return;
        setSaving(true);
        const next = await saveRule({ text, ...choice });
        if (!mounted.current) return;
        setRules(next);
        setStatus("Правило збережено для наступних скрінів.");
      }
      if (selected)
        setChoices((previous) => ({
          ...previous,
          ...Object.fromEntries(selected.captionIds.map((id) => [id, choice])),
        }));
      if (editingRule) {
        setEditingRule("");
        setText("");
        setDecision(REVIEW);
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }
  async function forget(id: string) {
    setSaving(true);
    setError("");
    try {
      setRules(await deleteRule(id));
      setStatus("Правило видалено.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  return {
    analyzed,
    photo,
    selectedId,
    saving,
    selectPhoto,
    removePhoto,
    selectRegion,
    editRule,
    forget,
    visible: Boolean(photos.length || editingRule),
    editorProps: {
      editor,
      students,
      selected,
      editingRule,
      text,
      decision,
      setText,
      setDecision,
      applyRegion,
      working,
      saving,
    },
  };
}
