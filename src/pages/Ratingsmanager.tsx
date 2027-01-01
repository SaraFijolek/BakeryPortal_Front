import React, { useEffect, useState, useCallback } from "react";
import { useLocation } from "react-router-dom";

export interface RatingDto {
    ratingId: number;
    fromUserId: string;
    toUserId: string;
    score: number; // byte 1-5
    createdAt: string;
    fromUserName: string;
    toUserName: string;
}

export interface CreateRatingDto {
    fromUserId: string;
    toUserId: string;
    score: number;
}

export interface UpdateRatingDto {
    fromUserId: string;
    toUserId: string;
    score: number;
}

interface ApiErrorBody {
    success: false;
    message: string;
    errors?: string[];
}

// ====== API client ======

const API_BASE = "https://localhost:7183/api/Ratings";

// Token jest zapisany pod kluczem "token" (tak jak w AdsPage)
function authHeaders(): HeadersInit {
    const token = window.localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseResponse<T>(res: Response): Promise<T> {
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;

    if (!res.ok) {
        const err = body as ApiErrorBody | null;
        const message = err?.message ?? `Request failed (${res.status})`;
        const errors = err?.errors ?? [];
        throw new Error([message, ...errors].join(" — "));
    }

    return body as T;
}

const RatingsApi = {
    getAll: async (): Promise<RatingDto[]> => {
        const res = await fetch(API_BASE, { headers: authHeaders() });
        return parseResponse<RatingDto[]>(res);
    },

    getById: async (id: number): Promise<RatingDto> => {
        const res = await fetch(`${API_BASE}/${id}`, { headers: authHeaders() });
        return parseResponse<RatingDto>(res);
    },

    create: async (dto: CreateRatingDto): Promise<RatingDto> => {
        const res = await fetch(API_BASE, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify(dto),
        });
        return parseResponse<RatingDto>(res);
    },

    update: async (id: number, dto: UpdateRatingDto): Promise<RatingDto> => {
        const res = await fetch(`${API_BASE}/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify(dto),
        });
        return parseResponse<RatingDto>(res);
    },

    remove: async (id: number): Promise<void> => {
        const res = await fetch(`${API_BASE}/${id}`, {
            method: "DELETE",
            headers: authHeaders(),
        });
        await parseResponse<unknown>(res);
    },
};

// ====== Helper UI bits ======

function StarScore({ score }: { score: number }) {
    return (
        <span aria-label={`Ocena: ${score} / 5`}>
      {"★".repeat(score)}
            {"☆".repeat(5 - score)}
    </span>
    );
}

interface StarPickerProps {
    value: number;
    onChange: (value: number) => void;
    disabled?: boolean;
}

function StarPicker({ value, onChange, disabled }: StarPickerProps) {
    return (
        <div role="radiogroup" aria-label="Score (1–5)" style={{ display: "inline-flex", gap: 2 }}>
            {[1, 2, 3, 4, 5].map((n) => (
                <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={value === n}
                    aria-label={`${n} star${n === 1 ? "" : "s"}`}
                    onClick={() => onChange(n)}
                    disabled={disabled}
                    style={{
                        fontSize: "1.5rem",
                        lineHeight: 1,
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: disabled ? "default" : "pointer",
                        color: n <= value ? "#f5a623" : "#ccc",
                    }}
                >
                    {n <= value ? "★" : "☆"}
                </button>
            ))}
        </div>
    );
}

interface FormState {
    fromUserId: string;
    toUserId: string;
    score: number;
}

const emptyForm: FormState = { fromUserId: "", toUserId: "", score: 5 };

// ====== Main component ======

export default function RatingsManager() {
    const [ratings, setRatings] = useState<RatingDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [editingId, setEditingId] = useState<number | null>(null);
    const [form, setForm] = useState<FormState>(emptyForm);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Dane przekazane z AdsPage (autor ogłoszenia) + zalogowany użytkownik
    const location = useLocation();
    const target = location.state as { toUserId?: string; toUserName?: string } | null;
    const currentUserId = localStorage.getItem("userId") ?? "";

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await RatingsApi.getAll();
            setRatings(data);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't load ratings.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    function startCreate() {
        setEditingId(0); // 0 = creating new
        setForm({
            fromUserId: currentUserId,
            toUserId: target?.toUserId ?? "",
            score: 5,
        });
        setFormError(null);
    }

    function startEdit(rating: RatingDto) {
        setEditingId(rating.ratingId);
        setForm({
            fromUserId: rating.fromUserId,
            toUserId: rating.toUserId,
            score: rating.score,
        });
        setFormError(null);
    }

    function cancelEdit() {
        setEditingId(null);
        setForm(emptyForm);
        setFormError(null);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSubmitting(true);
        setFormError(null);
        try {
            if (editingId === 0) {
                await RatingsApi.create(form);
            } else if (editingId !== null) {
                await RatingsApi.update(editingId, form);
            }
            cancelEdit();
            await load();
        } catch (e) {
            setFormError(e instanceof Error ? e.message : "Couldn't save the rating.");
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDelete(id: number) {
        if (!window.confirm("Delete this rating? This can't be undone.")) return;
        try {
            await RatingsApi.remove(id);
            setRatings((prev) => prev.filter((r) => r.ratingId !== id));
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't delete the rating.");
        }
    }

    const isFormOpen = editingId !== null;

    return (
        <div className="ads-root">
            <div className="ap-topbar">
                <h1 className="ap-page-title">Oceny użytkowników</h1>
                {!isFormOpen && (
                    <button className="ap-btn ap-btn--primary" onClick={startCreate}>
                        + Nowa ocena
                    </button>
                )}
            </div>

            <p className="ap-ads-count">
                {ratings.length} rating{ratings.length === 1 ? "" : "s"} recorded
            </p>

            {error && <p className="ap-error-msg">{error}</p>}

            {loading ? (
                <p>Loading ratings…</p>
            ) : ratings.length === 0 ? (
                <p>No ratings yet. Create the first one above.</p>
            ) : (
                <table>
                    <thead>
                    <tr>
                        <th>#</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Score</th>
                        <th>Created</th>
                        <th></th>
                    </tr>
                    </thead>
                    <tbody>
                    {ratings.map((r) => (
                        <tr key={r.ratingId}>
                            <td>{r.ratingId}</td>
                            <td>{r.fromUserName || r.fromUserId}</td>
                            <td>{r.toUserName || r.toUserId}</td>
                            <td><StarScore score={r.score} /></td>
                            <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                            <td>
                                <button onClick={() => startEdit(r)}>Edit</button>
                                <button onClick={() => handleDelete(r.ratingId)}>Delete</button>
                            </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            )}

            {/* ── MODAL: NOWA / EDYCJA OCENY ── */}
            {isFormOpen && (
                <div
                    className="up-modal-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="rating-modal-title"
                >
                    <form className="up-modal" onSubmit={handleSubmit}>
                        <div className="up-modal-icon">⭐</div>
                        <h2 id="rating-modal-title" className="up-modal-title">
                            {editingId === 0 ? "Nowa ocena" : `Edytuj ocenę #${editingId}`}
                        </h2>

                        <p className="up-modal-desc">
                            {editingId === 0
                                ? target?.toUserId
                                    ? <>Oceniasz użytkownika <strong>{target.toUserName ?? "—"}</strong>.</>
                                    : "Aby dodać ocenę, wejdź tutaj z poziomu ogłoszenia (przycisk „Ocena użytkownika”)."
                                : "Zmień swoją ocenę."}
                        </p>

                        <div className="ap-field">
                            <span className="ap-info-label">Score (1–5)</span>
                            <div>
                                <StarPicker
                                    value={form.score}
                                    onChange={(score) => setForm((f) => ({ ...f, score }))}
                                    disabled={submitting}
                                />
                            </div>
                        </div>

                        {formError && <p className="ap-error-msg">{formError}</p>}

                        <div className="up-modal-actions">
                            <button
                                type="submit"
                                className="up-btn up-btn--primary"
                                disabled={submitting || !form.fromUserId || !form.toUserId}
                            >
                                {submitting ? "Saving…" : "Save"}
                            </button>
                            <button
                                type="button"
                                className="up-btn up-btn--ghost"
                                onClick={cancelEdit}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}