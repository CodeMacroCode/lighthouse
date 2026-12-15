"use client";

import React, { useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Upload,
  Download,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import {
  clusterService,
  BulkImportClustersResponse,
} from "@/services/api/clusterService";

interface BulkImportClustersModalProps {
  onSuccess?: () => void;
}

const TEMPLATE_HEADERS = [
  "Name",
  "Code",
  "Zone",
  "Description",
  "Status",
];

const TEMPLATE_SAMPLE_ROWS = [
  {
    Name: "Mumbai Cluster",
    Code: "MUM-C1",
    Zone: "West",
    Description: "Mumbai metropolitan centres",
    Status: "active",
  },
  {
    Name: "Bengaluru Cluster",
    Code: "BLR-C1",
    Zone: "South",
    Description: "Bengaluru urban centres",
    Status: "active",
  },
];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function BulkImportClustersModal({ onSuccess }: BulkImportClustersModalProps) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, any>[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<BulkImportClustersResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [restoredRows, setRestoredRows] = useState<Record<number, boolean>>({});
  const [restoringRow, setRestoringRow] = useState<number | null>(null);
  const [isRestoringAll, setIsRestoringAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFile(null);
    setPreviewRows([]);
    setResult(null);
    setUploadError(null);
    setRestoredRows({});
    setRestoringRow(null);
    setIsRestoringAll(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadTemplate = (format: "xlsx" | "csv") => {
    const ws = XLSX.utils.json_to_sheet(TEMPLATE_SAMPLE_ROWS, {
      header: TEMPLATE_HEADERS,
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Clusters_Template");
    if (format === "csv") {
      XLSX.writeFile(wb, "Clusters_Bulk_Import_Template.csv", { bookType: "csv" });
    } else {
      XLSX.writeFile(wb, "Clusters_Bulk_Import_Template.xlsx");
    }
  };

  const parseFilePreview = async (selectedFile: File) => {
    try {
      const buffer = await selectedFile.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setPreviewRows([]);
        return;
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(
        wb.Sheets[firstSheet],
        { defval: "" }
      );
      setPreviewRows(rows);
    } catch {
      setPreviewRows([]);
    }
  };

  const handleFileSelect = async (selectedFile: File | null) => {
    setResult(null);
    setUploadError(null);
    setRestoredRows({});

    if (!selectedFile) {
      setFile(null);
      setPreviewRows([]);
      return;
    }

    const ext = selectedFile.name.split(".").pop()?.toLowerCase();
    if (!ext || !["xlsx", "xls", "csv"].includes(ext)) {
      setUploadError("Please upload a valid .xlsx, .xls, or .csv file.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE_BYTES) {
      setUploadError("File size exceeds the 5 MB limit.");
      return;
    }

    setFile(selectedFile);
    await parseFilePreview(selectedFile);
  };

  const handleUpload = async () => {
    if (!file) {
      setUploadError("Please select a file to upload.");
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setResult(null);
    setRestoredRows({});

    try {
      const res = await clusterService.bulkImportClusters(file);
      setResult(res);
      const createdCount = res?.summary?.createdCount ?? 0;
      const failedCount = res?.summary?.failedCount ?? 0;

      if (createdCount > 0) {
        toast.success(
          res.message ||
            `Bulk cluster import completed: ${createdCount} created${failedCount ? `, ${failedCount} failed` : ""}.`
        );
        onSuccess?.();
      } else if (failedCount > 0) {
        toast.warning("All rows failed validation. Check the details below.");
      }
    } catch (err: any) {
      const errData: BulkImportClustersResponse | undefined = err?.response?.data;
      if (errData && (errData.summary || Array.isArray(errData.failed))) {
        setResult(errData);
        if ((errData.summary?.createdCount ?? 0) > 0) {
          onSuccess?.();
        }
      } else {
        const msg =
          errData?.message ||
          err?.message ||
          "Failed to import clusters. Please check the file and try again.";
        setUploadError(msg);
        toast.error(msg);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const summary = result?.summary;
  const failedRows = result?.failed || [];
  const isTrashedReason = (reason?: string) =>
    Boolean(reason && reason.toLowerCase().includes("trash"));
  const trashedFailedRows = failedRows.filter(
    (f) => isTrashedReason(f.reason) && !restoredRows[f.row]
  );

  const resolveAndRestoreCluster = async (f: {
    row: number;
    name?: string;
    code?: string;
    zone?: string;
    existingId?: string;
    id?: string;
    _id?: string;
  }) => {
    const directId = f.existingId || f.id || f._id;
    if (directId) {
      await clusterService.restoreCluster(directId);
      return true;
    }

    try {
      await clusterService.createCluster({
        name: f.name || f.code || "",
        code: (f.code || "").toUpperCase(),
        zone: f.zone || "",
      });
      return true;
    } catch (err: any) {
      const data = err?.response?.data;
      const existingId =
        data?.existingId || data?.deletedCluster?.id || data?.deletedCluster?._id;
      if (existingId) {
        await clusterService.restoreCluster(existingId);
        return true;
      }
      throw err;
    }
  };

  const handleRestoreRow = async (f: {
    row: number;
    name?: string;
    code?: string;
    zone?: string;
    existingId?: string;
    id?: string;
    _id?: string;
  }) => {
    setRestoringRow(f.row);
    try {
      await resolveAndRestoreCluster(f);
      setRestoredRows((prev) => ({ ...prev, [f.row]: true }));
      toast.success(`Cluster "${f.name || f.code}" restored!`);
      onSuccess?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to restore cluster.");
    } finally {
      setRestoringRow(null);
    }
  };

  const handleRestoreAllTrashed = async () => {
    if (trashedFailedRows.length === 0) return;
    setIsRestoringAll(true);
    try {
      let restoredCount = 0;
      const newlyRestored: Record<number, boolean> = {};

      for (const f of trashedFailedRows) {
        try {
          const ok = await resolveAndRestoreCluster(f);
          if (ok) {
            newlyRestored[f.row] = true;
            restoredCount++;
          }
        } catch {
          // Continue restoring remaining clusters
        }
      }

      if (restoredCount > 0) {
        setRestoredRows((prev) => ({ ...prev, ...newlyRestored }));
        toast.success(`Restored ${restoredCount} cluster(s) from trash.`);
        onSuccess?.();
      } else {
        toast.error("Could not restore the trashed clusters.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to restore clusters.");
    } finally {
      setIsRestoringAll(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) resetState();
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="text-xs font-semibold gap-1.5 h-9 bg-white cursor-pointer whitespace-nowrap"
        >
          <Upload className="w-3.5 h-3.5 text-slate-600" />
          <span>Bulk Import Clusters</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Clusters</DialogTitle>
          <DialogDescription>
            Upload an Excel (.xlsx, .xls) or CSV (.csv) file with{" "}
            <span className="font-semibold text-slate-700">Name</span>,{" "}
            <span className="font-semibold text-slate-700">Code</span>, and{" "}
            <span className="font-semibold text-slate-700">Zone</span> (required),
            plus optional{" "}
            <span className="font-semibold text-slate-700">
              Description, Status
            </span>
            .
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          {/* Template Download Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-600">
              <p className="font-semibold text-slate-800">Download Sample Template</p>
              <p className="text-[11px] text-slate-500">
                Headers: Name, Code, Zone, Description, Status
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDownloadTemplate("xlsx")}
                className="gap-1.5 h-8 text-xs cursor-pointer bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                Template (.xlsx)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleDownloadTemplate("csv")}
                className="gap-1.5 h-8 text-xs cursor-pointer bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                Template (.csv)
              </Button>
            </div>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const droppedFile = e.dataTransfer.files?.[0] || null;
              handleFileSelect(droppedFile);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
              isDragging
                ? "border-blue-500 bg-blue-50/60"
                : "border-slate-300 hover:border-slate-400 bg-white"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files?.[0] || null)}
            />
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <FileSpreadsheet className="h-8 w-8 text-emerald-600 shrink-0" />
                <div className="text-left">
                  <p className="text-sm font-medium text-slate-900">{file.name}</p>
                  <p className="text-xs text-slate-500">
                    {(file.size / 1024).toFixed(1)} KB
                    {previewRows.length > 0 && ` • ${previewRows.length} row(s) detected`}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    resetState();
                  }}
                  className="h-7 w-7 p-0 text-slate-400 hover:text-red-600"
                  aria-label="Remove selected file"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Upload className="h-8 w-8 text-slate-400 mx-auto" />
                <p className="text-sm font-medium text-slate-700">
                  Click to browse or drag &amp; drop file here
                </p>
                <p className="text-xs text-slate-500">
                  Supports .xlsx, .xls, .csv (max 5 MB)
                </p>
              </div>
            )}
          </div>

          {uploadError && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {/* Optional Preview Table */}
          {previewRows.length > 0 && !result && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Preview ({Math.min(previewRows.length, 5)} of {previewRows.length} rows)
              </p>
              <div className="border rounded-md overflow-x-auto max-h-44">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0">
                    <tr>
                      {TEMPLATE_HEADERS.map((h) => (
                        <th key={h} className="px-2.5 py-1.5 font-semibold whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {previewRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className="bg-white">
                        {TEMPLATE_HEADERS.map((h) => (
                          <td
                            key={h}
                            className="px-2.5 py-1.5 text-slate-700 whitespace-nowrap"
                          >
                            {String(row[h] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Upload Summary Banner & Failed Rows Table */}
          {result && summary && (
            <div className="space-y-3">
              <div
                className={`p-3 rounded-lg border flex items-start gap-2.5 text-xs ${
                  summary.failedCount === 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : summary.createdCount > 0
                      ? "bg-amber-50 border-amber-200 text-amber-800"
                      : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                {summary.failedCount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-semibold">
                    {result.message ||
                      `Processed ${summary.totalRows} row(s): ${summary.createdCount} succeeded, ${summary.failedCount} failed.`}
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Total: {summary.totalRows} • Created: {summary.createdCount} • Failed:{" "}
                    {summary.failedCount}
                  </p>
                </div>
              </div>

              {failedRows.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-red-700">
                      Failed Rows ({failedRows.length}) — fix these in your file and re-upload
                    </p>
                    {trashedFailedRows.length > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleRestoreAllTrashed}
                        disabled={isRestoringAll || restoringRow !== null}
                        className="h-7 px-2.5 text-xs gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                      >
                        {isRestoringAll ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3 w-3" />
                        )}
                        Restore All Trashed ({trashedFailedRows.length})
                      </Button>
                    )}
                  </div>
                  <div className="border border-red-200 rounded-md overflow-x-auto max-h-52">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-red-50 text-red-800 sticky top-0">
                        <tr>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Row #</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Name</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Code</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Zone</th>
                          <th className="px-2.5 py-1.5 font-semibold">Reason</th>
                          {trashedFailedRows.length > 0 || Object.keys(restoredRows).length > 0 ? (
                            <th className="px-2.5 py-1.5 font-semibold text-right whitespace-nowrap">Action</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 bg-white">
                        {failedRows.map((f, idx) => {
                          const isTrashed = isTrashedReason(f.reason);
                          const isRestored = Boolean(restoredRows[f.row]);
                          const showActionCol =
                            trashedFailedRows.length > 0 || Object.keys(restoredRows).length > 0;
                          return (
                            <tr key={idx}>
                              <td className="px-2.5 py-1.5 font-mono text-slate-700">{f.row}</td>
                              <td className="px-2.5 py-1.5 text-slate-800">{f.name || "—"}</td>
                              <td className="px-2.5 py-1.5 font-mono text-slate-800">{f.code || "—"}</td>
                              <td className="px-2.5 py-1.5 text-slate-800">{f.zone || "—"}</td>
                              <td className="px-2.5 py-1.5 text-red-700">{f.reason}</td>
                              {showActionCol && (
                                <td className="px-2.5 py-1.5 text-right whitespace-nowrap">
                                  {isRestored ? (
                                    <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      Restored
                                    </span>
                                  ) : isTrashed ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleRestoreRow(f)}
                                      disabled={isRestoringAll || restoringRow === f.row}
                                      className="h-6 px-2 text-[11px] gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                    >
                                      {restoringRow === f.row ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <RotateCcw className="h-3 w-3" />
                                      )}
                                      Restore
                                    </Button>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isUploading}
          >
            Close
          </Button>
          <Button
            type="button"
            onClick={handleUpload}
            disabled={!file || isUploading}
            className="bg-[#0F2557] hover:bg-[#0F2557]/90 text-white gap-2 cursor-pointer"
          >
            {isUploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                Upload &amp; Import
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
