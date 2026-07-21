import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

interface UserDto {
    userId: string;
    username: string;
    email: string;
}

interface AdminDto {
    adminId: string;
    username: string;
    email: string;
}

interface UserModerationDto {
    moderationId: number;
    userId: string;
    adminId: string;
    action: string;
    reason?: string;
    durationHours?: number;
    createdAt: string;
    expiresAt?: string;
    isActive: boolean;
    user?: UserDto;
    admin?: AdminDto;
}

interface CreateUserModerationDto {
    userId: string;
    adminId: string;
    action: string;
    reason?: string;
    durationHours?: number | "";
    expiresAt?: string;
    isActive: boolean;
}

interface UpdateUserModerationDto {
    userId: string;
    adminId: string;
    action: string;
    reason?: string;
    durationHours?: number | "";
    expiresAt?: string;
    isActive: boolean;
}

const ACTIONS = ["Warning", "Mute", "Ban", "Suspend", "Unban"];

const emptyForm: CreateUserModerationDto = {
    userId: "",
    adminId: "",
    action: ACTIONS[0],
    reason: "",
    durationHours: "",
    expiresAt: "",
    isActive: true,
};

export default function UserModerations() {
    const [moderations, setModerations] = useState<UserModerationDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // --- Filtrowanie ---
    const [filter, setFilter] = useState<"all" | "active" | "user">("all");
    const [filterUserId, setFilterUserId] = useState("");

    // --- Formularz (dodawanie / edycja) ---
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [formData, setFormData] = useState<CreateUserModerationDto>(emptyForm);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveSuccess, setSaveSuccess] = useState(false);

    // --- Usuwanie ---
    const [deleteTarget, setDeleteTarget] = useState<UserModerationDto | null>(null);
    const [deleting, setDeleting] = useState(false);

    const navigate = useNavigate();
    const token = localStorage.getItem("token");
    const role = localStorage.getItem("role"); // "Admin" | "User"
    const isAdmin = role === "Admin";

    const API_BASE = "https://localhost:7183/api/UserModerations";

    const fetchModerations = async () => {
        setLoading(true);
        setError(null);
        try {
            let url = `${API_BASE}/list`;
            if (filter === "active") url = `${API_BASE}/active`;
            if (filter === "user" && filterUserId) url = `${API_BASE}/user/${filterUserId}`;

            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error(`Błąd ${res.status}`);
            const data = await res.json();
            setModerations(data);
        } catch {
            setError("Nie udało się pobrać listy moderacji.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!token) { navigate("/login"); return; }
        fetchModerations();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, navigate, filter]);

    const handleSearchUser = () => {
        if (!filterUserId.trim()) return;
        setFilter("user");
        fetchModerations();
    };

    const openCreateForm = () => {
        setEditingId(null);
        setFormData(emptyForm);
        setSaveError(null);
        setShowForm(true);
    };

    const openEditForm = (m: UserModerationDto) => {
        setEditingId(m.moderationId);
        setFormData({
            userId: m.userId,
            adminId: m.adminId,
            action: m.action,
            reason: m.reason ?? "",
            durationHours: m.durationHours ?? "",
            expiresAt: m.expiresAt ? m.expiresAt.slice(0, 16) : "",
            isActive: m.isActive,
        });
        setSaveError(null);
        setShowForm(true);
    };

    const closeForm = () => {
        setShowForm(false);
        setEditingId(null);
        setFormData(emptyForm);
        setSaveError(null);
    };

    const buildPayload = (): CreateUserModerationDto | UpdateUserModerationDto => ({
        userId: formData.userId.trim(),
        adminId: formData.adminId.trim(),
        action: formData.action,
        reason: formData.reason?.trim() || undefined,
        durationHours: formData.durationHours === "" ? undefined : Number(formData.durationHours),
        expiresAt: formData.expiresAt ? new Date(formData.expiresAt).toISOString() : undefined,
        isActive: formData.isActive,
    });

    const handleSubmit = async () => {
        if (!token) return;
        setSaving(true);
        setSaveError(null);
        setSaveSuccess(false);

        const isEdit = editingId !== null;
        const url = isEdit ? `${API_BASE}/${editingId}` : API_BASE;
        const method = isEdit ? "PUT" : "POST";

        try {
            const res = await fetch(url, {
                method,
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(buildPayload()),
            });

            if (!res.ok) {
                const body = await res.json().catch(() => null);
                const msg = body?.message ?? body?.errors?.join(", ") ?? `Błąd ${res.status}`;
                throw new Error(msg);
            }

            setSaveSuccess(true);
            setTimeout(() => setSaveSuccess(false), 3000);
            closeForm();
            fetchModerations();
        } catch (err: any) {
            setSaveError(err.message ?? "Nie udało się zapisać moderacji.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget || !token) return;
        setDeleting(true);
        try {
            const res = await fetch(`${API_BASE}/${deleteTarget.moderationId}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) throw new Error(`Błąd ${res.status}`);

            setModerations((prev) => prev.filter((m) => m.moderationId !== deleteTarget.moderationId));
            setDeleteTarget(null);
        } catch {
            alert("Nie udało się usunąć wpisu moderacji.");
        } finally {
            setDeleting(false);
        }
    };

    const formatDate = (d?: string) =>
        d
            ? new Date(d).toLocaleString("pl-PL", {
                year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
            })
            : "—";

    const actionLabel = (action: string) => {
        const map: Record<string, string> = {
            Warning: "Ostrzeżenie",
            Mute: "Wyciszenie",
            Ban: "Blokada",
            Suspend: "Zawieszenie",
            Unban: "Odblokowanie",
        };
        return map[action] ?? action;
    };

    const visibleModerations = useMemo(() => moderations, [moderations]);

    if (loading) return <div className="up-loading"><div className="up-spinner" /><p>Ładowanie moderacji…</p></div>;
    if (error) return (
        <div className="up-error-screen">
            <div className="up-error-icon">⚠</div>
            <p>{error}</p>
            <Link to="/home" className="up-btn up-btn--primary">Wróć do strony głównej</Link>
        </div>
    );

    return (
        <div className="up-root">
            {/* ── MODAL POTWIERDZENIA USUNIĘCIA ── */}
            {deleteTarget && (
                <div className="up-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
                    <div className="up-modal">
                        <div className="up-modal-icon">🗑️</div>
                        <h2 id="delete-modal-title" className="up-modal-title">Usuń wpis moderacji</h2>
                        <p className="up-modal-desc">
                            Czy na pewno chcesz usunąć wpis <strong>{actionLabel(deleteTarget.action)}</strong> dla
                            użytkownika <strong>{deleteTarget.user?.username ?? deleteTarget.userId}</strong>?
                            Tej operacji <strong>nie można cofnąć</strong>.
                        </p>
                        <div className="up-modal-actions">
                            <button className="up-btn up-btn--danger" onClick={handleDelete} disabled={deleting}>
                                {deleting ? "Usuwanie…" : "Tak, usuń"}
                            </button>
                            <button className="up-btn up-btn--ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                                Nie, anuluj
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL FORMULARZA (DODAJ / EDYTUJ) ── */}
            {showForm && (
                <div className="up-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="form-modal-title">
                    <div className="up-modal um-modal-form">
                        <h2 id="form-modal-title" className="up-modal-title">
                            {editingId ? "Edytuj wpis moderacji" : "Nowy wpis moderacji"}
                        </h2>

                        <div className="up-edit-form">
                            <div className="up-field">
                                <label htmlFor="mod-userId" className="up-info-label">ID użytkownika</label>
                                <input
                                    id="mod-userId"
                                    type="text"
                                    value={formData.userId}
                                    onChange={(e) => setFormData((f) => ({ ...f, userId: e.target.value }))}
                                    className="up-input"
                                    placeholder="np. 3f2b1a..."
                                />
                            </div>

                            <div className="up-field">
                                <label htmlFor="mod-adminId" className="up-info-label">ID administratora</label>
                                <input
                                    id="mod-adminId"
                                    type="text"
                                    value={formData.adminId}
                                    onChange={(e) => setFormData((f) => ({ ...f, adminId: e.target.value }))}
                                    className="up-input"
                                    placeholder="np. 1a2b3c..."
                                />
                            </div>

                            <div className="up-field">
                                <label htmlFor="mod-action" className="up-info-label">Działanie</label>
                                <select
                                    id="mod-action"
                                    value={formData.action}
                                    onChange={(e) => setFormData((f) => ({ ...f, action: e.target.value }))}
                                    className="up-input"
                                >
                                    {ACTIONS.map((a) => (
                                        <option key={a} value={a}>{actionLabel(a)}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="up-field">
                                <label htmlFor="mod-reason" className="up-info-label">Powód</label>
                                <textarea
                                    id="mod-reason"
                                    value={formData.reason}
                                    onChange={(e) => setFormData((f) => ({ ...f, reason: e.target.value }))}
                                    className="up-input"
                                    placeholder="Opisz powód moderacji…"
                                    rows={3}
                                />
                            </div>

                            <div className="up-field">
                                <label htmlFor="mod-duration" className="up-info-label">Czas trwania (godziny)</label>
                                <input
                                    id="mod-duration"
                                    type="number"
                                    min={0}
                                    value={formData.durationHours}
                                    onChange={(e) =>
                                        setFormData((f) => ({
                                            ...f,
                                            durationHours: e.target.value === "" ? "" : Number(e.target.value),
                                        }))
                                    }
                                    className="up-input"
                                    placeholder="np. 24"
                                />
                            </div>

                            <div className="up-field">
                                <label htmlFor="mod-expires" className="up-info-label">Data wygaśnięcia</label>
                                <input
                                    id="mod-expires"
                                    type="datetime-local"
                                    value={formData.expiresAt}
                                    onChange={(e) => setFormData((f) => ({ ...f, expiresAt: e.target.value }))}
                                    className="up-input"
                                />
                            </div>

                            <div className="up-field um-checkbox-field">
                                <label htmlFor="mod-active" className="up-info-label">Aktywny</label>
                                <input
                                    id="mod-active"
                                    type="checkbox"
                                    checked={formData.isActive}
                                    onChange={(e) => setFormData((f) => ({ ...f, isActive: e.target.checked }))}
                                />
                            </div>

                            {saveError && <p className="up-error-msg">{saveError}</p>}

                            <div className="up-form-actions">
                                <button
                                    className="up-btn up-btn--primary"
                                    onClick={handleSubmit}
                                    disabled={saving || !formData.userId || !formData.adminId || !formData.action}
                                >
                                    {saving ? "Zapisywanie…" : editingId ? "Zapisz zmiany" : "Utwórz wpis"}
                                </button>
                                <button className="up-btn up-btn--ghost" onClick={closeForm} disabled={saving}>
                                    Anuluj
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="up-card">
                <div className="up-actions">
                    <Link to="/home" className="up-btn up-btn--ghost">← Powrót</Link>
                    {isAdmin && (
                        <button className="up-btn up-btn--primary" onClick={openCreateForm}>
                            + Nowa moderacja
                        </button>
                    )}
                </div>

                <h1 className="up-name">Moderacje użytkowników</h1>

                {saveSuccess && <p className="up-success-msg">Zapisano zmiany!</p>}

                {/* ── FILTRY ── */}
                <div className="um-filters">
                    <button
                        className={`up-btn ${filter === "all" ? "up-btn--primary" : "up-btn--ghost"}`}
                        onClick={() => setFilter("all")}
                    >
                        Wszystkie
                    </button>
                    <button
                        className={`up-btn ${filter === "active" ? "up-btn--primary" : "up-btn--ghost"}`}
                        onClick={() => setFilter("active")}
                    >
                        Tylko aktywne
                    </button>
                    <div className="um-user-filter">
                        <input
                            type="text"
                            className="up-input"
                            placeholder="Filtruj po ID użytkownika…"
                            value={filterUserId}
                            onChange={(e) => setFilterUserId(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleSearchUser()}
                        />
                        <button className="up-btn up-btn--ghost" onClick={handleSearchUser}>Szukaj</button>
                    </div>
                </div>

                {/* ── LISTA MODERACJI ── */}
                {visibleModerations.length === 0 ? (
                    <div className="up-empty">
                        <div className="up-empty-icon">📋</div>
                        <p>Brak wpisów moderacji do wyświetlenia.</p>
                    </div>
                ) : (
                    <ul className="up-ads-list">
                        {visibleModerations.map((m) => (
                            <li key={m.moderationId} className="up-ad-card">
                                <div className="up-ad-header">
                                    <span className="up-ad-category">{actionLabel(m.action)}</span>
                                    <span className={`up-badge ${m.isActive ? "up-badge--active" : "up-badge--inactive"}`}>
                                        {m.isActive ? "Aktywna" : "Zakończona"}
                                    </span>
                                </div>

                                <h3 className="up-ad-title">
                                    {m.user?.username ?? m.userId}
                                    <span className="um-arrow"> ← </span>
                                    {m.admin?.username ?? m.adminId}
                                </h3>

                                {m.reason && <p className="up-ad-desc">{m.reason}</p>}

                                <div className="um-details-grid">
                                    <div className="up-info-item">
                                        <span className="up-info-label">Utworzono</span>
                                        <span className="up-info-value">{formatDate(m.createdAt)}</span>
                                    </div>
                                    <div className="up-info-item">
                                        <span className="up-info-label">Wygasa</span>
                                        <span className="up-info-value">{formatDate(m.expiresAt)}</span>
                                    </div>
                                    {m.durationHours != null && (
                                        <div className="up-info-item">
                                            <span className="up-info-label">Czas trwania</span>
                                            <span className="up-info-value">{m.durationHours} godz.</span>
                                        </div>
                                    )}
                                </div>

                                {isAdmin && (
                                    <div className="up-ad-footer um-card-actions">
                                        <button className="up-btn up-btn--ghost" onClick={() => openEditForm(m)}>
                                            Edytuj
                                        </button>
                                        <button
                                            className="up-btn up-btn--danger-outline"
                                            onClick={() => setDeleteTarget(m)}
                                        >
                                            🗑 Usuń
                                        </button>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}