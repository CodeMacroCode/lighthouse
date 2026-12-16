"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  Edit,
  Trash2,
  Shield,
  Loader2,
  X,
  Eye,
  EyeOff,
  Power,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CustomTable, CellContent } from "@/components/ui/CustomTable";
import { ColumnDef } from "@tanstack/react-table";
import { useAuthStore } from "@/store/authStore";
import { PREK_ROLES, normalizePrekRole } from "@/constants/roles";
import { userService, PreKUser } from "@/services/api/userService";
import { zoneService, ZoneItem } from "@/services/api/zoneService";
import { clusterService, ClusterItem } from "@/services/api/clusterService";
import { centreService, CentreItem } from "@/services/api/centreService";
import { useExport } from "@/hooks/useExport";
import { useDebounce } from "@/hooks/useDebounce";

interface PermissionCatalogItem {
  key: string;
  label?: string;
  description?: string;
}

export default function FeedbackTeamTab() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.decodedToken);
  const { exportToPDF, exportToExcel } = useExport();

  const normalizedRole = normalizePrekRole(user?.role);
  const isCentral =
    normalizedRole === PREK_ROLES.CENTRAL ||
    user?.role === "superAdmin" ||
    user?.role === "central" ||
    user?.role === "Central";

  // Filters
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebounce(searchInput, 350);
  const [filterZone, setFilterZone] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Dropdown data
  const [zones, setZones] = useState<ZoneItem[]>([]);
  const [clusters, setClusters] = useState<ClusterItem[]>([]);
  const [centres, setCentres] = useState<CentreItem[]>([]);
  const [loadingZones, setLoadingZones] = useState(false);
  const [loadingClusters, setLoadingClusters] = useState(false);
  const [loadingCentres, setLoadingCentres] = useState(false);

  const fetchZones = useCallback(async () => {
    setLoadingZones(true);
    try {
      const res = await zoneService.getZones({ isActive: true });
      if (Array.isArray(res?.data)) setZones(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingZones(false);
    }
  }, []);

  const fetchClusters = useCallback(async (zone?: string) => {
    setLoadingClusters(true);
    try {
      const res = await clusterService.getClusters({
        isActive: true,
        ...(zone && zone !== "all" ? { zone } : {}),
      });
      if (Array.isArray(res?.data)) setClusters(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingClusters(false);
    }
  }, []);

  const fetchCentres = useCallback(async (zone?: string, cluster?: string) => {
    setLoadingCentres(true);
    try {
      const res = await centreService.getCentres({
        isActive: true,
        ...(zone && zone !== "all" ? { zone } : {}),
        ...(cluster ? { cluster } : {}),
      });
      if (Array.isArray(res?.data)) setCentres(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingCentres(false);
    }
  }, []);

  // List Feedback Team users
  const {
    data: usersList = [],
    isLoading,
    refetch,
  } = useQuery<PreKUser[]>({
    queryKey: ["feedbackTeamUsers", debouncedSearch, filterZone, filterStatus],
    queryFn: async () => {
      const res = await userService.getUsers({
        role: PREK_ROLES.FEEDBACK_TEAM,
        search: debouncedSearch || undefined,
        zone: filterZone !== "all" ? filterZone : undefined,
        status: filterStatus !== "all" ? filterStatus : undefined,
      });
      const list = res?.data || (res as any)?.users || (Array.isArray(res) ? res : []);
      return Array.isArray(list) ? list : [];
    },
  });

  // Create / Edit Modal State
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PreKUser | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [formState, setFormState] = useState({
    name: "",
    username: "",
    email: "",
    phone: "",
    password: "",
    role: PREK_ROLES.FEEDBACK_TEAM as string,
    zone: "",
    cluster: "",
    centres: [] as string[],
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Permissions Modal State
  const [permTarget, setPermTarget] = useState<PreKUser | null>(null);
  const [permCatalog, setPermCatalog] = useState<PermissionCatalogItem[]>([]);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [loadingPerms, setLoadingPerms] = useState(false);

  const openCreateModal = () => {
    setEditingUser(null);
    setShowPassword(false);
    setFormState({
      name: "",
      username: "",
      email: "",
      phone: "",
      password: "",
      role: PREK_ROLES.FEEDBACK_TEAM,
      zone: "",
      cluster: "",
      centres: [],
    });
    setFormErrors({});
    fetchZones();
    fetchClusters();
    fetchCentres();
    setIsFormOpen(true);
  };

  const openEditModal = (u: PreKUser) => {
    setEditingUser(u);
    setShowPassword(false);
    const uZone =
      Array.isArray(u.zones) && u.zones.length > 0 ? u.zones[0] : u.zone || "";
    const uCluster =
      Array.isArray(u.clusters) && u.clusters.length > 0
        ? u.clusters[0]
        : u.cluster || "";
    const uCentres = Array.isArray(u.centres) ? u.centres : [];
    setFormState({
      name: u.name || "",
      username: u.username || "",
      email: u.email || "",
      phone: u.phone || (u as any).mobileNo || "",
      password: "",
      role: u.role || PREK_ROLES.FEEDBACK_TEAM,
      zone: uZone,
      cluster: uCluster,
      centres: uCentres,
    });
    setFormErrors({});
    fetchZones();
    fetchClusters(uZone || undefined);
    fetchCentres(uZone || undefined, uCluster || undefined);
    setIsFormOpen(true);
  };

  const openPermissionsModal = async (u: PreKUser) => {
    setPermTarget(u);
    setLoadingPerms(true);
    try {
      const [catRes, userRes] = await Promise.all([
        userService.getPermissionsCatalog().catch(() => null),
        userService.getUserPermissions(u._id),
      ]);
      const rawCat =
        catRes?.data || catRes?.permissions || (Array.isArray(catRes) ? catRes : []);
      const normalizedCat: PermissionCatalogItem[] = Array.isArray(rawCat)
        ? rawCat.map((item: any) =>
            typeof item === "string"
              ? { key: item, label: item }
              : {
                  key: item.key || item.name || item.permission,
                  label: item.label || item.key || item.name,
                  description: item.description,
                }
          )
        : [];
      if (!normalizedCat.some((p) => p.key === "incidents.update")) {
        normalizedCat.unshift({
          key: "incidents.update",
          label: "Edit incidents & change status",
          description:
            "Allows this Feedback Team user to edit incident details and update incident status.",
        });
      }
      setPermCatalog(normalizedCat);

      const currentPerms =
        userRes?.data?.permissions ||
        userRes?.permissions ||
        u.permissions ||
        [];
      setSelectedPerms(Array.isArray(currentPerms) ? currentPerms : []);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Failed to load user permissions"
      );
      setPermCatalog([
        {
          key: "incidents.update",
          label: "Edit incidents & change status",
          description:
            "Allows this Feedback Team user to edit incident details and update incident status.",
        },
      ]);
      setSelectedPerms(Array.isArray(u.permissions) ? u.permissions : []);
    } finally {
      setLoadingPerms(false);
    }
  };

  // Mutations
  const saveUserMutation = useMutation({
    mutationFn: async () => {
      if (editingUser) {
        const payload: any = {
          name: formState.name.trim(),
          username: formState.username.trim(),
          email: formState.email.trim(),
          phone: formState.phone.trim(),
          role: formState.role,
          zone: formState.zone,
          centres: formState.centres,
          ...(formState.cluster ? { cluster: formState.cluster } : { cluster: "" }),
        };
        if (formState.password.trim()) {
          payload.password = formState.password.trim();
        }
        return await userService.updateUser(editingUser._id, payload);
      }
      return await userService.createUser({
        name: formState.name.trim(),
        username: formState.username.trim(),
        email: formState.email.trim(),
        phone: formState.phone.trim(),
        password: formState.password,
        role: formState.role,
        zone: formState.zone,
        centres: formState.centres,
        ...(formState.cluster ? { cluster: formState.cluster } : {}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feedbackTeamUsers"] });
      setIsFormOpen(false);
      toast.success(
        editingUser
          ? "Feedback Team user updated successfully"
          : "Feedback Team user created successfully"
      );
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save Feedback Team user"
      );
    },
  });

  const savePermissionsMutation = useMutation({
    mutationFn: async ({
      userId,
      permissions,
    }: {
      userId: string;
      permissions: string[];
    }) => {
      return await userService.updateUserPermissions(userId, permissions);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feedbackTeamUsers"] });
      setPermTarget(null);
      toast.success("Permissions updated successfully");
    },
    onError: (err: any) => {
      toast.error(
        err?.response?.data?.message || "Failed to update permissions"
      );
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (u: PreKUser) => {
      const nextActive = !(u.isActive !== false && u.status !== "inactive");
      return await userService.updateUserStatus(u._id, nextActive);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feedbackTeamUsers"] });
      toast.success("User status updated");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Failed to update status");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await userService.deleteUser(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["feedbackTeamUsers"] });
      toast.success("Feedback Team user deleted");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || "Failed to delete user");
    },
  });

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!formState.name.trim()) errs.name = "Name is required";
    if (!formState.username.trim()) errs.username = "Username is required";
    if (!formState.email.trim()) errs.email = "Email is required";
    if (!formState.phone.trim()) errs.phone = "Mobile No is required";
    if (!editingUser && !formState.password.trim()) {
      errs.password = "Password is required";
    }
    if (!formState.zone) errs.zone = "Zone is required";
    if (!formState.centres || formState.centres.length === 0) {
      errs.centres = "Select at least 1 centre";
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }
    setFormErrors({});
    saveUserMutation.mutate();
  };

  // Options
  const zoneItems = useMemo(
    () =>
      zones.map((z) => ({
        value: z.name,
        label: `${z.name} ${z.code ? `(${z.code})` : ""}`.trim(),
      })),
    [zones]
  );

  const clusterItems = useMemo(() => {
    const filtered = formState.zone
      ? clusters.filter(
          (c) => c.zone?.toLowerCase() === formState.zone.toLowerCase()
        )
      : clusters;
    return filtered.map((c) => ({
      value: c.name,
      label: `${c.name} ${c.code ? `(${c.code})` : ""}`.trim(),
    }));
  }, [clusters, formState.zone]);

  const centreItems = useMemo(() => {
    let filtered = centres;
    if (formState.zone) {
      filtered = filtered.filter(
        (c) => c.zone?.toLowerCase() === formState.zone.toLowerCase()
      );
    }
    if (formState.cluster) {
      filtered = filtered.filter(
        (c) => c.cluster?.toLowerCase() === formState.cluster.toLowerCase()
      );
    }
    const list = filtered.map((c) => ({
      value: c.name,
      label: `${c.name} ${c.code ? `(${c.code})` : ""}`.trim(),
    }));
    // Preserve already-selected centres if not in filtered list
    formState.centres.forEach((cn) => {
      if (cn && !list.some((i) => i.value.toLowerCase() === cn.toLowerCase())) {
        list.unshift({ value: cn, label: cn });
      }
    });
    return list;
  }, [centres, formState.zone, formState.cluster, formState.centres]);

  const columns: ColumnDef<PreKUser, CellContent>[] = useMemo(
    () => [
      {
        header: "Name",
        accessorFn: (row) => ({
          type: "text",
          value: row.name || row.username || "—",
          render: () => row.name || row.username || "—",
        }),
        meta: { flex: 1.1, minWidth: 160 },
      },
      {
        header: "Zone",
        accessorFn: (row) => ({
          type: "text",
          value: row.zone || "—",
          render: () => row.zone || "—",
        }),
        meta: { flex: 0.9, minWidth: 110 },
      },
      {
        header: "Cluster",
        accessorFn: (row) => ({
          type: "text",
          value: row.cluster || "—",
          render: () => row.cluster || "—",
        }),
        meta: { flex: 0.9, minWidth: 120 },
      },
      {
        header: "Centres",
        accessorFn: (row) => {
          const list = Array.isArray(row.centres) ? row.centres : [];
          return {
            type: "custom",
            render: () => (
              <div className="flex flex-wrap gap-1">
                {list.length > 0 ? (
                  list.map((c) => (
                    <Badge
                      key={c}
                      variant="secondary"
                      className="text-[11px] bg-slate-100 text-slate-800 border border-slate-200"
                    >
                      {c}
                    </Badge>
                  ))
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </div>
            ),
          };
        },
        meta: { flex: 1.4, minWidth: 200 },
      },
      {
        header: "Email",
        accessorFn: (row) => ({
          type: "text",
          value: row.email || "—",
          render: () => row.email || "—",
        }),
        meta: { flex: 1.1, minWidth: 170 },
      },
      ...(isCentral
        ? [
            {
              header: "Username",
              accessorFn: (row: PreKUser) => ({
                type: "text" as const,
                value: row.username || "—",
                render: () => row.username || "—",
              }),
              meta: { flex: 0.9, minWidth: 120 },
            },
            {
              header: "Password",
              accessorFn: (row: PreKUser) => ({
                type: "custom" as const,
                render: () => {
                  const PasswordCell = () => {
                    const [show, setShow] = useState(false);
                    const password = (row as any).password || "N/A";
                    return (
                      <div className="flex items-center justify-center gap-2">
                        <span className="font-mono text-xs">
                          {show ? password : "•".repeat(Math.min(password?.length || 8, 12))}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShow((s) => !s);
                          }}
                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          title={show ? "Hide password" : "Show password"}
                        >
                          {show ? (
                            <EyeOff className="h-3.5 w-3.5" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  };
                  return <PasswordCell />;
                },
              }),
              meta: { flex: 0.9, minWidth: 130 },
            },
          ]
        : []),
      {
        header: "Mobile No",
        accessorFn: (row) => ({
          type: "text",
          value: row.phone || (row as any).mobileNo || "—",
          render: () => row.phone || (row as any).mobileNo || "—",
        }),
        meta: { flex: 0.9, minWidth: 120 },
      },
      {
        header: "Status",
        accessorFn: (row) => {
          const active = row.isActive !== false && row.status !== "inactive";
          return {
            type: "custom",
            render: () => (
              <Badge
                variant="outline"
                className={
                  active
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 text-xs"
                    : "bg-rose-50 text-rose-700 border-rose-200 text-xs"
                }
              >
                {active ? "Active" : "Inactive"}
              </Badge>
            ),
          };
        },
        meta: { flex: 0.7, minWidth: 95 },
      },
      ...(isCentral
        ? [
            {
              header: "Actions",
              accessorFn: (row: PreKUser) => ({
                type: "custom" as const,
                render: () => (
                  <div className="flex items-center justify-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openPermissionsModal(row)}
                      className="h-8 w-8 p-0 text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                      title="Manage Permissions"
                    >
                      <Shield className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => openEditModal(row)}
                      className="h-8 w-8 p-0 text-blue-600 hover:bg-blue-50 cursor-pointer"
                      title="Edit User"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleStatusMutation.mutate(row)}
                      className="h-8 w-8 p-0 text-amber-600 hover:bg-amber-50 cursor-pointer"
                      title="Toggle Active/Inactive"
                    >
                      <Power className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete Feedback Team user "${row.name || row.username}"?`
                          )
                        ) {
                          deleteMutation.mutate(row._id);
                        }
                      }}
                      className="h-8 w-8 p-0 text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Delete User"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ),
              }),
              meta: { flex: 1.1, minWidth: 160 },
            },
          ]
        : []),
    ],
    [isCentral]
  );

  const exportColumns = [
    { key: "name", header: "Name" },
    { key: "role", header: "Role" },
    { key: "zone", header: "Zone" },
    { key: "cluster", header: "Cluster" },
    {
      key: "centres",
      header: "Centres",
      formatter: (val: unknown) => (Array.isArray(val) ? val.join(", ") : ""),
    },
    ...(isCentral ? [{ key: "username", header: "Username" }] : []),
    { key: "email", header: "Email" },
    { key: "phone", header: "Mobile No" },
    {
      key: "isActive",
      header: "Status",
      formatter: (val: unknown) => (val === false ? "Inactive" : "Active"),
    },
  ];

  const hasActiveFilters =
    Boolean(searchInput) || filterZone !== "all" || filterStatus !== "all";

  return (
    <main className="p-4 sm:p-6 flex flex-col space-y-4 animate-in fade-in duration-300">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <Input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search Feedback Team..."
            className="w-full sm:w-[200px] lg:w-[220px] h-9 bg-white text-xs"
          />

          <Select
            value={filterZone}
            onValueChange={setFilterZone}
            onOpenChange={(open) => {
              if (open) fetchZones();
            }}
          >
            <SelectTrigger className="w-full sm:w-[140px] bg-white h-9 text-xs">
              <SelectValue placeholder="All Zones" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Zones</SelectItem>
              {loadingZones ? (
                <div className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
                </div>
              ) : (
                zones.map((z) => (
                  <SelectItem key={z._id || z.name} value={z.name}>
                    {z.name}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>

          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-full sm:w-[140px] bg-white h-9 text-xs">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="locked">Locked</SelectItem>
            </SelectContent>
          </Select>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchInput("");
                setFilterZone("all");
                setFilterStatus("all");
              }}
              className="h-9 px-2.5 text-xs text-slate-600 cursor-pointer"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Clear Filters
            </Button>
          )}
        </div>

        <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              exportToPDF(usersList, exportColumns, {
                title: "Feedback Team Report",
                filename: "feedback_team_report",
              })
            }
            className="gap-2 h-9 whitespace-nowrap cursor-pointer"
          >
            Export PDF
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              exportToExcel(usersList, exportColumns, {
                filename: "Feedback_Team_Report",
              })
            }
            className="gap-2 h-9 whitespace-nowrap cursor-pointer"
          >
            Export Excel
          </Button>
          {isCentral && (
            <Button
              type="button"
              onClick={openCreateModal}
              className="text-white gap-2 h-9 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Feedback Team
            </Button>
          )}
        </div>
      </div>

      {/* Table */}
      <section className="flex-1 min-h-0">
        <CustomTable
          data={usersList}
          columns={columns}
          pageSizeArray={[20, 50, "All"]}
          maxHeight="calc(100vh - 260px)"
          minHeight={200}
          showSerialNumber={true}
          noDataMessage="No Feedback Team users found"
          isLoading={isLoading}
        />
      </section>

      {/* Create / Edit Modal */}
      {isCentral && (
        <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
          <DialogContent className="sm:max-w-[580px] max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>
                  {editingUser
                    ? "Edit Feedback Team User"
                    : "Add Feedback Team User"}
                </DialogTitle>
              </DialogHeader>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="grid gap-1.5 md:col-span-2">
                  <Label className="text-xs font-semibold">
                    Full Name <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    value={formState.name}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="e.g. Riya Sharma"
                  />
                  {formErrors.name && (
                    <p className="text-xs text-red-500">{formErrors.name}</p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Role <span className="text-red-500">*</span>
                  </Label>
                  <Select
                    value={formState.role}
                    onValueChange={(val) =>
                      setFormState((p) => ({ ...p, role: val }))
                    }
                    disabled
                  >
                    <SelectTrigger className="h-9 bg-slate-50 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={PREK_ROLES.FEEDBACK_TEAM}>
                        Feedback Team
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Zone <span className="text-red-500">*</span>
                  </Label>
                  <Combobox
                    items={zoneItems}
                    value={formState.zone}
                    onValueChange={(val) => {
                      const nextZone = val || "";
                      setFormState((p) => ({
                        ...p,
                        zone: nextZone,
                        cluster: "",
                        centres: [],
                      }));
                      fetchClusters(nextZone || undefined);
                      fetchCentres(nextZone || undefined);
                    }}
                    onOpenChange={(open) => {
                      if (open) fetchZones();
                    }}
                    placeholder={loadingZones ? "Loading..." : "Select Zone"}
                    searchPlaceholder="Search zone..."
                    width="w-full"
                    className="h-9 text-xs bg-white"
                  />
                  {formErrors.zone && (
                    <p className="text-xs text-red-500">{formErrors.zone}</p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Cluster (Optional)
                  </Label>
                  <Combobox
                    items={clusterItems}
                    value={formState.cluster}
                    onValueChange={(val) => {
                      const nextCluster = val || "";
                      setFormState((p) => ({
                        ...p,
                        cluster: nextCluster,
                      }));
                      fetchCentres(
                        formState.zone || undefined,
                        nextCluster || undefined
                      );
                    }}
                    onOpenChange={(open) => {
                      if (open) fetchClusters(formState.zone || undefined);
                    }}
                    placeholder={
                      loadingClusters ? "Loading..." : "Select Cluster (optional)"
                    }
                    searchPlaceholder="Search cluster..."
                    allowDeselect={true}
                    clearable={true}
                    width="w-full"
                    className="h-9 text-xs bg-white"
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Mobile No <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="tel"
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="10-digit mobile number"
                  />
                  {formErrors.phone && (
                    <p className="text-xs text-red-500">{formErrors.phone}</p>
                  )}
                </div>

                <div className="grid gap-1.5 md:col-span-2">
                  <Label className="text-xs font-semibold">
                    Centres (Multiple allowed){" "}
                    <span className="text-red-500">*</span>
                  </Label>
                  <Combobox
                    multiple
                    items={centreItems}
                    selectedValues={formState.centres}
                    onSelectedValuesChange={(vals) => {
                      setFormState((p) => ({ ...p, centres: vals }));
                      if (vals.length > 0 && formErrors.centres) {
                        setFormErrors((prev) => {
                          const next = { ...prev };
                          delete next.centres;
                          return next;
                        });
                      }
                    }}
                    onOpenChange={(open) => {
                      if (open) {
                        fetchCentres(
                          formState.zone || undefined,
                          formState.cluster || undefined
                        );
                      }
                    }}
                    placeholder={
                      loadingCentres
                        ? "Loading centres..."
                        : "Select Centres (at least 1)"
                    }
                    searchPlaceholder="Search centre..."
                    emptyMessage={
                      loadingCentres ? "Loading centres..." : "No centres found."
                    }
                    width="w-full"
                    className="min-h-9 h-auto text-xs bg-white"
                  />
                  {formErrors.centres && (
                    <p className="text-xs text-red-500">{formErrors.centres}</p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Email <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    type="email"
                    value={formState.email}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, email: e.target.value }))
                    }
                    placeholder="feedback@example.com"
                  />
                  {formErrors.email && (
                    <p className="text-xs text-red-500">{formErrors.email}</p>
                  )}
                </div>

                <div className="grid gap-1.5">
                  <Label className="text-xs font-semibold">
                    Username <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    value={formState.username}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, username: e.target.value }))
                    }
                    placeholder="e.g. feedback_riya"
                  />
                  {formErrors.username && (
                    <p className="text-xs text-red-500">{formErrors.username}</p>
                  )}
                </div>

                <div className="grid gap-1.5 md:col-span-2">
                  <Label className="text-xs font-semibold">
                    Password{" "}
                    {!editingUser && <span className="text-red-500">*</span>}
                  </Label>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={formState.password}
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, password: e.target.value }))
                      }
                      placeholder={
                        editingUser
                          ? "Leave blank to keep existing password"
                          : "Enter password"
                      }
                      className="pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {formErrors.password && (
                    <p className="text-xs text-red-500">{formErrors.password}</p>
                  )}
                </div>
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsFormOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saveUserMutation.isPending}
                  className="text-white cursor-pointer"
                >
                  {saveUserMutation.isPending
                    ? "Saving..."
                    : editingUser
                      ? "Update User"
                      : "Create User"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Permissions Modal (Central Admin only) */}
      {isCentral && (
        <Dialog
          open={Boolean(permTarget)}
          onOpenChange={(open) => {
            if (!open) setPermTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-[460px]">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-indigo-600" />
                Manage Permissions
              </DialogTitle>
              <DialogDescription>
                Configure permissions for{" "}
                <span className="font-semibold text-slate-800">
                  {permTarget?.name || permTarget?.username}
                </span>{" "}
                (Feedback Team).
              </DialogDescription>
            </DialogHeader>

            <div className="py-2 space-y-2.5">
              {loadingPerms ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading permissions...
                </div>
              ) : (
                permCatalog.map((perm) => {
                  const checked = selectedPerms.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPerms((prev) =>
                              prev.includes(perm.key)
                                ? prev
                                : [...prev, perm.key]
                            );
                          } else {
                            setSelectedPerms((prev) =>
                              prev.filter((k) => k !== perm.key)
                            );
                          }
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                      />
                      <div className="text-xs">
                        <p className="font-semibold text-slate-900">
                          {perm.label || perm.key}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {perm.key}
                        </p>
                        {perm.description && (
                          <p className="text-slate-600 mt-0.5">
                            {perm.description}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPermTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={loadingPerms || savePermissionsMutation.isPending}
                onClick={() => {
                  if (!permTarget) return;
                  savePermissionsMutation.mutate({
                    userId: permTarget._id,
                    permissions: selectedPerms,
                  });
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                {savePermissionsMutation.isPending
                  ? "Saving..."
                  : "Save Permissions"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </main>
  );
}
