"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminErrorBanner } from "@/components/admin/admin-error";
import { useDictionary, useLocale } from "@/components/i18n-provider";
import { apiData, apiPaginated } from "@/lib/client-api";
import { Combobox } from "@/components/combobox";
import { intlTag } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { AdminPagination } from "./admin-pagination";
import { ExportButton } from "./export-button";

interface AdminUser {
  id: string; email: string; fullName: string; role: "USER" | "ADMIN" | "EDITOR" | "MODERATOR";
  isActive: boolean; lastLoginAt: string | null; createdAt: string; childrenCount: number; bookmarkCount: number;
}

const PAGE_SIZE = 20;

export function UsersTab() {
  const dict = useDictionary();
  const locale = intlTag(useLocale());
  const [items, setItems] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    setBusy(true);
    setLoadError(false);
    apiPaginated<AdminUser>(`/admin/users?limit=${PAGE_SIZE}&page=${page}`)
      .then((envelope) => {
        setItems(envelope.data);
        setTotal(envelope.meta?.total ?? envelope.data.length);
      })
      .catch(() => setLoadError(true))
      .finally(() => setBusy(false));
  }, [page]);

  useEffect(() => { load(); }, [load]);

  async function setRole(id: string, role: string) {
    await apiData(`/admin/users/${id}/role`, { method: "PATCH", body: { role } }).catch(() => undefined);
    load();
  }

  const roleOptions = [
    { value: "USER", label: "USER" },
    { value: "ADMIN", label: "ADMIN" },
    { value: "EDITOR", label: "EDITOR" },
    { value: "MODERATOR", label: "MODERATOR" },
  ];

  return (
    <div className="space-y-2">
      {loadError && <AdminErrorBanner onRetry={load} />}
      {/* Tab ini hanya untuk ADMIN, jadi tombolnya tidak perlu dicek peran
          lagi — menunya sendiri sudah disembunyikan untuk peran lain.
          Diletakkan sebaris dengan hitungan pengguna supaya tidak jadi tombol
          menggantung di atas tabel. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted">
          {busy ? dict.admin.loading : format(dict.admin.usersCount, { count: total })}
        </span>
        <ExportButton kind="users" />
      </div>
    <div className="overflow-x-auto surface md:overflow-visible">      <table className="w-full min-w-[720px] text-left text-xs">
        <thead className="bg-cream/50 text-[9px] font-extrabold uppercase tracking-[0.16em] text-muted">
          <tr>
            <th className="px-5 py-3">{dict.admin.usersName}</th>
            <th className="px-4 py-3">{dict.admin.usersEmail}</th>
            <th className="px-4 py-3">{dict.admin.usersChildren}</th>
            <th className="px-4 py-3">{dict.admin.usersBookmarks}</th>
            <th className="px-4 py-3">{dict.admin.usersLastLogin}</th>
            <th className="px-4 py-3">{dict.admin.usersRole}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-sand/70">
          {items.map((adminUser) => (
            <tr key={adminUser.id} className="transition hover:bg-cream/40">
              <td className="px-5 py-3 font-semibold text-ink">{adminUser.fullName}</td>
              <td className="px-4 py-3 text-muted">{adminUser.email}</td>
              <td className="px-4 py-3">{adminUser.childrenCount}</td>
              <td className="px-4 py-3">{adminUser.bookmarkCount}</td>
              <td className="px-4 py-3 text-muted">{adminUser.lastLoginAt ? new Date(adminUser.lastLoginAt).toLocaleDateString(locale) : "—"}</td>
              <td className="px-4 py-3">
                <Combobox
                  ariaLabel={format(dict.admin.roleAria, { name: adminUser.fullName })}
                  options={roleOptions}
                  value={adminUser.role}
                  onChange={(role) => setRole(adminUser.id, role)}
                  className="w-32"
                  panelClassName="min-w-[8rem]"
                  buttonClassName="inline-flex w-full items-center justify-between gap-2 rounded-xl border border-sand bg-white px-3 py-2 text-[11px] font-semibold outline-none transition focus:border-primary"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {!busy && items.length === 0 && <p className="px-5 py-8 text-center text-xs text-muted">{dict.admin.noUsers}</p>}
      <AdminPagination page={page} limit={PAGE_SIZE} total={total} onPageChange={setPage} disabled={busy} />
    </div>
    </div>
  );
}
