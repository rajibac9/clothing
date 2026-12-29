import { Download } from "lucide-react";
import { useState, type ReactNode } from "react";

import { downloadReportExport } from "@/api/services/reports";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastProvider";
import { Can } from "@/permissions/Can";
import { friendlyErrorMessage } from "@/utils/apiError";

export interface ReportFile {
  path: string;
  name: string;
  permission: string;
  params?: Record<string, string | undefined>;
}

/** A report on a card, with the same rows as a file to take away. */
export function ReportCard({ title, description, file, children }: { title: string; description?: string; file?: ReportFile; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} action={file && <Can code={file.permission}><Downloads file={file} /></Can>} />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

function Downloads({ file }: { file: ReportFile }) {
  const { push } = useToast();
  const [busy, setBusy] = useState("");

  const take = async (format: "csv" | "pdf") => {
    setBusy(format);
    try {
      await downloadReportExport(file.path, file.params, format, file.name);
      push({ variant: "success", title: "Downloaded" });
    } catch (err) {
      push({ variant: "error", title: "Couldn't download it", description: friendlyErrorMessage(err) });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" loading={busy === "csv"} onClick={() => void take("csv")}>
        <Download className="h-3.5 w-3.5" /> For Excel
      </Button>
      <Button size="sm" variant="outline" loading={busy === "pdf"} onClick={() => void take("pdf")}>
        <Download className="h-3.5 w-3.5" /> PDF
      </Button>
    </div>
  );
}
