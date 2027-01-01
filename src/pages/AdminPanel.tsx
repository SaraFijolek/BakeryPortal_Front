
import { useEffect, useState, type ReactNode } from "react";
import { jwtDecode } from "jwt-decode";

interface AdminSessionListDto {
    sessionId: number;
    adminId: string;
    ipAddress: string;
    createdAt: string;
    loggedOutAt?: string;
    isActive: boolean;
    adminUsername?: string;
    adminEmail?: string;
}

interface AdModerationDto {
    moderationId: number;
    adId: number;
    userId: string;
    reporterUsername?: string;
    action: string;
    reason?: string;
    createdAt: string;
}

interface UserModerationListDto {
    moderationId: number;
    userId: string;
    adminId: string;
    action: string;
    reason?: string;
    durationHours?: number;
    createdAt: string;
    expiresAt?: string;
    isActive: boolean;
    userName?: string;
    adminName?: string;
}

interface ReportedContentReadDto {
    reportId: number;
    reporterUserId?: string;
    reporterEmail?: string;
    contentType: string;
    contentId: number;
    reason: string;
    description?: string;
    status: string;
    adminId?: string;
    adminNotes?: string;
    createdAt: string;
    resolvedAt?: string;
}

interface CategoryDto {
    categoryId: number;
    name: string;
}

interface SubcategoryDto {
    subcategoryId: number;
    categoryId: number;
    name: string;
}

interface PermissionDto {
    permissionId: number;
    resource: string;
    action: string;
    description?: string;
}

interface RoleDto {
    roleId: string;
    name: string;
    userCount: number;
    permissions: PermissionDto[];
}

type ViewId = "dashboard" | "sessions" | "auditlogs"
    | "admoderations" | "usermoderations" | "reportedcontents" | "categories" | "subcategories"
    | "roles" | "permissions";

interface NavItem {
    id: ViewId;
    label: string;
    icon: string;
    adminOnly?: boolean;
}

// ─── API helpers ─────────────────────────────────────────────────────────────

const API_BASE = "https://localhost:7183/api";

function getToken(): string | null {
    return localStorage.getItem("token");
}

function getUserRole(): string | null {
    const token = getToken();
    if (!token) return null;
    try {
        return jwtDecode<{ role: string }>(token).role ?? null;
    } catch {
        return null;
    }
}

function authHeaders(): Record<string, string> {
    return {
        "Content-Type": "application/json",
        Authorization: `Bearer ${getToken()}`,
    };
}

async function apiFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: authHeaders(),
        ...opts,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return text ? (JSON.parse(text) as T) : (null as T);
}

// ─── Shared UI components ────────────────────────────────────────────────────

interface BadgeProps {
    active: boolean;
}

function StatusBadge({ active }: BadgeProps) {
    return (
        <span className={`ap-badge ${active ? "ap-badge--active" : "ap-badge--inactive"}`}>
      {active ? "Aktywny" : "Nieaktywny"}
    </span>
    );
}

function roleBadgeVariant(name: string): "admin" | "moderator" | "superadmin" | "default" {
    const key = name.toLowerCase();
    if (key.includes("super")) return "superadmin";
    if (key.includes("admin")) return "admin";
    if (key.includes("moderator")) return "moderator";
    return "default";
}

function RoleBadge({ name }: { name: string }) {
    return <span className={`ap-role-badge ap-role-badge--${roleBadgeVariant(name)}`}>{name}</span>;
}

function PermissionBadge({ permission }: { permission: PermissionDto }) {
    return (
        <span className="ap-perm-badge">
            {permission.resource}.{permission.action}
        </span>
    );
}

function groupPermissionsByResource(permissions: PermissionDto[]): [string, PermissionDto[]][] {
    const groups = new Map<string, PermissionDto[]>();
    for (const p of permissions) {
        const list = groups.get(p.resource) ?? [];
        list.push(p);
        groups.set(p.resource, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
}

interface StatCardProps {
    label: string;
    value: number | string;
    sub?: string;
    color: "teal" | "blue" | "purple" | "coral";
}

function StatCard({ label, value, sub, color }: StatCardProps) {
    return (
        <div className="ap-stat">
            <div className="ap-stat__label">{label}</div>
            <div className={`ap-stat__value ap-stat__value--${color}`}>{value}</div>
            {sub && <div className="ap-stat__sub">{sub}</div>}
        </div>
    );
}

interface Column<T> {
    key: keyof T | string;
    label: string;
    render?: (value: unknown, row: T) => ReactNode;
}

interface TableProps<T> {
    cols: Column<T>[];
    rows: T[];
    keyFn: (row: T) => string | number;
    actions?: (row: T) => ReactNode;
}

function DataTable<T>({ cols, rows, keyFn, actions }: TableProps<T>) {
    if (!rows.length) return <div className="ap-empty">Brak danych</div>;

    return (
        <div className="ap-table-wrap">
            <table className="ap-table">
                <thead>
                <tr>
                    {cols.map((c) => (
                        <th key={String(c.key)}>{c.label}</th>
                    ))}
                    {actions && <th>Akcje</th>}
                </tr>
                </thead>
                <tbody>
                {rows.map((row) => (
                    <tr key={keyFn(row)}>
                        {cols.map((c) => {
                            const val = (row as Record<string, unknown>)[String(c.key)];
                            return (
                                <td key={String(c.key)}>
                                    {c.render ? c.render(val, row) : (val as ReactNode) ?? "—"}
                                </td>
                            );
                        })}
                        {actions && (
                            <td>
                                <div className="ap-table__actions">{actions(row)}</div>
                            </td>
                        )}
                    </tr>
                ))}
                </tbody>
            </table>
        </div>
    );
}

type BtnVariant = "default" | "primary" | "danger" | "ghost";
type BtnSize = "md" | "sm";

interface BtnProps {
    onClick?: () => void;
    variant?: BtnVariant;
    size?: BtnSize;
    disabled?: boolean;
    children: ReactNode;
    type?: "button" | "submit";
}

function Btn({ onClick, variant = "default", size = "md", disabled, children, type = "button" }: BtnProps) {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className={`ap-btn ap-btn--${variant} ap-btn--${size}`}
        >
            {children}
        </button>
    );
}

interface ModalProps {
    title: string;
    onClose: () => void;
    children: ReactNode;
}

function Modal({ title, onClose, children }: ModalProps) {
    const handleBackdrop = (e: React.MouseEvent<HTMLDivElement>) => {
        if (e.target === e.currentTarget) onClose();
    };
    return (
        <div className="ap-modal-backdrop" onClick={handleBackdrop}>
            <div className="ap-modal">
                <div className="ap-modal__header">
                    <h2 className="ap-modal__title">{title}</h2>
                    <button className="ap-modal__close" onClick={onClose} type="button">
                        ×
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}

interface FieldProps {
    label: string;
    value: string;
    onChange: (v: string) => void;
    type?: string;
    required?: boolean;
}

function Field({ label, value, onChange, type = "text", required }: FieldProps) {
    return (
        <div className="ap-field">
            <label className="ap-field__label">
                {label}
                {required && " *"}
            </label>
            <input
                type={type}
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value)}
                required={required}
                className="ap-field__input"
            />
        </div>
    );
}

interface SelectFieldProps {
    label: string;
    value: string;
    onChange: (v: string) => void;
    options: { value: string; label: string }[];
}

function SelectField({ label, value, onChange, options }: SelectFieldProps) {
    return (
        <div className="ap-field">
            <label className="ap-field__label">{label}</label>
            <select
                value={value ?? ""}
                onChange={(e) => onChange(e.target.value)}
                className="ap-field__select"
            >
                {options.map((o) => (
                    <option key={o.value} value={o.value}>
                        {o.label}
                    </option>
                ))}
            </select>
        </div>
    );
}

function formatDate(d?: string | null): string {
    if (!d) return "—";
    return new Date(d).toLocaleString("pl-PL", {
        dateStyle: "short",
        timeStyle: "short",
    });
}

// ─── Views ───────────────────────────────────────────────────────────────────

interface DashboardProps {
    sessions: AdminSessionListDto[];
    auditLogs: string[];
}

function DashboardView({ sessions, auditLogs }: DashboardProps) {
    const activeSessions = sessions.filter((s) => s.isActive).length;

    return (
        <>
            <h1 className="ap-page-title" style={{ marginBottom: "1.75rem" }}>
                Panel główny
            </h1>
            <div className="ap-stats">
                <StatCard label="Aktywne sesje" value={activeSessions} sub="w tej chwili" color="blue" />
                <StatCard label="Logi audytu" value={auditLogs.length} sub="wszystkich wpisów" color="purple" />
            </div>
        </>
    );
}

// ─── Sessions view ────────────────────────────────────────────────────────────

function SessionsView() {
    const [data, setData] = useState<AdminSessionListDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiFetch<AdminSessionListDto[]>("/AdminsSessions/list");
            setData(result ?? []);
        } catch {
            setError("Błąd ładowania sesji.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const cols: Column<AdminSessionListDto>[] = [
        { key: "adminEmail", label: "Administrator" },
        { key: "ipAddress", label: "Adres IP" },
        { key: "isActive", label: "Status", render: (v) => <StatusBadge active={Boolean(v)} /> },
        { key: "createdAt", label: "Zalogowano", render: (v) => formatDate(v as string) },
        { key: "loggedOutAt", label: "Wylogowano", render: (v) => formatDate(v as string | null) },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Sesje administratorów</h1>
                <Btn variant="ghost" onClick={load}>Odśwież</Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? (
                <div className="ap-loading">Ładowanie…</div>
            ) : (
                <DataTable cols={cols} rows={data} keyFn={(r) => r.sessionId} />
            )}
        </>
    );
}

// ─── Audit logs view ─────────────────────────────────────────────────────────

function logLevelFromLine(line: string): string {
    const match = line.match(/\[(DBG|INF|WRN|ERR|FTL|VRB)\]/);
    return match ? match[1].toLowerCase() : "inf";
}

function AuditLogsView() {
    const [lines, setLines] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiFetch<string[]>("/AdminAuditLogs");
            setLines(result ?? []);
        } catch {
            setError("Błąd ładowania logów.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Logi audytu</h1>
                <Btn variant="ghost" onClick={load}>Odśwież</Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? (
                <div className="ap-loading">Ładowanie…</div>
            ) : lines.length === 0 ? (
                <div className="ap-empty">Brak danych</div>
            ) : (
                <div className="ap-log-viewer">
                    {lines.map((line, i) => (
                        <div key={i} className={`ap-log-line ap-log-line--${logLevelFromLine(line)}`}>
                            {line}
                        </div>
                    ))}
                </div>
            )}
        </>
    );
}

function AdModerationsView({ isAdmin }: { isAdmin: boolean }) {
    const [data, setData] = useState<AdModerationDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [actingId, setActingId] = useState<number | null>(null);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiFetch<AdModerationDto[]>("/AdModerations");
            setData(result ?? []);
        } catch {
            setError("Błąd ładowania moderacji ogłoszeń.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleDeleteAd = async (row: AdModerationDto) => {
        if (!confirm(`Na pewno usunąć ogłoszenie #${row.adId}? Ta operacja jest nieodwracalna.`)) return;
        setActingId(row.moderationId);
        setError(null);
        try {
            await apiFetch(`/Ads/${row.adId}`, { method: "DELETE" });
            // Usunięcie ogłoszenia kaskadowo usuwa też wszystkie jego zgłoszenia.
            setData((prev) => prev.filter((m) => m.adId !== row.adId));
        } catch {
            setError("Błąd usuwania ogłoszenia.");
        } finally {
            setActingId(null);
        }
    };

    const handleMarkOk = async (row: AdModerationDto) => {
        setActingId(row.moderationId);
        setError(null);
        try {
            await apiFetch(`/AdModerations/${row.moderationId}`, {
                method: "PUT",
                body: JSON.stringify({
                    adId: row.adId,
                    userId: row.userId,
                    action: "Approved",
                    reason: row.reason,
                }),
            });
            setData((prev) =>
                prev.map((m) => (m.moderationId === row.moderationId ? { ...m, action: "Approved" } : m))
            );
        } catch {
            setError("Błąd aktualizacji zgłoszenia.");
        } finally {
            setActingId(null);
        }
    };

    const cols: Column<AdModerationDto>[] = [
        { key: "moderationId", label: "ID" },
        { key: "adId", label: "ID ogłoszenia" },
        { key: "reporterUsername", label: "Zgłaszający" },
        { key: "action", label: "Status", render: (v) => <span className="ap-action-badge">{String(v)}</span> },
        { key: "reason", label: "Powód" },
        { key: "createdAt", label: "Data", render: (v) => formatDate(v as string) },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Moderacja niefajnych ogłoszeń</h1>
                <Btn variant="ghost" onClick={load}>Odśwież</Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable
                    cols={cols}
                    rows={data}
                    keyFn={(r) => r.moderationId}
                    actions={isAdmin ? (row) => (
                        <>
                            <Btn
                                size="sm"
                                onClick={() => handleMarkOk(row)}
                                disabled={actingId === row.moderationId || row.action === "Approved"}
                            >
                                {row.action === "Approved" ? "Oznaczone jako OK" : "Oznacz jako OK"}
                            </Btn>
                            <Btn
                                size="sm"
                                variant="danger"
                                onClick={() => handleDeleteAd(row)}
                                disabled={actingId === row.moderationId}
                            >
                                Usuń ogłoszenie
                            </Btn>
                        </>
                    ) : undefined}
                />
            )}
        </>
    );
}

function UserModerationsView() {
    const [data, setData] = useState<UserModerationListDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        (async () => {
            try {
                const result = await apiFetch<UserModerationListDto[]>("/UserModerations/list");
                setData(result ?? []);
            } catch {
                setError("Błąd ładowania moderacji użytkowników.");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const cols: Column<UserModerationListDto>[] = [
        { key: "moderationId", label: "ID" },
        { key: "userName", label: "Użytkownik" },
        { key: "adminName", label: "Admin" },
        { key: "action", label: "Akcja", render: (v) => <span className="ap-action-badge">{String(v)}</span> },
        { key: "isActive", label: "Status", render: (v) => <StatusBadge active={Boolean(v)} /> },
        { key: "expiresAt", label: "Wygasa", render: (v) => formatDate(v as string) },
        { key: "createdAt", label: "Data", render: (v) => formatDate(v as string) },
    ];

    return (
        <>
            <h1 className="ap-page-title" style={{ marginBottom: "1.75rem" }}>Moderacja użytkowników</h1>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable cols={cols} rows={data} keyFn={(r) => r.moderationId} />
            )}
        </>
    );
}

function ReportedContentsView() {
    const [data, setData] = useState<ReportedContentReadDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        (async () => {
            try {
                const result = await apiFetch<ReportedContentReadDto[]>("/ReportedContents");
                setData(result ?? []);
            } catch {
                setError("Błąd ładowania zgłoszeń treści.");
            } finally {
                setLoading(false);
            }
        })();
    }, []);

    const cols: Column<ReportedContentReadDto>[] = [
        { key: "reportId", label: "ID" },
        { key: "contentType", label: "Typ treści" },
        { key: "contentId", label: "ID treści" },
        { key: "reason", label: "Powód" },
        { key: "status", label: "Status", render: (v) => <span className="ap-perm-badge">{String(v)}</span> },
        { key: "createdAt", label: "Data", render: (v) => formatDate(v as string) },
    ];

    return (
        <>
            <h1 className="ap-page-title" style={{ marginBottom: "1.75rem" }}>Zgłoszone treści</h1>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable cols={cols} rows={data} keyFn={(r) => r.reportId} />
            )}
        </>
    );
}

// ─── Categories view ─────────────────────────────────────────────────────────

type CategoryModalMode = "create" | "edit" | null;

function CategoriesView({ isAdmin }: { isAdmin: boolean }) {
    const [data, setData] = useState<CategoryDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [modal, setModal] = useState<CategoryModalMode>(null);
    const [form, setForm] = useState<Partial<CategoryDto>>({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiFetch<CategoryDto[]>("/Categories");
            setData(result ?? []);
        } catch {
            setError("Błąd ładowania kategorii.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = { name: form.name ?? "" };
            if (modal === "create") {
                await apiFetch("/Categories", { method: "POST", body: JSON.stringify(payload) });
            } else {
                await apiFetch(`/Categories/${form.categoryId}`, { method: "PUT", body: JSON.stringify(payload) });
            }
            setModal(null);
            load();
        } catch {
            setError("Błąd zapisu.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Na pewno usunąć kategorię?")) return;
        try {
            await apiFetch(`/Categories/${id}`, { method: "DELETE" });
            load();
        } catch {
            setError("Błąd usuwania.");
        }
    };

    const cols: Column<CategoryDto>[] = [
        { key: "categoryId", label: "ID" },
        { key: "name", label: "Nazwa" },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Kategorie</h1>
                <Btn variant="primary" onClick={() => { setForm({}); setModal("create"); }}>+ Dodaj kategorię</Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable
                    cols={cols}
                    rows={data}
                    keyFn={(r) => r.categoryId}
                    actions={(row) => (
                        <>
                            <Btn size="sm" onClick={() => { setForm({ ...row }); setModal("edit"); }}>Edytuj</Btn>
                            {isAdmin && (
                                <Btn size="sm" variant="danger" onClick={() => handleDelete(row.categoryId)}>Usuń</Btn>
                            )}
                        </>
                    )}
                />
            )}

            {modal && (
                <Modal
                    title={modal === "create" ? "Nowa kategoria" : "Edytuj kategorię"}
                    onClose={() => setModal(null)}
                >
                    <Field label="Nazwa" value={form.name ?? ""} onChange={(v) => setForm((p) => ({ ...p, name: v }))} required />
                    <div className="ap-modal__footer">
                        <Btn variant="ghost" onClick={() => setModal(null)}>Anuluj</Btn>
                        <Btn variant="primary" onClick={handleSave} disabled={saving}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </Btn>
                    </div>
                </Modal>
            )}
        </>
    );
}

// ─── Subcategories view ──────────────────────────────────────────────────────

type SubcategoryModalMode = "create" | "edit" | null;

function SubcategoriesView({ isAdmin }: { isAdmin: boolean }) {
    const [data, setData] = useState<SubcategoryDto[]>([]);
    const [categories, setCategories] = useState<CategoryDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [modal, setModal] = useState<SubcategoryModalMode>(null);
    const [form, setForm] = useState<Partial<SubcategoryDto>>({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const [subcategories, cats] = await Promise.all([
                apiFetch<SubcategoryDto[]>("/Subcategories"),
                apiFetch<CategoryDto[]>("/Categories"),
            ]);
            setData(subcategories ?? []);
            setCategories(cats ?? []);
        } catch {
            setError("Błąd ładowania podkategorii.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const categoryName = (id: number) => categories.find((c) => c.categoryId === id)?.name ?? "—";

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = { categoryId: Number(form.categoryId), name: form.name ?? "" };
            if (modal === "create") {
                await apiFetch("/Subcategories", { method: "POST", body: JSON.stringify(payload) });
            } else {
                await apiFetch(`/Subcategories/${form.subcategoryId}`, { method: "PUT", body: JSON.stringify(payload) });
            }
            setModal(null);
            load();
        } catch {
            setError("Błąd zapisu.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Na pewno usunąć podkategorię?")) return;
        try {
            await apiFetch(`/Subcategories/${id}`, { method: "DELETE" });
            load();
        } catch {
            setError("Błąd usuwania.");
        }
    };

    const cols: Column<SubcategoryDto>[] = [
        { key: "subcategoryId", label: "ID" },
        { key: "name", label: "Nazwa" },
        { key: "categoryId", label: "Kategoria", render: (v) => categoryName(Number(v)) },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Podkategorie</h1>
                <Btn variant="primary" onClick={() => { setForm({ categoryId: categories[0]?.categoryId }); setModal("create"); }}>
                    + Dodaj podkategorię
                </Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable
                    cols={cols}
                    rows={data}
                    keyFn={(r) => r.subcategoryId}
                    actions={(row) => (
                        <>
                            <Btn size="sm" onClick={() => { setForm({ ...row }); setModal("edit"); }}>Edytuj</Btn>
                            {isAdmin && (
                                <Btn size="sm" variant="danger" onClick={() => handleDelete(row.subcategoryId)}>Usuń</Btn>
                            )}
                        </>
                    )}
                />
            )}

            {modal && (
                <Modal
                    title={modal === "create" ? "Nowa podkategoria" : "Edytuj podkategorię"}
                    onClose={() => setModal(null)}
                >
                    <SelectField
                        label="Kategoria"
                        value={String(form.categoryId ?? "")}
                        onChange={(v) => setForm((p) => ({ ...p, categoryId: Number(v) }))}
                        options={categories.map((c) => ({ value: String(c.categoryId), label: c.name }))}
                    />
                    <Field label="Nazwa" value={form.name ?? ""} onChange={(v) => setForm((p) => ({ ...p, name: v }))} required />
                    <div className="ap-modal__footer">
                        <Btn variant="ghost" onClick={() => setModal(null)}>Anuluj</Btn>
                        <Btn variant="primary" onClick={handleSave} disabled={saving}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </Btn>
                    </div>
                </Modal>
            )}
        </>
    );
}

// ─── Roles view ──────────────────────────────────────────────────────────────

function RolesView() {
    const [roles, setRoles] = useState<RoleDto[]>([]);
    const [allPermissions, setAllPermissions] = useState<PermissionDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [newRoleName, setNewRoleName] = useState("");
    const [saving, setSaving] = useState(false);

    const [managingRole, setManagingRole] = useState<RoleDto | null>(null);
    const [selectedPermissionIds, setSelectedPermissionIds] = useState<Set<number>>(new Set());

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const [rolesResult, permissionsResult] = await Promise.all([
                apiFetch<RoleDto[]>("/Roles"),
                apiFetch<PermissionDto[]>("/Permissions"),
            ]);
            setRoles(rolesResult ?? []);
            setAllPermissions(permissionsResult ?? []);
        } catch {
            setError("Błąd ładowania ról.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleCreateRole = async () => {
        setSaving(true);
        try {
            await apiFetch("/Roles", { method: "POST", body: JSON.stringify({ name: newRoleName }) });
            setCreateModalOpen(false);
            setNewRoleName("");
            load();
        } catch {
            setError("Błąd tworzenia roli.");
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteRole = async (role: RoleDto) => {
        if (!confirm(`Na pewno usunąć rolę "${role.name}"?`)) return;
        try {
            await apiFetch(`/Roles/${role.roleId}`, { method: "DELETE" });
            load();
        } catch {
            setError("Błąd usuwania roli.");
        }
    };

    const openManagePermissions = (role: RoleDto) => {
        setManagingRole(role);
        setSelectedPermissionIds(new Set(role.permissions.map((p) => p.permissionId)));
    };

    const togglePermission = (permissionId: number) => {
        setSelectedPermissionIds((prev) => {
            const next = new Set(prev);
            if (next.has(permissionId)) next.delete(permissionId);
            else next.add(permissionId);
            return next;
        });
    };

    const handleSavePermissions = async () => {
        if (!managingRole) return;
        setSaving(true);
        try {
            await apiFetch(`/Roles/${managingRole.roleId}/permissions`, {
                method: "PUT",
                body: JSON.stringify({ permissionIds: Array.from(selectedPermissionIds) }),
            });
            setManagingRole(null);
            load();
        } catch {
            setError("Błąd zapisu uprawnień roli.");
        } finally {
            setSaving(false);
        }
    };

    const isProtectedRole = (name: string) => ["admin", "user"].includes(name.toLowerCase());

    const cols: Column<RoleDto>[] = [
        { key: "name", label: "Rola", render: (_v, row) => <RoleBadge name={row.name} /> },
        { key: "userCount", label: "Użytkownicy" },
        {
            key: "permissions",
            label: "Uprawnienia",
            render: (_v, row) =>
                row.permissions.length === 0 ? (
                    <span className="ap-empty-icon">—</span>
                ) : (
                    <>
                        {row.permissions.slice(0, 4).map((p) => (
                            <PermissionBadge key={p.permissionId} permission={p} />
                        ))}
                        {row.permissions.length > 4 && <span> +{row.permissions.length - 4}</span>}
                    </>
                ),
        },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Role</h1>
                <Btn variant="primary" onClick={() => { setNewRoleName(""); setCreateModalOpen(true); }}>
                    + Dodaj rolę
                </Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable
                    cols={cols}
                    rows={roles}
                    keyFn={(r) => r.roleId}
                    actions={(row) => (
                        <>
                            <Btn size="sm" onClick={() => openManagePermissions(row)}>Uprawnienia</Btn>
                            {!isProtectedRole(row.name) && (
                                <Btn size="sm" variant="danger" onClick={() => handleDeleteRole(row)}>Usuń</Btn>
                            )}
                        </>
                    )}
                />
            )}

            {createModalOpen && (
                <Modal title="Nowa rola" onClose={() => setCreateModalOpen(false)}>
                    <Field label="Nazwa roli" value={newRoleName} onChange={setNewRoleName} required />
                    <div className="ap-modal__footer">
                        <Btn variant="ghost" onClick={() => setCreateModalOpen(false)}>Anuluj</Btn>
                        <Btn variant="primary" onClick={handleCreateRole} disabled={saving || !newRoleName.trim()}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </Btn>
                    </div>
                </Modal>
            )}

            {managingRole && (
                <Modal title={`Uprawnienia roli: ${managingRole.name}`} onClose={() => setManagingRole(null)}>
                    {groupPermissionsByResource(allPermissions).map(([resource, perms]) => (
                        <div key={resource} style={{ marginBottom: "1rem" }}>
                            <div className="ap-field__label">{resource}</div>
                            {perms.map((p) => (
                                <label key={p.permissionId} className="ap-check-label">
                                    <input
                                        type="checkbox"
                                        checked={selectedPermissionIds.has(p.permissionId)}
                                        onChange={() => togglePermission(p.permissionId)}
                                    />
                                    {p.action}
                                    {p.description && ` — ${p.description}`}
                                </label>
                            ))}
                        </div>
                    ))}
                    <div className="ap-modal__footer">
                        <Btn variant="ghost" onClick={() => setManagingRole(null)}>Anuluj</Btn>
                        <Btn variant="primary" onClick={handleSavePermissions} disabled={saving}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </Btn>
                    </div>
                </Modal>
            )}
        </>
    );
}

// ─── Permissions view ────────────────────────────────────────────────────────

type PermissionModalMode = "create" | null;

function PermissionsView() {
    const [data, setData] = useState<PermissionDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [modal, setModal] = useState<PermissionModalMode>(null);
    const [form, setForm] = useState<Partial<CreatePermissionForm>>({});
    const [saving, setSaving] = useState(false);

    const load = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await apiFetch<PermissionDto[]>("/Permissions");
            setData(result ?? []);
        } catch {
            setError("Błąd ładowania uprawnień.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = {
                resource: form.resource ?? "",
                action: form.action ?? "",
                description: form.description ?? "",
            };
            await apiFetch("/Permissions", { method: "POST", body: JSON.stringify(payload) });
            setModal(null);
            load();
        } catch {
            setError("Błąd zapisu uprawnienia.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Na pewno usunąć uprawnienie?")) return;
        try {
            await apiFetch(`/Permissions/${id}`, { method: "DELETE" });
            load();
        } catch {
            setError("Błąd usuwania uprawnienia.");
        }
    };

    const cols: Column<PermissionDto>[] = [
        { key: "permissionId", label: "ID" },
        { key: "resource", label: "Tabela / zasób" },
        { key: "action", label: "Akcja", render: (v) => <span className="ap-action-badge">{String(v)}</span> },
        { key: "description", label: "Opis" },
    ];

    return (
        <>
            <div className="ap-page-header">
                <h1 className="ap-page-title">Uprawnienia</h1>
                <Btn variant="primary" onClick={() => { setForm({}); setModal("create"); }}>
                    + Dodaj uprawnienie
                </Btn>
            </div>
            {error && <div className="ap-error-alert">{error}</div>}
            {loading ? <div className="ap-loading">Ładowanie…</div> : (
                <DataTable
                    cols={cols}
                    rows={data}
                    keyFn={(r) => r.permissionId}
                    actions={(row) => (
                        <Btn size="sm" variant="danger" onClick={() => handleDelete(row.permissionId)}>Usuń</Btn>
                    )}
                />
            )}

            {modal && (
                <Modal title="Nowe uprawnienie" onClose={() => setModal(null)}>
                    <Field
                        label="Tabela / zasób"
                        value={form.resource ?? ""}
                        onChange={(v) => setForm((p) => ({ ...p, resource: v }))}
                        required
                    />
                    <Field
                        label="Akcja (np. Read, Write, Delete)"
                        value={form.action ?? ""}
                        onChange={(v) => setForm((p) => ({ ...p, action: v }))}
                        required
                    />
                    <Field
                        label="Opis"
                        value={form.description ?? ""}
                        onChange={(v) => setForm((p) => ({ ...p, description: v }))}
                    />
                    <div className="ap-modal__footer">
                        <Btn variant="ghost" onClick={() => setModal(null)}>Anuluj</Btn>
                        <Btn variant="primary" onClick={handleSave} disabled={saving}>
                            {saving ? "Zapisywanie…" : "Zapisz"}
                        </Btn>
                    </div>
                </Modal>
            )}
        </>
    );
}

interface CreatePermissionForm {
    resource: string;
    action: string;
    description: string;
}

// ─── App shell ────────────────────────────────────────────────────────────────

const NAV_ITEMS: NavItem[] = [
    { id: "dashboard", label: "Dashboard", icon: "⬡" },
    { id: "sessions", label: "Sesje", icon: "◉", adminOnly: true },
    { id: "auditlogs", label: "Logi audytu", icon: "◎", adminOnly: true },
    { id: "roles", label: "Role", icon: "☖", adminOnly: true },
    { id: "permissions", label: "Uprawnienia", icon: "☗", adminOnly: true },
    { id: "categories", label: "Kategorie", icon: "◆" },
    { id: "subcategories", label: "Podkategorie", icon: "◇" },
    { id: "admoderations", label: "Moderacja niefajnych ogłoszeń", icon: "▣" },
    { id: "usermoderations", label: "Moderacja użytk.", icon: "▤" },
    { id: "reportedcontents", label: "Zgłoszenia", icon: "▥" },
];

export default function AdminPanel() {
    const [view, setView] = useState<ViewId>("dashboard");
    const [collapsed, setCollapsed] = useState(false);
    const [sessions, setSessions] = useState<AdminSessionListDto[]>([]);
    const [auditLogs, setAuditLogs] = useState<string[]>([]);
    const role = getUserRole();
    const isAdmin = role === "Admin";
    const navItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

    useEffect(() => {
        apiFetch<AdminSessionListDto[]>("/AdminsSessions/list").then(setSessions).catch(() => {});
        apiFetch<string[]>("/AdminAuditLogs").then(setAuditLogs).catch(() => {});
    }, []);

    const handleLogout = async () => {
        try {
            await fetch(`${API_BASE.replace(/\/api$/, "")}/account/logout`, {
                method: "POST",
                headers: authHeaders(),
            });
        } catch {
            // ignoruj - wylogowujemy mimo wszystko
        }
        localStorage.removeItem("token");
        localStorage.removeItem("userId");
        window.location.href = "/login";
    };

    const currentLabel = NAV_ITEMS.find((n) => n.id === view)?.label ?? "";

    return (
        <div className="ap-root">
            {/* Sidebar */}
            <aside className={`ap-sidebar${collapsed ? " ap-sidebar--collapsed" : ""}`}>
                <div className="ap-sidebar__brand">
                    <div className="ap-sidebar__logo">
                        <span className="ap-sidebar__logo-full">⬡ ADMIN</span>
                        <span className="ap-sidebar__logo-icon">⬡</span>
                    </div>
                    <div className="ap-sidebar__subtitle">Panel zarządzania</div>
                </div>

                <nav className="ap-nav">
                    {navItems.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={`ap-nav__item${view === item.id ? " ap-nav__item--active" : ""}`}
                            onClick={() => setView(item.id)}
                        >
                            <span className="ap-nav__icon">{item.icon}</span>
                            <span className="ap-nav__label">{item.label}</span>
                        </button>
                    ))}
                </nav>

                <div className="ap-sidebar__toggle">
                    <button
                        type="button"
                        className="ap-sidebar__toggle-btn"
                        onClick={() => setCollapsed((c) => !c)}
                    >
                        {collapsed ? "»" : "«"}
                    </button>
                </div>
            </aside>

            {/* Main */}
            <div className="ap-main">
                <header className="ap-topbar">
                    <span className="ap-topbar__breadcrumb">{currentLabel.toUpperCase()}</span>
                    <div className="ap-topbar__right">
            <span className="ap-topbar__date">
              {new Date().toLocaleDateString("pl-PL", { dateStyle: "long" })}
            </span>
                        <button type="button" className="ap-topbar__logout" onClick={handleLogout}>
                            Wyloguj
                        </button>
                    </div>
                </header>

                <main className="ap-content">
                    {view === "dashboard" && (
                        <DashboardView sessions={sessions} auditLogs={auditLogs} />
                    )}
                    {view === "sessions" && <SessionsView />}
                    {view === "auditlogs" && <AuditLogsView />}
                    {view === "roles" && <RolesView />}
                    {view === "permissions" && <PermissionsView />}
                    {view === "categories" && <CategoriesView isAdmin={isAdmin} />}
                    {view === "subcategories" && <SubcategoriesView isAdmin={isAdmin} />}
                    {view === "admoderations" && <AdModerationsView isAdmin={isAdmin} />}
                    {view === "usermoderations" && <UserModerationsView />}
                    {view === "reportedcontents" && <ReportedContentsView />}
                </main>
            </div>
        </div>
    );
}


