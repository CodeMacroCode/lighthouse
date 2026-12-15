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
import { Badge } from "@/components/ui/badge";
import {
  Upload,
  Download,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  centreService,
  BulkImportCentresResponse,
} from "@/services/api/centreService";

interface BulkImportCentresModalProps {
  onSuccess?: () => void;
}

const TEMPLATE_HEADERS = [
  "Name",
  "Code",
  "Zone",
  "State",
  "City",
  "Address",
  "Pincode",
  "Cluster",
  "Contact Phone",
  "Contact Email",
  "Status",
];

const TEMPLATE_SAMPLE_ROWS = [
  {
    Name: "Andheri Pre-K Centre",
    Code: "AND-01",
    Zone: "West",
    State: "Maharashtra",
    City: "Mumbai",
    Address: "Link Road, Andheri West",
    Pincode: "400053",
    Cluster: "Mumbai Cluster",
    "Contact Phone": "9876543210",
    "Contact Email": "andheri@example.com",
    Status: "Active",
  },
  {
    Name: "Indiranagar Pre-K Centre",
    Code: "IND-01",
    Zone: "South",
    State: "Karnataka",
    City: "Bengaluru",
    Address: "100 Feet Road, Indiranagar",
    Pincode: "560038",
    Cluster: "Bengaluru Cluster",
    "Contact Phone": "9876543211",
    "Contact Email": "indiranagar@example.com",
    Status: "Active",
  },
];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function BulkImportCentresModal({ onSuccess }: BulkImportCentresModalProps) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, any>[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<BulkImportCentresResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = () => {
    setFile(null);
    setPreviewRows([]);
    setResult(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadTemplate = (format: "xlsx" | "csv") => {
    const ws = XLSX.utils.json_to_sheet(TEMPLATE_SAMPLE_ROWS, {
      header: TEMPLATE_HEADERS,
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Centres_Template");
    if (format === "csv") {
      XLSX.writeFile(wb, "Centres_Bulk_Import_Template.csv", { bookType: "csv" });
    } else {
      XLSX.writeFile(wb, "Centres_Bulk_Import_Template.xlsx");
    }
  };

  const handleExportFailedRowsCSV = () => {
    const failed = result?.failed || [];
    if (failed.length === 0) return;
    const rows = failed.map((f) => ({
      "Row #": f.row,
      Name: f.name || "",
      Code: f.code || "",
      Zone: f.zone || "",
      State: f.state || "",
      Reason: f.reason || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows, {
      header: ["Row #", "Name", "Code", "Zone", "State", "Reason"],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Failed_Centres");
    XLSX.writeFile(wb, "Failed_Centres_Import.csv", { bookType: "csv" });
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

    try {
      const res = await centreService.bulkImportCentres(file);
      setResult(res);
      const createdCount = res?.summary?.createdCount ?? 0;
      const failedCount = res?.summary?.failedCount ?? 0;

      if (createdCount > 0) {
        toast.success(
          res.message ||
            `Bulk centre import completed: ${createdCount} created${failedCount ? `, ${failedCount} failed` : ""}.`
        );
        onSuccess?.();
      } else if (failedCount > 0) {
        toast.warning("All rows failed validation. Check the details below.");
      }
    } catch (err: any) {
      const errData: BulkImportCentresResponse | undefined = err?.response?.data;
      if (errData && (errData.summary || Array.isArray(errData.failed))) {
        setResult(errData);
        if ((errData.summary?.createdCount ?? 0) > 0) {
          onSuccess?.();
        } else {
          toast.warning("All rows failed validation. Check the details below.");
        }
      } else {
        const msg =
          errData?.message ||
          err?.message ||
          "Failed to import centres. Please check the file and try again.";
        setUploadError(msg);
        toast.error(msg);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const summary = result?.summary;
  const createdRows = result?.created || [];
  const failedRows = result?.failed || [];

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
          <span>Bulk Import Centres</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-[780px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Bulk Import Centres / Schools</DialogTitle>
          <DialogDescription>
            Upload an Excel (.xlsx, .xls) or CSV (.csv) file. Required columns:{" "}
            <span className="font-semibold text-slate-700">
              Name, Code, Zone, State
            </span>
            . Optional:{" "}
            <span className="font-semibold text-slate-700">
              City, Address, Pincode, Cluster, Contact Phone, Contact Email, Status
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
                Includes all 11 headers &amp; example rows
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

          {/* Upload Summary, Created Badges & Failed Rows Table */}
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
                      `Processed ${summary.totalRows} row(s): ${summary.createdCount} created, ${summary.failedCount} failed.`}
                  </p>
                  <p className="mt-0.5 opacity-90">
                    Total: {summary.totalRows} • Created: {summary.createdCount} • Failed:{" "}
                    {summary.failedCount}
                  </p>
                </div>
              </div>

              {createdRows.length > 0 && (
                <div className="space-y-1.5 p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200/80">
                  <p className="text-xs font-semibold text-emerald-800">
                    Created Centres ({createdRows.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {createdRows.map((c, idx) => (
                      <Badge
                        key={c.id || idx}
                        variant="secondary"
                        className="bg-white text-emerald-800 border border-emerald-200 text-[11px] font-medium"
                      >
                        {c.name} ({c.code})
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {failedRows.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-red-700">
                      Failed Rows ({failedRows.length}) — fix these and re-upload
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleExportFailedRowsCSV}
                      className="h-7 px-2.5 text-xs gap-1.5 border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      Export Failed Rows (CSV)
                    </Button>
                  </div>
                  <div className="border border-red-200 rounded-md overflow-x-auto max-h-52">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-red-50 text-red-800 sticky top-0">
                        <tr>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Row #</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Name</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Code</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">Zone</th>
                          <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap">State</th>
                          <th className="px-2.5 py-1.5 font-semibold">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 bg-white">
                        {failedRows.map((f, idx) => (
                          <tr key={idx}>
                            <td className="px-2.5 py-1.5 font-mono text-slate-700">{f.row}</td>
                            <td className="px-2.5 py-1.5 text-slate-800">{f.name || "—"}</td>
                            <td className="px-2.5 py-1.5 font-mono text-slate-800">{f.code || "—"}</td>
                            <td className="px-2.5 py-1.5 text-slate-800">{f.zone || "—"}</td>
                            <td className="px-2.5 py-1.5 text-slate-800">{f.state || "—"}</td>
                            <td className="px-2.5 py-1.5 text-red-700">{f.reason}</td>
                          </tr>
                        ))}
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
