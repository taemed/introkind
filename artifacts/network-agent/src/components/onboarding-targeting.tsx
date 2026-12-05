import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { addCustomTargeting, targetingTokens, toggleTargeting } from "@/lib/onboarding-targeting";

export function OnboardingTargeting({ id, title, options, broadOption, value, onChange, maxLength, placeholder }: {
  id: string; title: string; options: readonly string[]; broadOption: string;
  value: string; onChange: (value: string) => void; maxLength: number; placeholder: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const selected = targetingTokens(value);
  const has = (option: string) => selected.some(v => v.toLocaleLowerCase() === option.toLocaleLowerCase());
  const presets = [broadOption, ...options];
  const visible = presets.filter((option, i) => expanded
    ? option.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())
    : i < 11 || has(option));
  const customSelected = selected.filter(v => !presets.some(o => o.toLocaleLowerCase() === v.toLocaleLowerCase()));
  const choose = (option: string) => {
    const next = toggleTargeting(value, option, broadOption);
    if (next.length > maxLength) { setError(`Keep your selections within ${maxLength} characters. Remove an option before adding more.`); return; }
    onChange(next); setError("");
  };
  const add = () => {
    const result = addCustomTargeting(value, custom, broadOption, maxLength);
    setError(result.error);
    if (!result.error) { onChange(result.value); setCustom(""); }
  };
  return (
    <fieldset className="min-w-0 space-y-3" data-testid={`targeting-${id}`}>
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      {expanded && <Input aria-label={`Search ${title.toLowerCase()}`} value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${title.toLowerCase()}`} data-testid={`search-${id}`} />}
      <div id={`${id}-options`} className={cn("flex flex-wrap gap-2", expanded && "max-h-56 overflow-y-auto p-1")}>
        {[...visible, ...customSelected].map(option => <button key={option} type="button" aria-pressed={has(option)}
          onClick={() => choose(option)} data-testid={`chip-${option}`}
          className={cn("inline-flex max-w-full items-center gap-1.5 whitespace-normal break-words rounded-full border px-3.5 py-1.5 text-left text-sm transition-all active:scale-95", has(option) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30")}>
          {has(option) && <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}<span className="min-w-0 break-words">{option}</span>
        </button>)}
        {!visible.length && !customSelected.length && <p className="text-sm text-muted-foreground">No matching suggestions. Add your own below.</p>}
      </div>
      {options.length > 10 && <button type="button" className="text-sm font-medium text-comet hover:underline" aria-expanded={expanded} aria-controls={`${id}-options`}
        onClick={() => { setExpanded(!expanded); setSearch(""); }} data-testid={`show-more-${id}`}>{expanded ? "Show fewer options" : `Show all ${options.length} suggestions`}</button>}
      <div>
        <label htmlFor={`custom-${id}`} className="mb-1.5 block text-xs text-muted-foreground">Custom {id === "icps" ? "people or ICPs" : id === "cities" ? "cities or regions" : "industries"}</label>
        <div className="flex items-start gap-2">
          <Input id={`custom-${id}`} value={custom} maxLength={maxLength} onChange={e => { setCustom(e.target.value); setError(""); }}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`} data-testid={`input-custom-${id}`} />
          <Button type="button" variant="outline" onClick={add} disabled={!custom.trim()} aria-label={`Add custom ${title.toLowerCase()}`} data-testid={`add-custom-${id}`}><Plus className="mr-1 h-4 w-4" />Add</Button>
        </div>
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">Choose multiple options, or add your own separated by commas. Click a selected option to remove it.</p>
        {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </div>
    </fieldset>
  );
}
