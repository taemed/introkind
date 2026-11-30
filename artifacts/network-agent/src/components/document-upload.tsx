import { useRef, useState } from "react";
import { FileText, Upload, Loader2, Trash2, ArrowDownToLine, ScanText } from "lucide-react";
import { useRequestDocumentUpload, useExtractDocument, useDeleteDocument, type Document } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { errMsg, errStatus, useRefresh, ago } from "@/lib/orbit";

const MAX = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
};

export function DocumentUpload({ documents, onAdopt }: { documents: Document[]; onAdopt: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<"idle" | "uploading" | "extracting">("idle");
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const request = useRequestDocumentUpload();
  const extract = useExtractDocument();
  const del = useDeleteDocument();
  const refresh = useRefresh();
  const { toast } = useToast();

  const handle = async (file: File) => {
    setError(null);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const contentType = TYPES[ext];
    if (!contentType) return setError("Only PDF, DOCX or TXT files are supported.");
    if (file.size > MAX) return setError("That file is over 5 MB.");
    if (file.size === 0) return setError("That file is empty.");
    try {
      setPhase("uploading");
      const { document, uploadUrl } = await request.mutateAsync({ data: { name: file.name, contentType, size: file.size } });
      const put = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": contentType } });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      setPhase("extracting");
      await extract.mutateAsync({ id: document.id });
      setOpenId(document.id);
      refresh();
    } catch (e) {
      setError(errStatus(e) === 503 ? "Document storage isn't available yet, so nothing was uploaded. You can skip this and write your bio by hand." : errMsg(e));
      refresh();
    } finally {
      setPhase("idle");
      if (input.current) input.current.value = "";
    }
  };

  const reextract = (id: string) =>
    extract.mutate({ id }, { onSuccess: () => { setOpenId(id); refresh(); }, onError: (e) => toast({ title: "Extraction failed", description: errMsg(e), variant: "destructive" }) });

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={phase !== "idle"}
        className="group flex w-full items-center gap-4 rounded-xl border border-dashed border-input bg-card px-5 py-5 text-left transition hover:border-comet hover:bg-comet/5 disabled:opacity-70"
        data-testid="button-upload-document"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary transition group-hover:bg-comet group-hover:text-white">
          {phase === "idle" ? <Upload className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}
        </div>
        <div>
          <div className="text-sm font-medium">
            {phase === "uploading" ? "Uploading..." : phase === "extracting" ? "Reading your document..." : "Upload a resume, deck or one-pager"}
          </div>
          <div className="text-xs text-muted-foreground">PDF, DOCX or TXT, up to 5 MB. You review everything before it's used.</div>
        </div>
      </button>
      <input ref={input} type="file" accept=".pdf,.docx,.txt" className="hidden" onChange={(e) => e.target.files?.[0] && handle(e.target.files[0])} data-testid="input-document-file" />
      {error && <p className="text-sm text-destructive" data-testid="text-upload-error">{error}</p>}

      {documents.map((d) => (
        <div key={d.id} className="rounded-xl border border-border bg-card" data-testid={`card-document-${d.id}`}>
          <div className="flex items-center gap-3 px-4 py-3">
            <FileText className="h-4 w-4 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{d.name}</div>
              <div className="text-xs text-muted-foreground">{(d.size / 1024).toFixed(0)} KB · {d.status} · {ago(d.createdAt)}</div>
            </div>
            {d.extractedText ? (
              <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === d.id ? null : d.id)} data-testid={`button-toggle-text-${d.id}`}>
                {openId === d.id ? "Hide" : "Review text"}
              </Button>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => reextract(d.id)} disabled={extract.isPending}>
                <ScanText className="mr-1.5 h-3.5 w-3.5" /> Extract
              </Button>
            )}
            <Button size="icon" variant="ghost" onClick={() => del.mutate({ id: d.id }, { onSuccess: () => refresh(), onError: (e) => toast({ title: "Couldn't delete", description: errMsg(e), variant: "destructive" }) })} data-testid={`button-delete-document-${d.id}`}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
          {openId === d.id && d.extractedText && (
            <div className="rise border-t border-border px-4 py-3">
              <div className="mb-2 text-xs text-muted-foreground">Extracted text. Check it for accuracy; Orbit never adopts it automatically.</div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-secondary/60 p-3 font-sans text-xs leading-relaxed">{d.extractedText}</pre>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => onAdopt(d.extractedText)} data-testid={`button-adopt-${d.id}`}>
                <ArrowDownToLine className="mr-1.5 h-3.5 w-3.5" /> Use as starting point for my bio
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
